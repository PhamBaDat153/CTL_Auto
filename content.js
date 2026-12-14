// ==============================
// CONTENT SCRIPT - CTL AUTO
// ==============================

(() => {
    // Tránh chạy hai lần khi popup inject lại script
    if (window.__ctlAutoLoaded) return;
    window.__ctlAutoLoaded = true;

    const { buildPlan, toMs, foldText } = globalThis.CTL;
    let runDone = Promise.resolve(); // xong lượt chạy hiện tại (kể cả dọn dẹp)

    let stopped = true;
    let picker, marker, hud, hudTimer;
    let testing = false;
    const heldKeys = new Set();
    const heldMouse = new Map(); // button -> {x, y}

    chrome.storage.local.set({ runStatus: 'stopped' });


    // ==============================
    // TIME
    // ==============================

    let jitterPct = 0;

    const vary = t => {
        if (!jitterPct || t <= 0) return t;
        const r = (Math.random() * 2 - 1) * (jitterPct / 100);
        return Math.max(0, t * (1 + r));
    };

    // Chờ t ms, thoát sớm nếu bị dừng
    const wait = t => new Promise(resolve => {
        if (stopped) return resolve();
        const end = setTimeout(done, Math.max(0, t));
        const poll = setInterval(() => stopped && done(), 25);
        function done() {
            clearTimeout(end);
            clearInterval(poll);
            resolve();
        }
    });


    // ==============================
    // KEYBOARD
    // ==============================

    const KEY_CODES = {
        ' ': 'Space', Space: 'Space', Enter: 'Enter', Tab: 'Tab',
        Escape: 'Escape', Esc: 'Escape',
        ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
        Shift: 'ShiftLeft', Control: 'ControlLeft', Ctrl: 'ControlLeft', Alt: 'AltLeft',
        Backspace: 'Backspace', Delete: 'Delete', Home: 'Home', End: 'End',
        PageUp: 'PageUp', PageDown: 'PageDown'
    };

    function keyInfo(key) {
        const k = key.length === 1 ? key.toUpperCase() : key;
        const code = KEY_CODES[k] ||
            (k.length === 1 ? (/[0-9]/.test(k) ? 'Digit' + k : 'Key' + k) : k);
        // Giữ như bản cũ: chữ cái gửi dạng in hoa (game đang nhận được)
        const outKey = (k === 'Space' || k === ' ') ? ' ' : k;
        return { key: outKey, code };
    }

    const KEY_CODE_NUM = {
        Space: 32, Enter: 13, Tab: 9, Escape: 27, Backspace: 8, Delete: 46,
        ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40,
        ShiftLeft: 16, ControlLeft: 17, AltLeft: 18, Home: 36, End: 35, PageUp: 33, PageDown: 34
    };

    function keyTarget() {
        // Không gửi vào nút đang focus: game chặn Space/Enter trên <button> (blur + preventDefault)
        const a = document.activeElement;
        if (a && /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(a.tagName)) {
            try { a.blur(); } catch {}
        }
        return document.querySelector('#game canvas') || document.querySelector('#game') || document.body;
    }

    function keyEvent(type, key, repeat = false) {
        const info = keyInfo(key);
        const keyCode = KEY_CODE_NUM[info.code] ||
            (/^Key[A-Z]$/.test(info.code) ? info.code.charCodeAt(3) :
             /^Digit\d$/.test(info.code) ? 48 + +info.code[5] : 0);

        const init = {
            key: info.key, code: info.code, keyCode, which: keyCode, repeat,
            bubbles: true, cancelable: true, composed: true, view: window
        };
        keyTarget().dispatchEvent(new KeyboardEvent(type, init));
    }

    // Giữ phím như bàn phím thật: keydown, rồi keydown lặp (repeat) cho tới khi nhả
    const repeatTimers = new Map();

    function holdKey(key) {
        if (heldKeys.has(key)) return;
        heldKeys.add(key);
        keyEvent('keydown', key);
        const startAt = Date.now();
        repeatTimers.set(key, setInterval(() => {
            if (Date.now() - startAt >= 300) keyEvent('keydown', key, true); // như OS: trễ ~300ms rồi lặp
        }, 33));
    }

    function releaseKey(key) {
        clearInterval(repeatTimers.get(key));
        repeatTimers.delete(key);
        if (!heldKeys.has(key)) return;
        heldKeys.delete(key);
        keyEvent('keyup', key);
    }

    async function pressKey(key, holdMs) {
        if (holdMs > 0) {
            holdKey(key);
            await wait(holdMs);
            releaseKey(key);
        } else {
            keyEvent('keydown', key);
            keyEvent('keyup', key);
        }
    }


    // ==============================
    // MOUSE
    // ==============================

    const BUTTONS = { left: 0, middle: 1, right: 2 };
    const BUTTON_MASK = { 0: 1, 1: 4, 2: 2 };

    function mouseTarget(x, y) {
        return document.elementFromPoint(x, y) ||
            document.querySelector('#game canvas') ||
            document.querySelector('#game') ||
            document.body;
    }

    function mouseOpts(x, y, button, down) {
        return {
            bubbles: true, cancelable: true, composed: true, view: window,
            clientX: x, clientY: y, screenX: x, screenY: y,
            button, buttons: down ? BUTTON_MASK[button] : 0,
            pointerId: 1, pointerType: 'mouse', isPrimary: true
        };
    }

    const hasPointer = typeof PointerEvent === 'function';

    function mouseDown(x, y, button) {
        const t = mouseTarget(x, y);
        const o = mouseOpts(x, y, button, true);
        if (hasPointer) {
            t.dispatchEvent(new PointerEvent('pointerover', o));
            t.dispatchEvent(new PointerEvent('pointermove', o));
            t.dispatchEvent(new PointerEvent('pointerdown', o));
        }
        t.dispatchEvent(new MouseEvent('mouseover', o));
        t.dispatchEvent(new MouseEvent('mousemove', o));
        t.dispatchEvent(new MouseEvent('mousedown', o));
        heldMouse.set(button, { x, y });
    }

    function mouseUp(x, y, button) {
        const t = mouseTarget(x, y);
        const o = mouseOpts(x, y, button, false);
        if (hasPointer) t.dispatchEvent(new PointerEvent('pointerup', o));
        t.dispatchEvent(new MouseEvent('mouseup', o));
        if (button === 2) t.dispatchEvent(new MouseEvent('contextmenu', o));
        else if (button === 1) t.dispatchEvent(new MouseEvent('auxclick', o));
        else t.dispatchEvent(new MouseEvent('click', o));
        heldMouse.delete(button);
    }

    async function clickMouse(x, y, button, holdMs = 0) {
        mouseDown(x, y, button);
        if (holdMs > 0) await wait(holdMs);
        mouseUp(x, y, button);
    }



    // ==============================
    // NHẬN DIỆN VÙNG (chữ / ảnh)
    // ==============================

    const FEAT_W = 32; // ảnh được thu nhỏ về rộng 32px trước khi so sánh

    const intersects = (a, r) =>
        a.right > r.x && a.left < r.x + r.w && a.bottom > r.y && a.top < r.y + r.h;

    // Lấy chữ HTML đang hiển thị nằm trong vùng
    function regionText(r) {
        const out = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let node;
        while ((node = walker.nextNode())) {
            const t = node.nodeValue;
            if (!t || !t.trim()) continue;
            const el = node.parentElement;
            if (!el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) continue;
            if (el.closest('#ctl-auto-hud, #ctl-auto-toast')) continue;
            if (!intersects(el.getBoundingClientRect(), r)) continue;
            if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
            range.selectNodeContents(node);
            if ([...range.getClientRects()].some(rc => intersects(rc, r))) out.push(t.trim());
        }
        return out.join(' ');
    }

    // size: {w, h} cố định (dùng cho thanh độ căng); mặc định rộng 32px, cao theo tỉ lệ
    function featureFrom(source, sx, sy, sw, sh, size) {
        const w = size?.w || FEAT_W;
        const h = size?.h || Math.max(4, Math.min(64, Math.round(FEAT_W * sh / Math.max(1, sw))));
        const c = new OffscreenCanvas(w, h);
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(source, sx, sy, sw, sh, 0, 0, w, h);
        const px = g.getImageData(0, 0, w, h).data;
        const rgb = new Uint8Array(w * h * 3);
        let alpha = 0, color = 0;
        for (let i = 0, j = 0; i < px.length; i += 4, j += 3) {
            rgb[j] = px[i]; rgb[j + 1] = px[i + 1]; rgb[j + 2] = px[i + 2];
            alpha += px[i + 3];
            color += px[i] + px[i + 1] + px[i + 2];
        }
        // Trống: trong suốt hoàn toàn, hoặc đen tuyền (canvas WebGL alpha:false đọc lại ra đen)
        return { w, h, rgb, blank: alpha === 0 || color === 0 };
    }

    // Đường nhanh: đọc thẳng từ <canvas> nếu vùng chỉ có canvas
    function grabFromCanvas(r, size) {
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        const el = document.elementFromPoint(cx, cy);
        if (!el || el.tagName !== 'CANVAS') return null;
        const rect = el.getBoundingClientRect();
        const kx = el.width / rect.width, ky = el.height / rect.height;
        try {
            const f = featureFrom(el, (r.x - rect.left) * kx, (r.y - rect.top) * ky, r.w * kx, r.h * ky, size);
            if (f.blank) return null; // WebGL không giữ buffer thì trả về trống
            f.src = 'canvas';
            return f;
        } catch {
            return null;
        }
    }

    // Đường chậm: chụp tab. Chrome chỉ cho ~2 lần/giây, nên có một "máy bơm" chụp liên tục
    // ở tốc độ tối đa và mọi điều kiện dùng chung ảnh mới nhất (không mỗi điều kiện tự chụp).
    const TAB_GAP = 510;
    let lastTabCapture = 0;
    let tabFrame = null;          // { bmp, at }
    let pumpUsers = 0, pumpRunning = false, firstFrameWaiters = [];

    async function captureTabOnce() {
        const gap = TAB_GAP - (Date.now() - lastTabCapture);
        if (gap > 0) await new Promise(res => setTimeout(res, gap));
        lastTabCapture = Date.now();

        // Ẩn thanh trạng thái / thông báo / khung của tool để không lọt vào ảnh chụp
        const own = [...document.querySelectorAll('#ctl-auto-hud, #ctl-auto-toast')];
        if (marker) own.push(marker);
        const prev = own.map(el => el.style.visibility);
        own.forEach(el => { el.style.visibility = 'hidden'; });
        if (own.length) await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));

        let res;
        const at = Date.now();
        try {
            res = await chrome.runtime.sendMessage({ capture: true }).catch(() => null);
        } finally {
            own.forEach((el, i) => { el.style.visibility = prev[i]; });
        }
        if (!res?.dataUrl) return null;
        const bmp = await createImageBitmap(await (await fetch(res.dataUrl)).blob());
        return { bmp, at };
    }

    function setFrame(fr) {
        if (!fr) return;
        tabFrame?.bmp.close?.();
        tabFrame = fr;
        firstFrameWaiters.splice(0).forEach(res => res(fr));
    }

    async function pumpLoop() {
        pumpRunning = true;
        while (pumpUsers > 0) setFrame(await captureTabOnce());
        pumpRunning = false;
    }

    // Bật/tắt chụp liên tục trong lúc theo dõi
    function startPump() { pumpUsers++; if (!pumpRunning) pumpLoop(); }
    function stopPump() { pumpUsers = Math.max(0, pumpUsers - 1); }

    async function latestTabFrame() {
        if (pumpUsers > 0) {
            if (tabFrame && Date.now() - tabFrame.at < 2000) return tabFrame;
            return new Promise(res => firstFrameWaiters.push(res));
        }
        const fr = await captureTabOnce(); // dùng lẻ (vd. Alt+S chụp mẫu)
        setFrame(fr);
        return fr;
    }

    async function grabFromTab(r, size) {
        const fr = await latestTabFrame();
        if (!fr) return null;
        const k = fr.bmp.width / window.innerWidth;
        const f = featureFrom(fr.bmp, r.x * k, r.y * k, r.w * k, r.h * k, size);
        f.src = 'tab';
        f.at = fr.at;
        return f;
    }

    // Lấy ảnh vùng; nếu ảnh mẫu được chụp bằng cách nào thì so bằng đúng cách đó
    async function grabRegion(r, src, size) {
        if (src === 'tab') return grabFromTab(r, size);
        const f = grabFromCanvas(r, size);
        if (f || src === 'canvas') return f;
        return grabFromTab(r, size);
    }


    const b64encode = u8 => btoa(String.fromCharCode(...u8));
    const b64decode = s => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));

    const tplCache = new Map();
    function templateRgb(t) {
        let rgb = tplCache.get(t.data);
        if (!rgb) {
            if (tplCache.size > 20) tplCache.clear();
            rgb = b64decode(t.data);
            tplCache.set(t.data, rgb);
        }
        return rgb;
    }

    // % giống nhau (0..100) theo sai lệch màu trung bình
    function similarity(f, t) {
        if (!f || !t || f.w !== t.w || f.h !== t.h) return 0;
        const a = f.rgb, b = templateRgb(t);
        let diff = 0;
        for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
        return 100 * (1 - diff / (a.length * 255));
    }

    // Kiểm tra một lần: trả về { hit, info }
    // Ảnh chụp tab có độ trễ: hiện tuổi ảnh để biết
    const ageText = f => f.src === 'tab' && f.at ? ` (ảnh ${((Date.now() - f.at) / 1000).toFixed(1)}s)` : '';

    // Điều kiện ảnh có cần chụp tab không (ảnh mẫu không lấy từ canvas)
    const needsTab = list => list.some(c => c && c.method === 'image' && c.template && c.template.src !== 'canvas');

    async function checkWatch(a) {
        const r = a.region;
        if (a.method === 'text') {
            const text = regionText(r);
            const want = foldText(a.text);
            return { hit: !!want && foldText(text).includes(want), info: text ? `“${text.slice(0, 24)}”` : 'không thấy chữ' };
        }
        const f = await grabRegion(r, a.template?.src);
        if (!f) return { hit: false, info: 'không chụp được vùng' };
        if (f.w !== a.template.w || f.h !== a.template.h) {
            return { hit: false, info: 'vùng đã đổi kích thước, cần chụp lại mẫu' };
        }
        const score = similarity(f, a.template);
        const neg = a.templateNeg;
        if (neg && neg.w === f.w && neg.h === f.h) {
            // Có ảnh lúc bình thường: khớp khi giống ảnh "cần nhả" hơn ảnh "bình thường"
            const base = similarity(f, neg);
            const hit = score > base + (+a.margin || 2);
            return { hit, info: `mẫu ${score.toFixed(0)}% / bình thường ${base.toFixed(0)}%${ageText(f)}` };
        }
        return { hit: score >= (+a.threshold || 90), info: `khớp ${score.toFixed(0)}%/${a.threshold}%${ageText(f)}` };
    }

    // Chờ tới khi khớp rồi bấm; false nếu hết giờ
    function condsReady(conds, what) {
        for (let i = 0; i < conds.length; i++) {
            const c = conds[i];
            if (!c.region?.w) { stop(`Chưa chọn vùng cho ${what} ${i + 1}`); return false; }
            if (c.method === 'image' && !c.template) { stop(`Chưa có ảnh mẫu cho ${what} ${i + 1}`); return false; }
        }
        return true;
    }

    // Chờ cá cắn rồi giật. Trả về true (đã giật), false (hết giờ) hoặc 'recast' (gặp điều kiện thả lại)
    async function runWatch(a, { dryRun = false } = {}) {
        if (!a.region?.w || (a.method === 'image' && !a.template)) {
            stop(a.method === 'image' ? 'Chưa có ảnh mẫu' : 'Chưa chọn vùng theo dõi');
            return false;
        }
        const abort = (a.abortConds || []).filter(Boolean);
        if (!condsReady(abort, 'điều kiện thả lại')) return false;

        const end = Date.now() + toMs(a.timeout || 40, 's');
        const poll = Math.max(10, +a.poll || 100);
        const pump = needsTab([a, ...abort]);
        if (pump) startPump();
        try {
            while (!stopped && Date.now() < end) {
                const t0 = Date.now();
                const { hit, info } = await checkWatch(a);
                if (hit && !dryRun) {
                    await doInput(a.press);
                    hudInfo('đã giật');
                    return true;
                }
                let shown = info;
                const graceLeft = lastCastAt + toMs(a.abortGrace || 0, 's') - Date.now();
                if (!hit && abort.length && graceLeft > 0) {
                    shown += ` · thả lại: chờ ${(graceLeft / 1000).toFixed(1)} giây`;
                } else if (!hit && abort.length) {
                    const r = await checkConds(abort, a.abortLogic === 'all' ? 'all' : 'any');
                    shown += ` · thả lại: ${r.info}`;
                    if (r.hit && !dryRun) {
                        hudInfo('gặp điều kiện thả lại');
                        toast('Gặp điều kiện thả lại → thả câu lại', 'stopped');
                        return 'recast';
                    }
                    if (r.hit && dryRun) flashHud();
                }
                hudInfo(shown);
                if (hit && dryRun) flashHud();
                await wait(Math.max(0, poll - (Date.now() - t0)));
            }
        } finally {
            if (pump) stopPump();
        }
        return false;
    }

    // Giữ phím/chuột khi vùng KHÔNG khớp, nhả khi khớp (kéo cá)
    function inputDown(p) {
        if (p.input === 'key') holdKey(p.key || 'Space');
        else mouseDown(+p.x || 0, +p.y || 0, BUTTONS[p.button] ?? 0);
    }
    function inputUp(p) {
        if (p.input === 'key') releaseKey(p.key || 'Space');
        else mouseUp(+p.x || 0, +p.y || 0, BUTTONS[p.button] ?? 0);
    }

    // Kiểm tra danh sách điều kiện: 'any' = một cái khớp là đủ, 'all' = tất cả phải khớp
    async function checkConds(conds, logic) {
        // Kiểm tra mọi điều kiện cùng lúc (ảnh dùng chung một lần chụp)
        const results = await Promise.all(conds.map(c => checkWatch(c).catch(() => ({ hit: false, info: 'lỗi' }))));
        const parts = [];
        let hits = 0, holdMs = 0;
        results.forEach(({ hit, info }, i) => {
            parts.push(`${i + 1}${hit ? '✓' : '✗'} ${info}`);
            if (hit) {
                hits++;
                holdMs = Math.max(holdMs, toMs(conds[i].releaseFor || 0, 's'));
            }
        });
        const hit = logic === 'all' ? hits === conds.length : hits > 0;
        return { hit, info: parts.join(' | '), holdMs: hit ? holdMs : 0 };
    }

    // Giữ phím/chuột khi điều kiện CHƯA thỏa, nhả khi thỏa (kéo cá)
    async function runHoldWatch(a, { dryRun = false } = {}) {
        const conds = (a.conds || []).filter(Boolean);
        if (!conds.length) { stop('Chưa có điều kiện nhả dây'); return false; }
        if (!condsReady(conds, 'điều kiện nhả dây')) return false;
        const logic = a.logic === 'all' ? 'all' : 'any';
        const end = Date.now() + toMs(a.timeout || 8, 's');
        const poll = Math.max(10, +a.poll || 30);
        let holding = false;
        const pump = needsTab(conds);
        if (pump) startPump();
        try {
            // Giữ ngay khi vào bước kéo, không đợi lần kiểm tra đầu
            if (!dryRun && !stopped) {
                await wait(60);
                inputDown(a.press);
                holding = true;
                hudInfo('giữ');
            }
            let releaseUntil = 0;
            while (!stopped && Date.now() < end) {
                const t0 = Date.now();

                // Đang trong thời gian "nhả trong N giây": giữ nguyên trạng thái nhả
                if (releaseUntil > t0) {
                    hudInfo(`NHẢ · còn ${((releaseUntil - t0) / 1000).toFixed(1)} giây`);
                    await wait(Math.min(poll, releaseUntil - t0));
                    continue;
                }

                const { hit, info, holdMs } = await checkConds(conds, logic);
                if (!dryRun) {
                    if (hit && holding) { inputUp(a.press); holding = false; }
                    else if (!hit && !holding) { inputDown(a.press); holding = true; }
                    if (hit && holdMs > 0) releaseUntil = Date.now() + holdMs;
                }
                hudInfo(`${hit ? 'NHẢ' : 'giữ'} · ${info}${hit && holdMs ? ` · nhả ${holdMs / 1000} giây` : ''}`);
                if (hit && dryRun) flashHud();
                await wait(Math.max(0, poll - (Date.now() - t0)));
            }
        } finally {
            if (holding) inputUp(a.press);
            if (pump) stopPump();
        }
        return true;
    }

    const getPath = (obj, path) => path.reduce((o, k) => (o == null ? o : o[k]), obj);

    // Chụp ảnh mẫu cho vùng đã chọn (Alt+S); popup ghi sẵn đích vào captureTarget
    async function captureTemplate() {
        const c = await getActiveConfig();
        const { captureTarget } = await chrome.storage.local.get('captureTarget');
        const T = captureTarget?.region
            ? captureTarget
            : { region: ['watchRegion'], template: ['template'], label: 'Giật' };
        const r = getPath(c?.fishing, T.region);
        if (!r?.w) return toast(`Chưa chọn vùng ${T.label}`, 'stopped');
        const f = await grabRegion(r, undefined, T.size);
        if (!f) return toast('Không chụp được vùng này', 'stopped');

        // Ảnh nhỏ để xem trong popup
        const thumb = new OffscreenCanvas(f.w, f.h);
        const g = thumb.getContext('2d');
        const img = g.createImageData(f.w, f.h);
        for (let i = 0, j = 0; j < f.rgb.length; i += 4, j += 3) {
            img.data[i] = f.rgb[j]; img.data[i + 1] = f.rgb[j + 1]; img.data[i + 2] = f.rgb[j + 2]; img.data[i + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        const blob = await thumb.convertToBlob({ type: 'image/png' });
        const thumbUrl = await new Promise(res => {
            const fr = new FileReader();
            fr.onload = () => res(fr.result);
            fr.readAsDataURL(blob);
        });

        await chrome.runtime.sendMessage({
            saveFishingAt: { path: T.template, value: { w: f.w, h: f.h, src: f.src, data: b64encode(f.rgb), thumb: thumbUrl, at: Date.now() } }
        });
        toast(`Đã chụp ảnh mẫu ${T.label}`, 'running');
    }

    // Chạy thử nhận diện, không bấm gì (30 giây)
    async function testWatch(target = 'hook') {
        if (!stopped) return;
        const c = await getActiveConfig();
        const plan = buildPlan({ ...c, mode: 'fishing' });
        const type = target === 'reel' ? 'holdWatch' : 'watch';
        const a = plan.actions.find(x => x.type === type);
        if (!a) return toast('Bước này đang không dùng nhận diện', 'stopped');

        stopped = false;
        testing = true;
        chrome.storage.local.set({ runStatus: 'running' });
        showHud({ label: 'Thử nhận diện (không bấm)' }, Date.now(), 1);
        if (type === 'watch') await runWatch({ ...a, timeout: 30 }, { dryRun: true });
        else await runHoldWatch({ ...a, timeout: 30 }, { dryRun: true });
        testing = false;
        stopped = true;
        hideHud();
        chrome.storage.local.set({ runStatus: 'stopped' });
    }

    // ==============================
    // CÂU CÁ TỰ ĐỘNG (đọc trạng thái game từ DOM, không cần cấu hình)
    // ==============================
    // Game gắn thuộc tính data-* lên giao diện câu cá:
    //   chờ cá: [data-cau-ca="cho" | "thu_nho" | "giat_som"]  (giat_som = giật sớm, KHÔNG bấm)
    //   cá cắn: button[data-cau-ca="giat"]                      → bấm F
    //   kéo cá kiểu lực căng: [data-mini="cau_cang"] data-vung (2 = cá vùng), data-ca (hướng lao),
    //                         [data-keo-cang] lực căng 0..1        → giữ/nhả R, giữ A/D ngược hướng cá
    //   kéo cá kiểu thanh dọc: [data-mini="cau_ca"]             → giữ/nhả R để giữ cá trong vùng
    //   câu được: [data-cau-ca="khoe"]

    const SEL = {
        tension: '[data-mini="cau_cang"]',
        bar: '[data-mini="cau_ca"]',
        bite: 'button[data-cau-ca="giat"]',
        waiting: '[data-cau-ca="cho"], [data-cau-ca="thu_nho"], [data-cau-ca="giat_som"]',
        caught: '[data-cau-ca="khoe"]',
        quit: '[data-cau-ca-thoi]',
        // Thiên Trì Điếu Hội (ao câu chung)
        pond: '[data-ao-cau]',
        kingCast: 'button[data-ao-cau="tha_vuong"]', // nút «Thả câu Cá Vương», chỉ hiện khi thả được
        kingBadge: '[data-ao-cau="vuong"]',         // «Đợt x/y · cắn sau Ns»
        bossBadge: '[data-ao-cau="boss"]',          // cả ao đang đánh Cá Vương, chưa câu được
        pondBait: '[data-ao-cau="moi"]'             // «còn/tổng» mồi Thiên Trì
    };
    const qs = s => document.querySelector(s);

    function fishState() {
        if (qs(SEL.tension)) return 'tension';
        if (qs(SEL.bar)) return 'bar';
        if (qs(SEL.bite)) return 'bite';
        if (qs(SEL.waiting)) return 'waiting';
        return 'idle';
    }

    // "43.5%" hoặc "calc(43.5% - 14px)" → 0.435
    const pct = v => {
        const m = /(-?[\d.]+)%/.exec(v || '');
        return m ? +m[1] / 100 : NaN;
    };

    // Chờ tới khi giao diện game đổi (MutationObserver) hoặc hết ms. Tab bị ẩn thì Chrome hãm
    // setTimeout xuống ~1 lần/giây; MutationObserver không bị hãm nên vẫn phản ứng kịp.
    const changeWaiters = new Set();

    // Kết quả lượt câu chỉ hiện dưới dạng thông báo chữ (không có data-*), nên bắt chữ mới xuất hiện trên trang.
    const NOTICES = [
        // Luyện hóa cổ
        { kind: 'lh_xong', re: /luyện h(?:óa|oá) xong/i, label: 'luyện hóa xong' },
        { kind: 'lh_chay', re: /ý chí nó còn mạnh\.[^.]*chạy mất/i, label: 'cổ chạy mất' },
        { kind: 'lh_hong', re: /ý chí nó còn mạnh|con cổ còn cựa|dụ lại lần nữa/i, label: 'cổ chưa chịu, luyện lại' },
        { kind: 'lh_cn', re: /chân nguyên cạn/i, label: 'hết chân nguyên' },
        { kind: 'lh_thuong', re: /bị thương, nằm lại/i, label: 'cổ bị thương, phải chờ' },
        // Cá Vương (Thiên Trì): đặt trước để không lẫn với thông báo cá thường
        { kind: 'vuong_ok', re: /kéo được cá vương lên/i, label: 'kéo được Cá Vương' },
        { kind: 'vuong_hut', re: /cá vương vùng thoát khỏi lưỡi câu/i, label: 'giật trễ, Cá Vương thoát' },
        { kind: 'vuong_dut', re: /cá vương vùng đứt dây/i, label: 'Cá Vương vùng đứt dây' },
        { kind: 'vuong_tre', re: /không kịp quăng câu/i, label: 'Cá Vương sắp cắn, không kịp thả' },
        { kind: 'vuong_giat', re: /giật trúng \(trễ|móc được cá vương/i, label: 'móc được Cá Vương' },
        { kind: 'vuong_mo', re: /cá vương nổi lên|bấm f thả câu lại|cá vương hết máu/i, label: 'mở đợt câu Cá Vương' },
        // Gợi ý cách kéo riêng của con đang cắn câu
        { hint: 'lan_sau', re: /lặn sâu|vùng rất lâu/i },
        { hint: 'lao_nhanh', re: /lao rất nhanh/i },
        { hint: 'quay_manh', re: /quẫy dày|giật mạnh/i },
        // Cá thường
        { kind: 'het_moi', re: /hết mồi giun\. mua|cần hộp mồi giun/i, label: 'hết mồi' },
        { kind: 'ria', re: /rỉa sạch mồi/i, label: 'cá rỉa sạch mồi' },
        { kind: 'dut_day', re: /dây căng quá, phựt|phựt một tiếng/i, label: 'đứt dây vì căng quá' },
        { kind: 'dut', re: /giãy đứt dây/i, label: 'cá giãy đứt dây (cuốn lúc cá vùng)' },
        { kind: 'thoat', re: /kéo lâu quá|cá vùng thoát/i, label: 'kéo lâu quá, cá thoát' }
    ];
    let riaAt = 0;
    let lastNotice = null; // { kind, label, at, ms }
    let hints = [];        // [{ hint, at }]
    let kingUntil = 0;     // đang trong đợt câu Cá Vương tới lúc này

    // Chữ mới hiện trên trang gần đây (để biết vì sao thả câu không ăn)
    const recentTexts = [];
    // Hàm nghe mọi chữ mới hiện trên trang (thông báo boss)
    const textHooks = new Set();

    function scanNotice(t) {
        if (!t || t.length > 600) return;
        t = t.normalize('NFC');
        if (textHooks.size) textHooks.forEach(fn => fn(t));
        if (t.length > 400) return;
        const short = t.trim().replace(/\s+/g, ' ');
        if (short.length >= 4 && short.length <= 160 && !/^[\d\s%:.,/·s-]+$/.test(short)) {
            recentTexts.push({ at: Date.now(), text: short });
            if (recentTexts.length > 15) recentTexts.shift();
        }
        const n = NOTICES.find(x => x.re.test(t));
        if (!n) return;
        const at = Date.now();
        if (n.hint) {
            hints.push({ hint: n.hint, at });
            if (hints.length > 20) hints.shift();
            return;
        }
        const ms = /trễ\s*(\d+)\s*ms/i.exec(t);
        const sec = /chờ\s*(\d+)\s*giây/i.exec(t);
        lastNotice = { kind: n.kind, label: n.label, at, ms: ms ? +ms[1] : undefined, sec: sec ? +sec[1] : undefined };
        if (n.kind === 'ria') riaAt = at;
        if (n.kind.startsWith('vuong_')) kingUntil = Math.max(kingUntil, at + 120000);
    }

    // Đợt câu Cá Vương: nút thả câu Cá Vương / bảng đợt đang hiện, hoặc vừa có thông báo về nó
    function kingActive() {
        if (qs(SEL.kingCast) || qs(SEL.kingBadge)) kingUntil = Math.max(kingUntil, Date.now() + 120000);
        return Date.now() < kingUntil;
    }

    // Thiên Trì: lúc nào thả câu được? (null = không ở Thiên Trì / bảng hội câu đang ẩn)
    function pondCastable() {
        if (!qs(SEL.pond)) return null;
        if (qs(SEL.kingCast)) return { ok: true, king: true };
        if (qs(SEL.bossBadge)) return { ok: false, why: 'Cả ao đang đánh Cá Vương, chờ đợt câu' };
        if (qs(SEL.kingBadge)) return { ok: false, why: 'Đợt Cá Vương: chờ nút thả câu' };
        const bait = /(\d+)\s*\/\s*\d+/.exec(qs(SEL.pondBait)?.textContent || '');
        if (!bait) return { ok: false, why: 'Chưa tới giờ câu' };
        if (+bait[1] <= 0) return { ok: false, why: 'Hết mồi Thiên Trì, chờ đợt Cá Vương' };
        return { ok: true };
    }

    // Bỏ qua HUD/thông báo của chính tool (chữ trong đó trùng với thông báo game)
    const ownNode = n => {
        const el = n.nodeType === 1 ? n : n.parentElement;
        return !!el?.closest('[id^="ctl-auto"]');
    };

    const domWatch = new MutationObserver(records => {
        for (const r of records) {
            if (r.type === 'characterData') { if (!ownNode(r.target)) scanNotice(r.target.data); }
            else if (r.type === 'childList' && !ownNode(r.target)) {
                r.addedNodes.forEach(n => { if (!ownNode(n)) scanNotice(n.textContent); });
            }
        }
        const list = [...changeWaiters];
        changeWaiters.clear();
        list.forEach(fn => fn());
    });

    function tick(ms) {
        if (stopped) return Promise.resolve();
        return new Promise(resolve => {
            const done = () => {
                clearTimeout(timer);
                changeWaiters.delete(done);
                resolve();
            };
            const timer = setTimeout(done, ms);
            changeWaiters.add(done);
        });
    }

    async function waitFor(fn, ms) {
        const end = Date.now() + ms;
        while (!stopped && Date.now() < end) {
            if (fn()) return true;
            await tick(30); // thức dậy ngay khi giao diện đổi (tab ẩn thì bộ đếm giờ bị hãm)
        }
        return !stopped && fn();
    }

    // Giữ phím KHÔNG gửi keydown lặp: phím lặp lọt qua bộ lọc của mini-game làm nhân vật di chuyển
    function downKey(key) {
        if (heldKeys.has(key)) return;
        heldKeys.add(key);
        keyEvent('keydown', key);
    }

    // Lệnh qua sự kiện của nút cảm ứng (page_bridge.js). Phím F/R do Phaser xử lý theo khung hình, mà tab bị ẩn
    // thì Phaser dừng vẽ: phím nằm chờ tới lúc quay lại tab (thả câu không ăn, nhả dây không kịp → đứt).
    // Sự kiện nút cảm ứng thì game xử lý ngay cả khi tab ẩn.
    const hasBridge = () => document.documentElement.dataset.ctlAutoBridge === '1';
    function gameEvent(cmd) {
        if (!hasBridge()) return false;
        window.dispatchEvent(new CustomEvent('ctl-auto:game', { detail: cmd }));
        return true;
    }

    // Thả câu / tương tác: như chạm nhãn «Câu cá»; chưa có cầu nối (trang mở trước khi cài bản mới) thì bấm F
    async function interact() {
        if (!gameEvent('tuong-tac')) await pressKey('F');
    }

    // Cửa sổ mất focus (chuyển tab / chuyển app): game tự nhả cuốn dây (window 'blur' → rGiu = false, gửi nhả lên server).
    // Chạy lại các hàm đăng ký ngay SAU khi game xử lý xong sự kiện đó (MessageChannel: không bị hãm như setTimeout).
    const blurHooks = new Set();
    window.addEventListener('blur', () => {
        const ch = new MessageChannel();
        ch.port1.onmessage = () => blurHooks.forEach(fn => fn());
        ch.port2.postMessage(0);
    });

    // Giữ/nhả cuốn dây có giới hạn tần suất (mỗi lần đổi là một gói tin gửi lên server).
    // Chỉ giới hạn lúc bắt đầu giữ; nhả thì luôn nhả ngay (nhả trễ là đứt dây).
    // Đang giữ thì nhắc lại định kỳ: game có thể tự nhả (mất focus); game tự lọc lệnh trùng nên không tốn gói tin.
    function reelSwitch() {
        let on = false, at = 0, sentAt = 0;
        const send = want => {
            sentAt = performance.now();
            if (gameEvent(want ? 'giu:1' : 'giu:0')) return;
            if (want) { releaseKey('R'); downKey('R'); } else releaseKey('R');
        };
        const reassert = () => { if (on) send(true); };
        blurHooks.add(reassert);
        return {
            set(want) {
                if (want === on) {
                    if (on && hasBridge() && performance.now() - sentAt > 250) send(true);
                    return;
                }
                if (want && performance.now() - at < 50) return;
                on = want;
                at = performance.now();
                send(want);
            },
            get on() { return on; },
            off() { blurHooks.delete(reassert); on = false; send(false); releaseKey('R'); }
        };
    }

    // Lặp tới khi khung mini-game biến mất hẳn. Tìm lại khung mỗi vòng: giao diện có thể vẽ lại phần tử mới.
    async function* miniFrames(sel) {
        let goneAt = 0;
        while (!stopped) {
            const root = qs(sel);
            if (!root) {
                goneAt ||= Date.now();
                if (Date.now() - goneAt > 250) return;
                await tick(4);
                continue;
            }
            goneAt = 0;
            yield root;
        }
    }

    // ----- Kéo cá kiểu lực căng -----
    // Lực căng trên trang là số server gửi về; lệnh nhả R cũng phải mất một vòng mạng mới có hiệu lực.
    // Vì vậy không nhả theo ngưỡng cố định mà dự đoán lực căng sau "độ trễ" đó: cá tăng căng càng nhanh
    // (cá hiếm) thì nhả càng sớm. Độ trễ tự đo lại mỗi lần nhả (từ lúc nhả tới lúc lực căng hết tăng).
    //   limit: không để lực căng dự đoán vượt mức này (đứt ở 100%, thanh đỏ từ 80%)
    //   tired: như limit nhưng lúc cá đã mệt (tăng chậm, cho cuốn sát hơn)
    //   hardCap: vượt mức này là nhả, dù đang tăng chậm
    //   resume: đang nhả mà lực căng giảm xuống mức này thì cuốn lại
    // Game báo kiểu kéo riêng của con đang cắn câu bằng một dòng chữ; Cá Vương thì luôn kéo thận trọng.
    const PULL = {
        thuong:    { limit: 0.86, tired: 0.92, hardCap: 0.82, resume: 0.60 },
        lao_nhanh: { limit: 0.86, tired: 0.92, hardCap: 0.82, resume: 0.60, label: 'lao nhanh' },
        lan_sau:   { limit: 0.84, tired: 0.90, hardCap: 0.80, resume: 0.62, label: 'lặn sâu' },
        quay_manh: { limit: 0.72, tired: 0.84, hardCap: 0.68, resume: 0.45, label: 'quẫy mạnh' },
        vuong:     { limit: 0.70, tired: 0.82, hardCap: 0.66, resume: 0.42, label: 'Cá Vương' }
    };
    const LAG = { min: 0.12, max: 0.8 };
    let tensionLag = 0.35; // giây; giữ qua các con cá để học dần theo mạng
    // Cá có thể bất ngờ lao/quẫy lúc đang cuốn: tool chỉ thấy sau một vòng mạng, trong lúc đó lực căng
    // vẫn tăng. Nên trần lực căng khi cuốn = 1 − "mức vọt" − dư an toàn, với mức vọt = lực căng tăng nhiều
    // nhất trong một khoảng dài bằng độ trễ (gồm cả cú giật tức thời). Học từ chính con cá và nhớ theo
    // kiểu kéo cho những con sau.
    const SURGE_MARGIN = 0.06, CAP_MIN = 0.4;
    // Hết giờ thì cá cũng thoát (Cá Vương chỉ có khoảng 23 giây): nếu theo đà hiện tại không kéo kịp vào bờ
    // thì nới trần dần lên tới mức này. Thoát vì hết giờ hay đứt dây đều mất cá, nên cuối giờ chấp nhận rủi ro.
    const CAP_URGENT = 0.92;

    // Số giây còn lại ở góc khung «Kéo cá» (ví dụ "23s")
    function tensionTimeLeft(root) {
        for (const s of root.querySelectorAll('span')) {
            const m = /^(\d+)\s*s$/.exec(s.textContent.trim());
            if (m) return +m[1];
        }
        return NaN;
    }
    const learnedSurge = {}; // kiểu kéo → mức vọt (tỉ lệ 0..1)
    // Nhả một nhịp khi cá vừa lao sang bên: dài tối đa LUNGE_MAX_MS, chỉ khi căng từ LUNGE_MIN_CANG,
    // và cách nhịp trước ít nhất LUNGE_GAP_MS cuốn dây
    const LUNGE_MAX_MS = 350, LUNGE_MIN_CANG = 0.3, LUNGE_GAP_MS = 1000;

    // Gộp các kiểu kéo đang áp dụng: lấy ngưỡng thận trọng nhất
    function pullProfile(since, king) {
        const keys = new Set(hints.filter(h => h.at >= since).map(h => h.hint));
        if (king) keys.add('vuong');
        const list = [...keys].map(k => PULL[k]).filter(Boolean);
        if (!list.length) return PULL.thuong;
        const min = f => Math.min(...list.map(p => p[f]));
        return {
            limit: min('limit'), tired: min('tired'), hardCap: min('hardCap'), resume: min('resume'),
            label: list.map(p => p.label).join(', ')
        };
    }

    async function playTension({ since = Date.now(), king = false, delayMs = 0 } = {}) {
        const reel = reelSwitch();
        const startedAt = performance.now();
        // Vừa cắn câu: chưa cuốn ngay (cá hiếm / Cá Vương giật mạnh lúc đầu, cuốn liền là đứt dây).
        // Trong lúc chờ vẫn đọc lực căng để học mức vọt và vẫn kéo A / D theo hướng cá.
        const reelFrom = startedAt + delayMs;
        const samples = [];
        let dir = 0; // -1 = giữ A, 1 = giữ D
        let lungeAt = -Infinity; // lúc cá vừa đổi hướng lao (phím A / D mới gửi, chưa kịp có tác dụng)
        // Nhả vì chờ đầu trận / cá vừa lao (không phải vì lực căng nguy hiểm): hết lý do thì cuốn lại ngay,
        // không đợi lực căng tụt xuống mức «cuốn lại» (cá hiếm / Cá Vương giữ dây căng, đợi thì không bao giờ cuốn).
        let resumeNext = true;
        let lastOnAt = startedAt;
        const dirKey = d => (d < 0 ? 'A' : 'D');
        let last = null, rate = 0;  // rate: lực căng tăng bao nhiêu (tỉ lệ 0..1) mỗi giây
        let probe = null;           // đo độ trễ: { at, peak, peakAt } kể từ lúc nhả
        let maxCang = 0;
        let prof = pullProfile(since, king);
        let surge = 0;
        const hist = []; // [{ t, c }] trong một khoảng độ trễ gần nhất
        let progStart = null;
        try {
            for await (const root of miniFrames(SEL.tension)) {
                prof = pullProfile(since, king); // gợi ý có thể tới trễ một chút sau khi giật
                const pkey = prof.label || 'thuong';
                const vung = +root.dataset.vung || 0;   // 0 bình thường, 1 sắp vùng, 2 đang vùng
                const ca = +root.dataset.ca || 0;       // 1 lao phải, -1 lao trái
                const cang = parseFloat(root.querySelector('[data-keo-cang]')?.dataset.keoCang) || 0;
                const tienDo = parseFloat(root.querySelector('[data-keo-cang-tien-do]')?.dataset.keoCangTienDo) || 0;
                const tired = vung === 0 && ca === 0 && /mệt/i.test(root.textContent);
                const now = performance.now();
                maxCang = Math.max(maxCang, cang);

                // Tốc độ tăng: chỉ tính khi số đổi (server gửi số mới), đứng yên lâu thì coi như 0
                if (!last) last = { cang, t: now };
                else if (cang !== last.cang) {
                    const dt = (now - last.t) / 1000;
                    if (dt > 0.008) rate = rate * 0.4 + ((cang - last.cang) / dt) * 0.6;
                    last = { cang, t: now };
                } else if (now - last.t > 300) rate = 0;

                // Đo độ trễ: từ lúc nhả tới đỉnh lực căng
                if (probe) {
                    if (cang > probe.peak) { probe.peak = cang; probe.peakAt = now; }
                    else if (cang < probe.peak - 0.01) {
                        const measured = (probe.peakAt - probe.at) / 1000 + 0.05;
                        tensionLag = Math.min(LAG.max, Math.max(LAG.min, tensionLag * 0.6 + measured * 0.4));
                        probe = null;
                    } else if (now - probe.at > 1500) probe = null;
                }

                // Mức vọt: lực căng tăng nhiều nhất trong một khoảng độ trễ (con này hoặc con cùng kiểu trước đó)
                hist.push({ t: now, c: cang });
                while (hist.length && now - hist[0].t > tensionLag * 1000) hist.shift();
                const rise = cang - Math.min(...hist.map(h => h.c));
                if (rise > surge) surge = rise;
                const surgeNow = Math.max(surge, learnedSurge[pkey] || 0);
                const safeCap = Math.max(CAP_MIN, Math.min(prof.hardCap, 1 - surgeNow - SURGE_MARGIN));

                // Đà kéo vào bờ (tính cả lúc nhả) so với thời gian còn lại
                const left = tensionTimeLeft(root);
                if (!progStart) progStart = { t: now, p: tienDo };
                const elapsed = (now - progStart.t) / 1000;
                const prog = elapsed > 2 ? Math.max(0, (tienDo - progStart.p) / elapsed) : NaN;
                let urgency = 0;
                if (Number.isFinite(left) && Number.isFinite(prog) && left > 0) {
                    // cần đà gấp bao nhiêu lần hiện tại (để dư 15% thời gian)
                    const need = (1 - tienDo) / Math.max(prog * left * 0.85, 1e-3);
                    urgency = Math.min(1, Math.max(0, (need - 0.9) * 2));
                }
                const cap = safeCap + (Math.max(safeCap, CAP_URGENT) - safeCap) * urgency;
                const resume = Math.min(prof.resume + (cap - safeCap), cap - 0.15);

                const predicted = cang + Math.max(0, rate) * tensionLag;
                const limit = Math.min((tired ? prof.tired : prof.limit) + (cap - safeCap), cap + 0.04);
                // Sắp vùng / đang vùng: nhả hẳn. Còn lại nhả khi lực căng dự đoán chạm ngưỡng.
                const holding = now < reelFrom;
                // Cá vừa lao sang bên: phím kéo ngược chỉ có tác dụng sau một vòng mạng, trong lúc đó vừa cuốn
                // vừa bị cá kéo thì lực căng vọt rất nhanh (cá hiếm / kéo nhanh gấp đôi là đứt). Nhả một nhịp.
                const lunging = now - lungeAt < Math.min(tensionLag * 1000 + 60, LUNGE_MAX_MS);
                const danger = holding || lunging || vung >= 1 || cang >= cap || predicted >= limit;
                const wasOn = reel.on;
                if (danger) reel.set(false);
                // Đang cuốn: set lại để nhắc định kỳ. Nhả quá 1,5 giây mà không nguy hiểm thì cũng cuốn lại (chống kẹt).
                else if (reel.on || resumeNext || (cang <= resume && rate <= 0.05) || now - lastOnAt > 1500) reel.set(true);
                if (reel.on) { lastOnAt = now; resumeNext = false; }
                if (wasOn && !reel.on) probe = { at: now, peak: cang, peakAt: now };
                if (reel.on) probe = null;

                // Cá lao bên nào thì kéo cần về bên kia
                const want = ca > 0 ? -1 : ca < 0 ? 1 : 0;
                if (want !== dir) {
                    if (dir) releaseKey(dirKey(dir));
                    if (want) {
                        downKey(dirKey(want));
                        // Chỉ nhả khi đang cuốn và dây đã khá căng; nhả xong phải cuốn lại ít nhất 1 giây
                        // mới nhả tiếp (cá đổi hướng liên tục thì không được nhả mãi, sẽ không bao giờ cuốn)
                        if (reel.on && cang >= LUNGE_MIN_CANG && now - lungeAt > LUNGE_MAX_MS + LUNGE_GAP_MS) {
                            if (reel.on) resumeNext = true;
                            lungeAt = now;
                            reel.set(false); // nhả ngay trong vòng này, không đợi vòng sau
                        }
                    }
                    dir = want;
                }

                const s = samples.at(-1);
                if (!s || s.c !== cang || s.v !== vung || s.ca !== ca || s.r !== +reel.on) {
                    samples.push({ t: Math.round(now - startedAt), c: cang, v: vung, ca, r: +reel.on, rate: +rate.toFixed(2) });
                    if (samples.length > 600) samples.shift();
                }

                const why = holding ? `chờ ${((reelFrom - now) / 1000).toFixed(1)}s rồi cuốn`
                    : lunging ? 'cá vừa lao, nhả một nhịp'
                    : vung === 2 ? 'CÁ VÙNG, nhả' : vung === 1 ? 'sắp vùng, nhả' : reel.on ? 'cuốn' : 'nhả';
                hudInfo(`${prof.label ? `[${prof.label}] ` : ''}căng ${Math.round(cang * 100)}% (trần ${Math.round(cap * 100)}%${urgency > 0 ? ' · gấp' : ''})${rate > 0.05 ? ` ↑${Math.round(rate * 100)}%/s → ${Math.round(predicted * 100)}%` : ''}` +
                    ` · ${why}${dir ? ` · kéo ${dir < 0 ? 'trái (A)' : 'phải (D)'}` : ''} · bờ ${Math.round(tienDo * 100)}%${Number.isFinite(left) ? ` · còn ${left}s` : ''}`);
                await tick(4); // kiểm tra dày hơn (giao diện đổi thì thức ngay, không chờ hết 4 ms)
            }
        } finally {
            reel.off();
            if (dir) releaseKey(dirKey(dir));
        }
        // Nhớ tốc độ vọt cho những con cùng kiểu (nghiêng về con mới, nhưng không quên hẳn con dữ)
        const pkey = prof.label || 'thuong';
        if (surge > 0) learnedSurge[pkey] = Math.max(surge, (learnedSurge[pkey] || 0) * 0.85);
        return { samples, maxCang, lag: +tensionLag.toFixed(2), profile: prof.label || 'thường', surge: +surge.toFixed(2) };
    }

    // ----- Kéo cá kiểu thanh dọc -----
    // Trả về { kim: vị trí phần mình điều khiển, c: vị trí cá/vùng đích, w: độ rộng vùng } theo tỉ lệ 0..1
    function readBar(root) {
        const box = root.querySelector('[data-keo-can]');
        if (box) {
            // Kiểu mới: khung xanh (mình giữ) đuổi theo bóng cá
            const h = pct(box.style.height);
            return {
                kim: pct(box.style.bottom) + h / 2,
                c: pct(root.querySelector('[data-keo-bong]')?.style.bottom),
                w: h
            };
        }
        // Kiểu cũ: kim vàng (mình giữ) phải nằm trong vùng sáng
        let kim = NaN, c = NaN, w = NaN;
        root.querySelectorAll('div').forEach(d => {
            const b = d.style.bottom;
            if (!b || !b.includes('%')) return;
            if (b.startsWith('calc')) kim = pct(b);
            else if (d.style.border) {
                w = pct(d.style.height);
                c = pct(b) + w / 2;
            }
        });
        return { kim, c, w };
    }

    // Quãng đường còn trôi khi đổi hướng lực: dv/dt = -a - k·v (k: giảm chấn của game, can = 0.35)
    const DAMP = -Math.log(0.35);
    const ACC_UP = 1.9, ACC_DOWN = 1.5;
    const coast = (v, a) => v <= 0 ? 0 : v / DAMP - (a / (DAMP * DAMP)) * Math.log(1 + DAMP * v / a);

    // Mặt đồng hồ (luyện hóa): góc quay -120°..120° ứng với 0..1; vùng sáng là một cung có mặt nạ conic-gradient
    function readDial(root) {
        let kim = NaN, c = NaN, w = NaN;
        const deg = t => { const m = /rotate\((-?[\d.]+)deg\)/.exec(t || ''); return m ? (+m[1] + 120) / 240 : NaN; };
        root.querySelectorAll('img').forEach(img => {
            if ((img.style.transform || '').includes('87.3%')) kim = deg(img.style.transform);
        });
        root.querySelectorAll('div').forEach(d => {
            const mask = d.style.maskImage || d.style.webkitMaskImage || '';
            if (!mask.includes('conic')) return;
            c = deg(d.style.transform);
            const f = /from\s+(-?[\d.]+)deg/.exec(mask);
            if (f) w = (-f[1] * 2) / 240;
        });
        return { kim, c, w };
    }

    async function playBar(sel = SEL.bar, reader = readBar, what = 'cá') {
        const reel = reelSwitch();
        let prev = null, v = 0, vc = 0;
        try {
            for await (const root of miniFrames(sel)) {
                const { kim, c, w } = reader(root);
                if (!Number.isFinite(kim) || !Number.isFinite(c)) { await tick(16); continue; }
                const now = performance.now();
                if (prev) {
                    const dt = (now - prev.t) / 1000;
                    if (dt > 0.004) {
                        v = v * 0.5 + ((kim - prev.kim) / dt) * 0.5;
                        vc = vc * 0.7 + ((c - prev.c) / dt) * 0.3;
                    }
                }
                prev = { kim, c, t: now };

                // Đích: vị trí cá một chút nữa; điều khiển theo quãng phanh để không vọt qua
                const target = c + vc * 0.12;
                const hold = v >= 0
                    ? kim + coast(v, ACC_DOWN) < target   // đang lên: nhả bây giờ thì dừng ở đâu?
                    : kim - coast(-v, ACC_UP) < target;   // đang xuống: giữ bây giờ thì dừng ở đâu?
                reel.set(hold);

                const inside = Math.abs(kim - c) <= (w || 0) / 2;
                hudInfo(`${inside ? 'trong vùng' : 'lệch'} · ${what === 'cá' ? `cá ${Math.round(c * 100)} · cần` : `vùng ${Math.round(c * 100)} · kim`} ${Math.round(kim * 100)} · ${reel.on ? 'giữ' : 'nhả'}`);
                await tick(16);
            }
        } finally {
            reel.off();
        }
    }

    // ----- Giật -----
    // Mỗi lần cá cắn chỉ giật MỘT lần: nút có thể còn hiện thêm chút vì độ trễ mạng,
    // giật lặp lại dễ bị game tính là giật sớm.
    let lastHookAt = 0;
    async function hookFish() {
        if (Date.now() - lastHookAt < 3000) { await tick(100); return; }
        // Phản xạ như người; tab bị ẩn thì bấm ngay (setTimeout lúc đó trễ tới ~1 giây, cá thoát).
        // Cá Vương: cả ao cắn cùng lúc, người giật trễ ít nhất mới được bốc → giật ngay.
        if (!document.hidden && !kingActive()) await wait(60 + Math.random() * 120);
        if (stopped || !qs(SEL.bite)) return;
        lastHookAt = Date.now();
        await pressKey('F');
        await waitFor(() => !qs(SEL.bite), 1500);
    }

    // ----- Bảng cá câu được (chrome.storage.local.fishLog, popup hiện) -----
    const FISH_LOG = 'fishLog', FISH_MAX = 300;
    // Bảng «khoe cá» của game: data-cau-ca-co = hạng, <b> = tên cá, «N cm», nhãn kỷ lục
    function readCaught() {
        const el = qs(SEL.caught);
        if (!el) return null;
        const m = /([\d.,]+)\s*cm/i.exec(el.textContent || '');
        return {
            ten: el.querySelector('b')?.textContent.trim() || 'Cá',
            co: el.dataset.cauCaCo || 'nho',
            dai: m ? parseFloat(m[1].replace(',', '.')) : null,
            kyLuc: !!el.querySelector('[data-cau-ca="ky-luc"]')
        };
    }
    // Không bao giờ làm hỏng vòng câu (vd. tiện ích vừa cập nhật mà chưa tải lại trang: chrome.* báo lỗi)
    function logFish(entry) {
        try {
            chrome.storage.local.get(FISH_LOG, r => {
                try {
                    const list = Array.isArray(r?.[FISH_LOG]) ? r[FISH_LOG] : [];
                    list.unshift({ ...entry, at: Date.now() });
                    chrome.storage.local.set({ [FISH_LOG]: list.slice(0, FISH_MAX) });
                } catch { /* bỏ qua */ }
            });
        } catch { /* bỏ qua */ }
    }

    // Kéo cá hỏng: báo lý do và ghi diễn biến lực căng ra Console (F12, lọc "CTL Auto") để chỉnh ngưỡng
    function reportLoss(kind, miniAt, info) {
        const LOSS = ['dut_day', 'dut', 'thoat', 'vuong_dut', 'vuong_hut'];
        const why = lastNotice && lastNotice.at >= miniAt && LOSS.includes(lastNotice.kind) ? lastNotice.label : 'không rõ lý do';
        toast(`Sổng cá: ${why}`, 'stopped', 3500);
        if (kind === 'tension' && info) {
            const end = info.samples.at(-1)?.t || 0;
            const tail = info.samples.filter(s => s.t >= end - 4000);
            console.warn(`[CTL Auto] Sổng cá (lực căng): ${why} · căng cao nhất ${Math.round(info.maxCang * 100)}%` +
                ` · kiểu kéo ${info.profile} · độ trễ đo được ${info.lag}s. 4 giây cuối (t ms, c lực căng, v vùng, ca hướng, r cuốn, rate /s):`);
            console.table(tail);
        } else {
            console.warn(`[CTL Auto] Sổng cá (thanh dọc): ${why}`);
        }
    }

    // Theo dõi thay đổi giao diện (thông báo + đánh thức tick) trong lúc chạy fn
    // Nhiều nơi cùng cần nghe trang (tính năng đang chạy + canh boss ngầm): đếm người dùng
    let domUsers = 0;
    function domWatchOn() {
        if (domUsers++ === 0) {
            domWatch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
        }
    }
    function domWatchOff() {
        if (domUsers === 0 || --domUsers > 0) return;
        domWatch.disconnect();
        changeWaiters.forEach(fn => fn());
    }

    async function withDomWatch(fn) {
        lastNotice = null;
        domWatchOn();
        try {
            return await fn();
        } finally {
            domWatchOff();
        }
    }

    async function runAutoFish(plan) {
        riaAt = 0;
        hints = [];
        kingUntil = 0;
        return withDomWatch(() => autoFishLoop(plan));
    }

    async function autoFishLoop(plan) {
        const total = plan.baits > 0 ? plan.baits : Infinity;
        let casts = 0, caught = 0, castFails = 0, rias = 0, lost = 0, kings = 0;
        let needRest = false, waitingSince = 0, castAt = 0, lastBait = NaN;
        const step = note => hudStep({ note: `${note} · ${caught} cá${kings ? ` · ${kings} lần kéo được Cá Vương` : ''}` });
        const noticeSince = (t, ...kinds) => lastNotice && lastNotice.at >= t && kinds.includes(lastNotice.kind);

        let shownAt = 0;
        while (!stopped) {
            const st = fishState();
            if (st !== 'waiting') waitingSince = 0;

            // Game báo giật trễ bao nhiêu ms với Cá Vương: hiện lên HUD (không chặn vòng lặp)
            if (lastNotice && lastNotice.at > shownAt && lastNotice.ms !== undefined) {
                shownAt = lastNotice.at;
                const miss = lastNotice.kind === 'vuong_hut';
                toast(`${miss ? 'Cá Vương thoát' : 'Móc được Cá Vương'} · giật trễ ${lastNotice.ms} ms`, miss ? 'stopped' : 'running', 3000);
            }

            if (st === 'tension' || st === 'bar') {
                const king = kingActive();
                step(king ? 'Kéo CÁ VƯƠNG' : st === 'tension' ? 'Kéo cá (lực căng)' : 'Kéo cá (giữ trong vùng)');
                const miniAt = Date.now();
                const since = Math.min(miniAt, lastHookAt || miniAt) - 500;
                const info = st === 'tension' ? await playTension({ since, king, delayMs: plan.reelDelayMs }) : await playBar();
                // Cá thường có bảng «khoe»; Cá Vương chỉ báo chữ «Kéo được Cá Vương lên mặt nước»
                if (await waitFor(() => qs(SEL.caught) || noticeSince(miniAt, 'vuong_ok'), 1500)) {
                    if (noticeSince(miniAt, 'vuong_ok')) {
                        kings++;
                        logFish({ ten: 'Cá Vương (chờ cuối đợt)', co: 'vuong', dai: null, kyLuc: false });
                        toast('Kéo được Cá Vương! Chờ cuối đợt xem ai giữ được', 'running', 4000);
                    } else {
                        caught++;
                        logFish(readCaught() || { ten: 'Cá', co: 'nho', dai: null, kyLuc: false });
                    }
                } else if (!stopped) {
                    lost++;
                    reportLoss(st, miniAt, info);
                }
                needRest = !king;
                continue;
            }

            if (st === 'bite') {
                step(kingActive() ? 'Giật CÁ VƯƠNG!' : 'Giật!');
                await hookFish();
                continue;
            }

            // Cá rỉa sạch mồi: thu câu (nếu bảng chờ còn mở) và thả lại ngay, không nghỉ
            if (riaAt > castAt && (st === 'waiting' || st === 'idle')) {
                castAt = Date.now();
                rias++;
                toast('Cá rỉa mất mồi → thả lại ngay', 'running');
                if (st === 'waiting') {
                    qs(SEL.quit)?.click();
                    await waitFor(() => fishState() === 'idle', 3000);
                }
                needRest = false;
                continue;
            }

            if (st === 'waiting') {
                castFails = 0;
                // «Còn N mồi» (mồi giun). Loại mồi khác hết thì game tự quay về mồi giun nên không tính.
                const m = /^còn\s*(\d+)\s*mồi/i.exec((qs('[data-cau-ca-moi]')?.textContent || '').trim().normalize('NFC'));
                if (m) lastBait = +m[1];
                waitingSince ||= Date.now();
                const sec = Math.floor((Date.now() - waitingSince) / 1000);
                const king = kingActive();
                step(king ? 'Chờ Cá Vương cắn (giật ngay khi phao chìm)' : 'Chờ cá cắn');
                hudInfo(`${sec} giây`);
                // Cá Vương cắn sau 30–60 giây và cả ao cùng lúc: không thu câu giữa chừng
                if (sec > 120 && !king) {
                    // Treo quá lâu: thu câu rồi thả lại
                    qs(SEL.quit)?.click();
                    toast('Chờ quá lâu, thu câu thả lại', 'stopped');
                    await waitFor(() => fishState() === 'idle', 3000);
                    needRest = true;
                }
                await tick(250); // thức dậy ngay khi nút Giật hiện ra
                continue;
            }

            // idle: thả câu
            if (casts >= total) break;

            // Thiên Trì: chỉ thả khi hội cho thả (giờ câu còn mồi, hoặc nút «Thả câu Cá Vương» đang hiện)
            const pond = pondCastable();
            if (pond && !pond.ok) {
                step(pond.why);
                hudInfo('');
                needRest = false;
                castFails = 0;
                await tick(1000);
                continue;
            }
            if (needRest && !pond?.king) {
                step('Nghỉ');
                hudInfo('');
                await wait(vary(plan.restMs));
                needRest = false;
                continue; // kiểm tra lại trạng thái sau khi nghỉ
            }
            castAt = Date.now();
            if (pond?.king) {
                // Đợt Cá Vương: thả ngay, đứng đâu trong ao cũng được
                step('Thả câu Cá Vương');
                kingUntil = Date.now() + 120000;
                qs(SEL.kingCast).click();
            } else {
                step('Thả câu');
                await interact();
            }
            needRest = false;
            casts++;
            updateHud(casts);
            if (!(await waitFor(() => fishState() !== 'idle', 2500))) {
                casts--;
                if (pond) {
                    // Ở Thiên Trì không dừng: có thể vừa hết lượt/đổi pha, chờ rồi thử lại
                    if (noticeSince(castAt, 'vuong_tre')) {
                        // Quá muộn cho đợt này: chờ đợt sau, không bấm thả liên tục
                        step('Không kịp thả đợt này, chờ đợt Cá Vương sau');
                        await waitFor(() => !qs(SEL.kingCast) || fishState() !== 'idle', 90000);
                    } else {
                        needRest = !pond.king;
                        await tick(1500);
                    }
                    continue;
                }
                if (document.hidden && !hasBridge()) {
                    // Tab ẩn và chưa có cầu nối: phím F nằm chờ Phaser, không phải lỗi. Chờ quay lại tab rồi thả tiếp.
                    step('Tab đang ẩn: tải lại trang game một lần để tool câu được cả khi ẩn tab');
                    await waitFor(() => !document.hidden, 3600000);
                    continue;
                }
                castFails++;
                // Không tự dừng, không chờ: thả hụt thường là tạm thời (NPC / người chơi đi ngang làm F tương tác nhầm,
                // bảng khác đang mở, mạng chậm…). Thả lại ngay cho tới khi người dùng bấm Dừng.
                const seen = recentTexts.filter(r => r.at >= castAt - 300).map(r => r.text);
                console.warn(`[CTL Auto] Thả câu không ăn (lần ${castFails} liên tiếp) · tab ẩn: ${document.hidden}` +
                    ` · cầu nối: ${hasBridge()} · mồi còn: ${Number.isFinite(lastBait) ? lastBait : '?'} · chữ game hiện lúc đó:`, seen);
                step(`Thả câu không ăn (lần ${castFails}), thả lại ngay`);
                const outOfBait = noticeSince(castAt - 500, 'het_moi') || lastBait === 0;
                hudInfo(outOfBait ? 'có vẻ hết mồi: mua thêm hoặc bấm Dừng'
                    : seen.length ? `game báo: «${seen.at(-1).slice(0, 60)}»` : 'có thể NPC/người đi ngang, chờ rồi thử lại');
                needRest = false;
            }
        }
        return `Xong: thả ${casts} lần, câu được ${caught} con${kings ? `, kéo được Cá Vương ${kings} lần` : ''}` +
            `${lost ? `, sổng ${lost} con` : ''}${rias ? `, ${rias} lần cá rỉa mồi` : ''}`;
    }


    // ==============================
    // LUYỆN HÓA CỔ TỰ ĐỘNG
    // ==============================
    // Bảng Cổ (phím V) có nút «Luyện hóa» trên mỗi thẻ cổ chưa luyện: button[data-co-luyen-nhanh=uid].
    // Bấm vào là vào mini-game giữ kim trong vùng sáng (giữ R đẩy kim lên, thả ra kim rơi), kiểu thanh dọc
    // [data-mini="luyen_hoa"] hoặc mặt đồng hồ [data-mini="luyen_hoa_dong_ho"]. Xong mini, game tự mở lại bảng Cổ.
    const SEL_LH = {
        panel: '[data-testid="bang-co"]',
        tabCo: 'button[data-co-the="co"]',
        quick: 'button[data-co-luyen-nhanh]',
        bar: '[data-mini="luyen_hoa"]',
        dial: '[data-mini="luyen_hoa_dong_ho"]'
    };
    const LH_RESULTS = ['lh_xong', 'lh_hong', 'lh_chay', 'lh_cn', 'lh_thuong'];

    const REFINE_IDLE_MS = 5000;   // hết cổ chưa luyện: mỗi lần chờ cổ mới tối đa chừng này rồi xem lại
    const REFINE_RETRY_MS = 60000; // con khó bị bỏ qua: sau chừng này thì thử lại

    async function runAutoRefine(plan) {
        return withDomWatch(() => autoRefineLoop(plan));
    }

    async function autoRefineLoop(plan) {
        const total = plan.count > 0 ? plan.count : Infinity;
        let done = 0, fails = 0, lost = 0, cnStops = 0, panelTries = 0;
        const tries = new Map();     // uid → số lần hỏng liên tiếp
        const skip = new Set();      // con hỏng quá nhiều lần: bỏ qua lượt này
        const restUntil = new Map(); // uid → lúc hết bị thương
        let lastUid = null;
        let skippedAt = 0;           // lúc bỏ qua con khó gần nhất
        const step = note => hudStep({ note: `${note} · xong ${done} con` });
        const resultSince = t => (lastNotice && lastNotice.at >= t && LH_RESULTS.includes(lastNotice.kind) ? lastNotice : null);

        const pick = () => {
            const now = Date.now();
            return [...document.querySelectorAll(SEL_LH.quick)].find(b => {
                const uid = b.dataset.coLuyenNhanh;
                return !b.disabled && !skip.has(uid) && !(restUntil.get(uid) > now);
            });
        };

        while (!stopped && done < total) {
            // Đang trong mini-game
            const mini = qs(SEL_LH.dial) ? SEL_LH.dial : qs(SEL_LH.bar) ? SEL_LH.bar : null;
            if (mini) {
                step('Luyện hóa: giữ kim trong vùng sáng');
                const at = Date.now();
                await playBar(mini, mini === SEL_LH.dial ? readDial : readBar, 'kim');
                const r = (await waitFor(() => resultSince(at), 3000)) ? resultSince(at) : null;
                const uid = lastUid;
                if (r?.kind === 'lh_xong') {
                    done++;
                    tries.delete(uid);
                    updateHud(done);
                } else if (r?.kind === 'lh_chay') {
                    lost++;
                    toast('Cổ chạy mất', 'stopped', 2500);
                } else if (r?.kind === 'lh_cn') {
                    cnStops++;
                    await recoverCn(plan, step);
                } else if (r?.kind === 'lh_thuong') {
                    if (uid) restUntil.set(uid, Date.now() + ((r.sec || 30) + 1) * 1000);
                } else if (!stopped) {
                    fails++;
                    const n = (tries.get(uid) || 0) + 1;
                    tries.set(uid, n);
                    if (uid && n >= plan.maxTries) {
                        skip.add(uid);
                        skippedAt = Date.now();
                        toast(`Luyện hỏng ${n} lần liền, tạm bỏ qua con này`, 'stopped', 3000);
                    }
                }
                continue;
            }

            // Chọn con tiếp theo trong bảng Cổ
            let btn = pick();
            if (!btn) {
                // Game tự mở lại bảng Cổ sau mỗi lượt luyện: chờ một chút
                if (await waitFor(() => pick() || qs(SEL_LH.bar) || qs(SEL_LH.dial), qs(SEL_LH.panel) ? 1500 : 3000)) continue;
                if (!qs(SEL_LH.panel)) {
                    if (++panelTries > 2) {
                        stop('Mở bảng Cổ (phím V) rồi bấm Bắt đầu');
                        break;
                    }
                    step('Mở bảng Cổ');
                    await pressKey('V');
                    await waitFor(() => qs(SEL_LH.panel), 2000);
                    continue;
                }
                const tab = qs(SEL_LH.tabCo);
                if (tab && tab.getAttribute('aria-selected') !== 'true') {
                    tab.click();
                    await waitFor(() => pick(), 1500);
                    continue;
                }
                // Còn con đang bị thương: chờ con sớm nhất
                const soonest = Math.min(...[...restUntil.values()].filter(t => t > Date.now()));
                if (Number.isFinite(soonest)) {
                    step('Cổ bị thương, chờ hồi');
                    hudInfo(`${Math.ceil((soonest - Date.now()) / 1000)} giây`);
                    await wait(Math.min(1000, soonest - Date.now()));
                    continue;
                }
                if (total !== Infinity) break; // hết cổ chưa luyện hóa
                // Chạy vô hạn: con khó (hỏng nhiều lần) thì một lúc sau thử lại; không còn con nào thì chờ cổ mới
                if (skip.size && Date.now() - skippedAt > REFINE_RETRY_MS) {
                    skip.clear();
                    tries.clear();
                    continue;
                }
                step(skip.size ? `Còn ${skip.size} con khó, thử lại sau` : 'Hết cổ chưa luyện hóa, chờ cổ mới');
                hudInfo('');
                await waitFor(() => pick() || qs(SEL_LH.bar) || qs(SEL_LH.dial), REFINE_IDLE_MS);
                continue;
            }
            panelTries = 0;

            lastUid = btn.dataset.coLuyenNhanh;
            step('Bấm Luyện hóa');
            hudInfo('');
            const at = Date.now();
            btn.click();
            // Vào mini-game, hoặc game báo lý do không vào được
            await waitFor(() => qs(SEL_LH.bar) || qs(SEL_LH.dial) || resultSince(at), 4000);
            const r = resultSince(at);
            if (r?.kind === 'lh_cn') { cnStops++; await recoverCn(plan, step); }
            else if (r?.kind === 'lh_thuong') restUntil.set(lastUid, Date.now() + ((r.sec || 30) + 1) * 1000);
            else if (!r && !qs(SEL_LH.bar) && !qs(SEL_LH.dial) && !stopped) {
                // Bấm mà game không phản hồi (đang làm việc khác…): tính là một lần hỏng để không kẹt mãi một con
                const n = (tries.get(lastUid) || 0) + 1;
                tries.set(lastUid, n);
                if (n >= plan.maxTries) { skip.add(lastUid); skippedAt = Date.now(); }
            }
        }

        const left = document.querySelectorAll(SEL_LH.quick).length;
        return `Xong: luyện hóa ${done} con` +
            `${fails ? `, hỏng ${fails} lần` : ''}${lost ? `, ${lost} con chạy mất` : ''}` +
            `${cnStops ? `, ${cnStops} lần hết chân nguyên` : ''}${skip.size ? `, bỏ qua ${skip.size} con khó` : ''}` +
            `${left && done >= total ? `, còn ${left} con chưa luyện` : ''}`;
    }

    // Hết chân nguyên: ngồi điều tức (X) một lúc rồi đứng dậy luyện tiếp
    async function recoverCn(plan, step) {
        toast('Hết chân nguyên: ngồi điều tức rồi luyện tiếp', 'stopped', 3000);
        step('Ngồi điều tức hồi chân nguyên');
        await pressKey('X');
        const end = Date.now() + plan.cnWaitMs;
        while (!stopped && Date.now() < end) {
            hudInfo(`còn ${Math.ceil((end - Date.now()) / 1000)} giây`);
            await wait(Math.min(1000, end - Date.now()));
        }
        if (!stopped) await pressKey('X');
    }


    // ==============================
    // THÔNG BÁO BOSS
    // ==============================
    // Canh ngầm thông báo boss đã chọn «sắp hiện / đã ra» → dừng tính năng đang chạy, kêu chuông,
    // hiện thông báo và đưa tab game lên trước. Không tự di chuyển: người chơi tự đi tới boss.
    const BOSS_SOON = /\bsap (ra|hien|xuat hien|troi)|\bda ra\b|xuat hien|vua hien/;
    // Boss đã chết / bị thu phục / bỏ đi: không đi nữa
    const BOSS_GONE = /\bbi ha\b|thu phuc|bo di|da bi\b/;

    // Gộp các luật đã chọn: luật nào khớp trước thì lấy
    function bossMatcher(plan) {
        const list = plan.rules.map(ruleMatcher);
        return t => {
            for (const m of list) {
                const hit = m(t);
                if (hit) return hit;
            }
            return null;
        };
    }

    // Một luật: dòng chữ mới có phải boss đang chờ sắp ra / vừa ra không? → { text, folded, map } | null
    function ruleMatcher(plan) {
        const fold = s => foldText(s);
        const reMap = m => new RegExp(`\\bo ${fold(m).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
        const targets = (plan.targets || []).map(x => ({ ...x, name: fold(x.boss), re: reMap(x.map) }));
        const names = plan.bosses.map(fold).filter(Boolean);
        const chuyen = fold(plan.chuyen);
        return t => {
            const f = fold(t);
            if (f.length > 300 || !BOSS_SOON.test(f) || BOSS_GONE.test(f)) return null;
            // Map trong câu: «… hiện ở {map} sau 30 giây», «… đã ra ở {map}, gần …», «… vừa hiện ở {map} (Nhị chuyển)»
            const where = /(?:hien|ra) o (.+?)(?= sau \d| \(|,|\.|$)/.exec(f)?.[1]?.trim() || '';
            // «Đầu đàn …»; có khi chữ «Đ» nằm riêng một chỗ nên trang chỉ còn «ầu đàn …»
            const dauDan = /(^|[^a-z])d?au dan\b/.test(f);
            const hit = map => ({ text: t.trim().replace(/\s+/g, ' '), folded: f, map });
            if (chuyen) { // bất kỳ đầu đàn chuyển này
                const named = targets.find(x => f.includes(x.name));
                const atMap = targets.find(x => x.re.test(f));
                if (named) return hit(where || named.map);
                if (dauDan && (f.includes(chuyen) || atMap)) return hit(where || atMap?.map || '');
                return null;
            }
            if (targets.length) { // một con: canh theo map của nó
                const x = targets.find(x => x.re.test(f) && (dauDan || f.includes(x.name)));
                return x ? hit(x.map) : null;
            }
            return names.some(n => f.includes(n)) ? hit(plan.map) : null; // tự nhập tên
        };
    }

    // ---- Canh ngầm: chạy song song với câu cá / luyện hóa / chuỗi thao tác ----
    const BOSS_KEY = 'ctlAutoBossWatch';   // sessionStorage: tải lại trang (cùng tab) vẫn canh tiếp
    const BOSS_REPEAT = 3 * 60000;         // cùng một map: báo một lần trong 3 phút («sắp hiện» rồi «đã ra»)
    let bossWatch = null;                  // { plan, hook, seen }

    function bossWatchStart(rawConfig, { quiet = false } = {}) {
        const plan = buildPlan({ ...rawConfig, mode: 'boss' });
        if (!plan.rules.length) {
            toast('Chưa chọn boss cần chờ', 'stopped');
            return;
        }
        bossWatchStop(true);
        const match = bossMatcher(plan);
        const w = { plan, seen: new Map() }; // map → lúc đã báo
        w.hook = t => {
            if (bossWatch !== w) return;
            const hit = match(t);
            if (!hit) return;
            const key = foldText(hit.map) || hit.folded;
            if (Date.now() - (w.seen.get(key) || 0) < BOSS_REPEAT) return;
            w.seen.set(key, Date.now());
            bossAlert(hit).catch(() => {});
        };
        bossWatch = w;
        textHooks.add(w.hook);
        domWatchOn();
        try { sessionStorage.setItem(BOSS_KEY, JSON.stringify({ boss: rawConfig.boss })); } catch { /* bỏ qua */ }
        showBossBadge(plan.watchLabel);
        if (!quiet) toast(`Đang canh ngầm: ${plan.watchLabel}`, 'running', 3000);
    }

    function bossWatchStop(silent = false) {
        if (!bossWatch) return;
        textHooks.delete(bossWatch.hook);
        domWatchOff();
        bossWatch = null;
        try { sessionStorage.removeItem(BOSS_KEY); } catch { /* bỏ qua */ }
        document.getElementById('ctl-auto-boss')?.remove();
        if (!silent) toast('Đã tắt canh boss', 'stopped');
    }

    // Boss sắp ra: dừng tính năng đang chạy (để không giành phím với bạn), kêu chuông, đưa tab game lên
    async function bossAlert(hit) {
        if (!stopped) {
            stop('Boss sắp ra: đã dừng ' + (hudState.plan?.label || 'tính năng đang chạy'));
            await runDone;
        }
        beep();
        toast(`🔔 ${hit.text}`, 'running', 30000);
        console.info('[CTL Auto] Thông báo boss:', hit.text);
        await focusGameTab();
    }

    function showBossBadge(label) {
        let el = document.getElementById('ctl-auto-boss');
        if (!el) {
            el = document.createElement('div');
            el.id = 'ctl-auto-boss';
            Object.assign(el.style, {
                position: 'fixed', right: '12px', bottom: '12px', zIndex: 2147483646,
                padding: '4px 10px', borderRadius: '999px', pointerEvents: 'none',
                background: 'rgba(14,18,14,.78)', color: '#e9d79a', border: '1px solid #8a7433',
                font: '600 11px system-ui, Arial, sans-serif', opacity: '.85'
            });
            document.documentElement.append(el);
        }
        el.textContent = `🔔 Canh boss: ${label}`;
    }

    function beep() {
        try {
            const ctx = new AudioContext();
            [0, 0.25, 0.5].forEach(at => {
                const o = ctx.createOscillator(), g = ctx.createGain();
                o.frequency.value = 880;
                g.gain.value = 0.15;
                o.connect(g).connect(ctx.destination);
                o.start(ctx.currentTime + at);
                o.stop(ctx.currentTime + at + 0.15);
            });
            setTimeout(() => ctx.close(), 1500);
        } catch { /* trình duyệt chặn âm thanh khi chưa bấm vào trang */ }
    }

    async function focusGameTab() {
        try { await chrome.runtime.sendMessage({ focusTab: true }); } catch { /* extension vừa cập nhật */ }
        window.focus();
        // Game chỉ đi / vẽ khi tab hiện: chờ tab hiện lên
        await waitFor(() => document.visibilityState === 'visible', 3000);
    }



    // ==============================
    // ENGINE
    // ==============================

    async function doInput(a, holdMs = 0) {
        if (a.input === 'key' || a.type === 'key') {
            await pressKey(a.key || 'F', holdMs);
        } else {
            await clickMouse(+a.x || 0, +a.y || 0, BUTTONS[a.button] ?? 0, holdMs);
        }
    }

    let lastCastAt = 0;

    async function runAction(a) {
        if (a.isCast) lastCastAt = Date.now();
        switch (a.type) {
            case 'key':
                await pressKey(a.key || 'F', a.mode === 'hold' ? vary(toMs(a.hold, a.holdUnit)) : 0);
                break;

            case 'mouse':
                await clickMouse(+a.x || 0, +a.y || 0, BUTTONS[a.button] ?? 0,
                    a.mode === 'hold' ? vary(toMs(a.hold, a.holdUnit)) : 0);
                break;

            case 'spam': {
                const every = Math.max(30, toMs(a.interval, a.intervalUnit));
                const end = Date.now() + vary(toMs(a.duration, a.durationUnit));
                while (!stopped && Date.now() < end) {
                    await doInput(a);
                    await wait(Math.min(vary(every), end - Date.now()));
                }
                break;
            }

            case 'watch': {
                const r = await runWatch(a);
                if (r !== true) return false; // hết giờ hoặc cần thả lại: bỏ bước kéo, nghỉ rồi thả câu lại
                break;
            }

            case 'holdWatch':
                if (!(await runHoldWatch(a))) return false;
                break;

            case 'wait':
            default:
                break;
        }

        await wait(vary(toMs(a.delay, a.delayUnit)));
        return true;
    }

    function releaseAll() {
        [...heldKeys].forEach(releaseKey);
        repeatTimers.forEach(clearInterval);
        repeatTimers.clear();
        heldMouse.forEach((p, b) => mouseUp(p.x, p.y, b));
        heldMouse.clear();
    }

    function run(rawConfig) {
        const p = runInner(rawConfig);
        runDone = p.catch(() => {});
        return p;
    }

    async function runInner(rawConfig) {
        if (!stopped) return;
        const plan = buildPlan(rawConfig);
        if (plan.boss) { // Thông báo boss: bật canh ngầm, không chiếm chỗ tính năng khác
            bossWatchStart(rawConfig);
            return;
        }
        if (!plan.auto && !plan.refine && !plan.actions.length) {
            toast('Chưa có thao tác nào', 'stopped');
            return;
        }

        stopped = false;
        jitterPct = plan.jitter;
        chrome.storage.local.set({ runStatus: 'running' });

        const startedAt = Date.now();
        const total = plan.refine ? (plan.count > 0 ? plan.count : Infinity)
            : plan.auto ? (plan.baits > 0 ? plan.baits : Infinity)
            : plan.loopMode === 'infinite' ? Infinity
            : plan.loopMode === 'count' ? plan.loopCount : 1;

        let stopTimer;
        if (plan.stopAfterMs > 0) {
            stopTimer = setTimeout(() => stop('Hết thời gian hẹn'), plan.stopAfterMs);
        }

        showHud(plan, startedAt, total);

        let doneText = '';
        try {
            if (plan.refine) {
                updateHud(0);
                doneText = await runAutoRefine(plan);
            } else if (plan.auto) {
                updateHud(0);
                doneText = await runAutoFish(plan);
            } else {
                let n = 0;
                while (!stopped && n < total) {
                    updateHud(n + 1);
                    let skipping = false;
                    for (const a of plan.actions) {
                        if (stopped) break;
                        if (skipping && !a.always) continue;
                        hudStep(a);
                        if (!(await runAction(a))) skipping = true; // hết giờ chờ cá: bỏ qua kéo cá
                    }
                    n++;
                }
                doneText = `Hoàn tất ${n} lượt`;
            }
        } finally {
            clearTimeout(stopTimer);
            releaseAll();
        }
        const finishedNaturally = !stopped;
        stopped = true;
        hideHud();
        chrome.storage.local.set({ runStatus: 'stopped' });
        if (finishedNaturally) toast(doneText, 'running', 4000);
    }

    function stop(reason = 'Đã dừng') {
        if (stopped) return;
        stopped = true;
        releaseAll();
        hideHud();
        chrome.storage.local.set({ runStatus: 'stopped' });
        toast(reason, 'stopped');
    }


    // ==============================
    // HUD (hiển thị khi đang chạy)
    // ==============================

    let hudState = {};

    function showHud(plan, startedAt, total) {
        hideHud();
        hud = document.createElement('div');
        hud.id = 'ctl-auto-hud';
        Object.assign(hud.style, {
            position: 'fixed', left: '50%', bottom: '14px', transform: 'translateX(-50%)',
            zIndex: 2147483647, padding: '6px 12px', borderRadius: '999px',
            background: 'rgba(14,18,14,.88)', color: '#e9e4cf',
            border: '1px solid #c8a24a', font: '600 12px system-ui, Arial, sans-serif',
            pointerEvents: 'none', whiteSpace: 'nowrap', boxShadow: '0 4px 16px #0006'
        });
        document.documentElement.append(hud);
        hudState = { plan, startedAt, total, loop: 1, step: '' };
        hudTimer = setInterval(renderHud, 500);
        renderHud();
    }

    function updateHud(loop) { hudState.loop = loop; renderHud(); }
    function hudStep(a) { hudState.step = a.note || ''; hudState.info = ''; renderHud(); }
    function hudInfo(t) { hudState.info = t; renderHud(); }
    function flashHud() {
        if (!hud) return;
        hud.style.borderColor = '#5aa866';
        clearTimeout(hud._f);
        hud._f = setTimeout(() => hud && (hud.style.borderColor = '#c8a24a'), 300);
    }

    function renderHud() {
        if (!hud) return;
        const s = Math.floor((Date.now() - hudState.startedAt) / 1000);
        const time = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
        const loop = testing ? 'khớp thì viền xanh' : hudState.total === Infinity ? `lượt ${hudState.loop}` : `lượt ${hudState.loop}/${hudState.total}`;
        const step = (hudState.step ? ` · ${hudState.step}` : '') + (hudState.info ? ` (${hudState.info})` : '');
        hud.textContent = `● ${hudState.plan.label} · ${loop}${step} · ${time} · ~\` để dừng`;
    }

    function hideHud() {
        clearInterval(hudTimer);
        hud?.remove();
        hud = null;
    }


    // ==============================
    // POSITION PICKER
    // ==============================

    function pick() {
        picker?.remove();

        picker = document.createElement('div');
        Object.assign(picker.style, {
            position: 'fixed', inset: 0, zIndex: 2147483647,
            cursor: 'crosshair', background: 'rgba(0,0,0,.05)'
        });

        const guide = document.createElement('div');
        Object.assign(guide.style, {
            position: 'fixed', top: '12px', left: '50%', transform: 'translateX(-50%)',
            padding: '8px 14px', background: 'rgba(14,18,14,.92)', border: '1px solid #c8a24a',
            color: '#e9e4cf', borderRadius: '6px', font: '600 12px system-ui, Arial',
            pointerEvents: 'none'
        });
        guide.textContent = 'Click để chọn vị trí — Esc để hủy';

        const cursor = document.createElement('div');
        Object.assign(cursor.style, {
            position: 'fixed', width: '18px', height: '18px',
            border: '2px solid #c8a24a', borderRadius: '50%',
            background: 'rgba(200,162,74,.25)', pointerEvents: 'none',
            transform: 'translate(-50%, -50%)'
        });

        const coords = document.createElement('div');
        Object.assign(coords.style, {
            position: 'fixed', top: '48px', left: '50%', transform: 'translateX(-50%)',
            padding: '4px 9px', background: '#fff', border: '1px solid #c8ced6',
            borderRadius: '4px', color: '#17202a', font: '12px ui-monospace, monospace',
            pointerEvents: 'none'
        });
        coords.textContent = 'X: --, Y: --';

        picker.append(guide, cursor, coords);

        picker.onmousemove = e => {
            cursor.style.left = `${e.clientX}px`;
            cursor.style.top = `${e.clientY}px`;
            coords.textContent = `X: ${e.clientX}, Y: ${e.clientY}`;
        };

        picker.onclick = e => {
            e.preventDefault();
            e.stopPropagation();
            const x = e.clientX, y = e.clientY;

            picker.remove();
            picker = null;
            showMarker(x, y);

            chrome.runtime.sendMessage({ picked: { x, y } });
        };

        document.documentElement.append(picker);
    }

    function showMarker(x, y) {
        marker?.remove();
        marker = document.createElement('div');
        Object.assign(marker.style, {
            position: 'fixed', left: `${x - 9}px`, top: `${y - 9}px`,
            width: '18px', height: '18px', border: '2px solid #c8a24a', borderRadius: '50%',
            background: 'rgba(200,162,74,.25)', zIndex: 2147483646, pointerEvents: 'none',
            transition: 'opacity .4s'
        });
        document.documentElement.append(marker);
        setTimeout(() => { if (marker) marker.style.opacity = '0'; }, 2500);
        setTimeout(() => { marker?.remove(); marker = null; }, 3000);
    }



    // ==============================
    // REGION PICKER (kéo để chọn vùng)
    // ==============================

    function pickRegion(path = ['watchRegion']) {
        picker?.remove();
        picker = document.createElement('div');
        Object.assign(picker.style, {
            position: 'fixed', inset: 0, zIndex: 2147483647,
            cursor: 'crosshair', background: 'rgba(0,0,0,.08)'
        });

        const guide = document.createElement('div');
        Object.assign(guide.style, {
            position: 'fixed', top: '12px', left: '50%', transform: 'translateX(-50%)',
            padding: '8px 14px', background: 'rgba(14,18,14,.92)', border: '1px solid #c8a24a',
            color: '#e9e4cf', borderRadius: '6px', font: '600 12px system-ui, Arial', pointerEvents: 'none'
        });
        guide.textContent = 'Kéo chuột quanh chỗ hiện chữ/nút Giật — Esc để hủy';

        const box = document.createElement('div');
        Object.assign(box.style, {
            position: 'fixed', border: '2px dashed #c8a24a', background: 'rgba(200,162,74,.15)',
            pointerEvents: 'none', display: 'none'
        });

        picker.append(guide, box);
        let start = null;

        const rectOf = e => {
            const x = Math.min(start.x, e.clientX), y = Math.min(start.y, e.clientY);
            return { x, y, w: Math.abs(e.clientX - start.x), h: Math.abs(e.clientY - start.y) };
        };

        picker.onmousedown = e => {
            e.preventDefault();
            start = { x: e.clientX, y: e.clientY };
            box.style.display = 'block';
        };
        picker.onmousemove = e => {
            if (!start) return;
            const r = rectOf(e);
            Object.assign(box.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
            guide.textContent = `${r.w} × ${r.h} px`;
        };
        picker.onmouseup = e => {
            if (!start) return;
            const r = rectOf(e);
            start = null;
            if (r.w < 4 || r.h < 4) {
                box.style.display = 'none';
                guide.textContent = 'Vùng quá nhỏ, kéo lại — Esc để hủy';
                return;
            }
            picker.remove();
            picker = null;
            showRegionMarker(r);
            chrome.runtime.sendMessage({ saveFishingAt: { path, value: r } });
            toast(`Đã lưu vùng ${r.w}×${r.h}`, 'running');
        };

        document.documentElement.append(picker);
    }

    function showRegionMarker(r) {
        marker?.remove();
        marker = document.createElement('div');
        Object.assign(marker.style, {
            position: 'fixed', left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px`,
            border: '2px solid #c8a24a', zIndex: 2147483646, pointerEvents: 'none', transition: 'opacity .4s'
        });
        document.documentElement.append(marker);
        setTimeout(() => { if (marker) marker.style.opacity = '0'; }, 2500);
        setTimeout(() => { marker?.remove(); marker = null; }, 3000);
    }

    // ==============================
    // TOAST
    // ==============================

    function toast(text, kind, ms = 1800) {
        let el = document.getElementById('ctl-auto-toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'ctl-auto-toast';
            document.documentElement.append(el);
        }
        const ok = kind === 'running';
        Object.assign(el.style, {
            position: 'fixed', top: '18px', right: '18px', zIndex: 2147483647,
            padding: '9px 14px', borderRadius: '6px', font: '600 13px system-ui, Arial, sans-serif',
            pointerEvents: 'none', boxShadow: '0 3px 14px #0005',
            background: 'rgba(14,18,14,.92)',
            color: ok ? '#9fd9a8' : '#f2a7a0',
            border: `1px solid ${ok ? '#4f9a5b' : '#b0473d'}`
        });
        el.textContent = `Cổ Tiên Lộ Auto: ${text}`;
        clearTimeout(el._timer);
        el._timer = setTimeout(() => el.remove(), ms);
    }


    // ==============================
    // ACTIVE PROFILE
    // ==============================

    function getActiveConfig() {
        return new Promise(resolve => {
            chrome.storage.local.get(['profiles', 'activeProfileId', 'config'], r => {
                const p = r.profiles?.find(p => p.id === r.activeProfileId) || r.profiles?.[0];
                resolve(p?.config || r.config || null);
            });
        });
    }

    // Phím ~` : chạy / dừng tính năng mở gần nhất (câu cá, luyện hóa, chuỗi thao tác).
    // Canh boss chạy ngầm riêng, chỉ bật / tắt bằng nút trong popup, phím ~` không đụng tới.
    async function toggle(config) {
        if (!stopped) return stop();
        const c = config || await getActiveConfig();
        if (!c) return;
        if (c.mode === 'boss') {
            toast('Phím ~` không bật canh boss: mở popup, vào câu cá / luyện hóa / chuỗi thao tác trước', 'stopped', 3500);
            return;
        }
        toast('Đang chạy', 'running');
        run(c);
    }


    // ==============================
    // KEYBOARD SHORTCUTS
    // ==============================

    const isTyping = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

    document.addEventListener('keydown', e => {
        if (!e.isTrusted) return; // bỏ qua phím do chính tool gửi

        // Esc chỉ hủy chọn tọa độ / vùng; dừng tính năng thì dùng phím ~` hoặc nút Dừng
        if (e.key === 'Escape' && picker) {
            e.preventDefault();
            picker.remove();
            picker = null;
            return;
        }

        if (e.altKey && e.code === 'KeyS' && !e.repeat) {
            e.preventDefault();
            e.stopPropagation();
            captureTemplate();
            return;
        }

        // Phím ~` : nhận theo phím vật lý hoặc theo ký tự (bố cục bàn phím / công cụ gõ khác nhau)
        if ((e.code === 'Backquote' || e.key === '`' || e.key === '~') && !e.repeat && !isTyping(e.target)) {
            e.preventDefault();
            toggle();
        }
    }, true);


    // ==============================
    // MESSAGES
    // ==============================

    chrome.runtime.onMessage.addListener((m, sender, reply) => {
        switch (m.command) {
            case 'boss-on': bossWatchStart(m.config); reply?.({ on: !!bossWatch }); break;
            case 'boss-off': bossWatchStop(); reply?.({ on: false }); break;
            case 'boss-status': reply?.({ on: !!bossWatch, label: bossWatch?.plan.watchLabel || '' }); break;
            case 'picked-saved': toast('Đã lưu tọa độ', 'running'); break;
            case 'start':
                if (!stopped) break;
                // Nút ▶ Bắt đầu trong popup = lượt câu mới: xóa bảng cá cũ (phím ~` thì ghi tiếp, không xóa)
                if (m.freshLog) { try { chrome.storage.local.set({ [FISH_LOG]: [] }); } catch { /* bỏ qua */ } }
                toast('Đang chạy', 'running');
                run(m.config);
                break;
            case 'stop': stop(); break;
            case 'toggle': toggle(m.config); break;
            case 'pick': pick(); break;
            case 'pick-region': pickRegion(Array.isArray(m.path) ? m.path : ['watchRegion']); break;
            case 'show-region': if (m.region?.w) showRegionMarker(m.region); break;
            case 'arm-capture': toast(m.target === 'hook' ? 'Bấm Alt+S lúc nút Giật đang sáng để chụp mẫu' : `Bấm Alt+S để chụp: ${m.label || 'ảnh mẫu'}`, 'running', 6000); break;
            case 'test-watch': testWatch(m.target); break;
        }
    });

    // Tab này đang canh boss trước khi tải lại trang: canh tiếp
    try {
        const saved = JSON.parse(sessionStorage.getItem(BOSS_KEY) || 'null');
        if (saved?.boss) bossWatchStart(saved, { quiet: true });
    } catch { /* bỏ qua */ }
})();
