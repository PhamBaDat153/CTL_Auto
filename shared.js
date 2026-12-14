// ==============================
// SHARED - dùng chung cho popup và content script
// ==============================

(() => {
    if (globalThis.CTL) return;

    const DEFAULT_FISHING = {
        // 'auto' = tự đọc trạng thái câu cá của game, không cần cấu hình | 'manual' = các bước tùy chỉnh bên dưới
        fishMode: 'auto',
        fishLoop: 'count',      // 'count' = chạy `baits` lượt | 'infinite' = tới khi dừng hoặc hết mồi
        castKey: 'F',
        castWait: 2,            // giây chờ sau khi thả câu

        // Cách nhận biết lúc giật: 'timed' | 'text' | 'image'
        hookMode: 'text',
        watchRegion: null,      // {x, y, w, h} theo pixel trang
        watchText: 'Giật',      // chữ cần xuất hiện trong vùng
        template: null,         // {w, h, data (base64 RGB), thumb (dataURL)}
        threshold: 90,          // % giống nhau tối thiểu (ảnh mẫu)
        watchPoll: 100,         // ms giữa mỗi lần kiểm tra (chờ cá cắn)
        reelPoll: 30,           // ms giữa mỗi lần kiểm tra lúc kéo cá
        watchTimeout: 40,       // giây chờ cá cắn tối đa

        hookInput: 'key',       // 'mouse' | 'key'
        hookKey: 'F',
        hookX: 0,
        hookY: 0,
        hookInterval: 150,      // (hẹn giờ) ms giữa mỗi lần nhấn Giật
        hookDuration: 12,       // (hẹn giờ) giây nhấn Giật liên tục

        reelInput: 'key',
        reelKey: 'R',
        reelX: 0,
        reelY: 0,
        reelStyle: 'hold',      // 'tap' | 'hold' | 'watch' (giữ, nhả khi vùng khớp)
        reelMethod: 'text',     // (cũ) 'text' | 'image'
        reelRegion: null,
        reelText: 'Nhả dây',
        reelTemplate: null,
        reelThreshold: 80,
        reelConds: null,        // [{method, region, text, template, threshold}] — điều kiện nhả dây
        reelLogic: 'any',       // 'any' (bất kỳ khớp) | 'all' (tất cả khớp)
        recastConds: [],        // điều kiện thả lại lúc chờ cá cắn (trống = tắt)
        recastLogic: 'any',
        recastGrace: 5,         // giây sau khi thả câu chưa kiểm tra điều kiện thả lại
        reelInterval: 120,      // ms giữa mỗi lần nhấp khi kéo
        reelDuration: 8,        // giây kéo cá
        reelDelay: 300,         // ms chờ sau khi giật rồi mới bắt đầu kéo
        restWait: 2,            // giây nghỉ trước lần thả tiếp theo
        // Câu cá tự động: giây chờ sau khi cá cắn câu (khung kéo lực căng hiện) rồi mới bắt đầu cuốn.
        // Tên riêng: reelDelay ở trên là ms của chế độ thủ công cũ (mặc định 300), dùng chung tên thì thành 300 giây.
        reelWait: 1,
        baits: 30               // số lần thả câu, 0 = vô hạn
    };

    const DEFAULT_REFINE = {
        refineLoop: 'all',      // 'all' = luyện hết cổ chưa luyện hóa | 'count' = luyện `count` con
        count: 5,
        maxTries: 5,            // luyện hỏng liên tiếp quá số lần này thì tạm bỏ qua con đó
        cnWait: 60              // hết chân nguyên: ngồi điều tức bao nhiêu giây rồi luyện tiếp
    };

    // Bách thú vương đầu đàn (beast_dau_dan_*) và map nó hiện. Máy chủ báo trước 30 giây:
    // «Đầu đàn {chuyển} sắp hiện ở {map} sau 30 giây» (không có tên) rồi «{tên} đã ra ở {map}, gần …».
    // Map lấy theo thông báo thật trong game; game đổi thì sửa ở đây.
    const BACH_VUONG = [
        { id: 'dd_huyen_thach', boss: 'Huyền Thạch Viên Vương', map: 'Mỏ Cũ', chuyen: 'Nhất chuyển' },
        { id: 'dd_vu_anh', boss: 'Vụ Ảnh Ưng Vương', map: 'Vụ Lĩnh Hạ', chuyen: 'Nhất chuyển' },
        { id: 'dd_thanh_khe', boss: 'Thanh Khê Lộc Vương', map: 'Khê Cốc', chuyen: 'Nhất chuyển' },
        { id: 'dd_mac_thuy', boss: 'Mặc Thủy Thiềm Vương', map: 'Hắc Thủy Hồ', chuyen: 'Nhị chuyển' },
        { id: 'dd_lang_nha', boss: 'Lang Nha Vương', map: 'Lang Cốc', chuyen: 'Nhị chuyển' },
        { id: 'dd_han_suong', boss: 'Hàn Sương Ngao Vương', map: 'Bắc Lĩnh', chuyen: 'Nhị chuyển' },
        { id: 'dd_xich_viem', boss: 'Xích Viêm Viên Vương', map: 'Xích Nham Cốc', chuyen: 'Tam chuyển' },
        { id: 'dd_kim_tho', boss: 'Kim Thổ Trư Vương', map: 'Hoàng Thổ Lĩnh', chuyen: 'Tam chuyển' },
        { id: 'dd_thuy_truc', boss: 'Thủy Trúc Lang Vương', map: 'Sương Trúc Lâm', chuyen: 'Tam chuyển' },
        { id: 'dd_phong_loi', boss: 'Phong Lôi Lang Vương', map: 'Đèo Bắc Phong', chuyen: 'Tam chuyển' },
        { id: 'dd_bach_ngoc', boss: 'Bạch Ngọc Sư Vương', map: 'Vương Đình', chuyen: 'Tứ chuyển' },
        { id: 'dd_chung_viem', boss: 'Chưng Viêm Kỳ Lân', map: 'Cốc Noãn Chiểu', chuyen: 'Tứ chuyển' },
        { id: 'dd_nguyet_anh', boss: 'Nguyệt Ảnh Hồ Vương', map: 'Hồ Nguyệt Nha', chuyen: 'Tứ chuyển' },
        { id: 'dd_bang_tinh', boss: 'Băng Tinh Lộc Vương', map: 'Thảo nguyên tuyết', chuyen: 'Tứ chuyển' }
    ];

    // Mục «Bất kỳ đầu đàn {chuyển}»: id any_1 … any_4
    const CHUYEN = ['Nhất chuyển', 'Nhị chuyển', 'Tam chuyển', 'Tứ chuyển'];
    const anyChuyen = id => /^any_([1-4])$/.exec(id || '') ? CHUYEN[+id.slice(4) - 1] : '';

    const DEFAULT_BOSS = {
        picks: [],              // chọn nhiều: id trong BACH_VUONG và/hoặc any_1…any_4 (bất kỳ đầu đàn chuyển đó)
        bosses: '',             // (tự nhập) tên boss khác cần chờ, cách nhau bằng dấu phẩy
        map: ''                 // (tự nhập) map / trạm muốn đi cho các boss tự nhập (trống = đọc từ thông báo)
    };

    const DEFAULT_CONFIG = {
        mode: 'macro',          // 'macro' | 'fishing' | 'refine' | 'boss'
        actions: [
            { type: 'key', key: 'F', mode: 'press', hold: 1, holdUnit: 's', delay: 500, delayUnit: 'ms' }
        ],
        loopMode: 'once',
        loopCount: 10,
        fishing: { ...DEFAULT_FISHING },
        refine: { ...DEFAULT_REFINE },
        boss: { ...DEFAULT_BOSS }
    };

    const UNIT_MS = { ms: 1, s: 1000, m: 60000 };
    const toMs = (v, u) => (+v || 0) * (UNIT_MS[u] || 1);

    // Bổ sung các trường thiếu cho cấu hình cũ
    function normalize(c = {}) {
        const fishing = { ...DEFAULT_FISHING, ...(c.fishing || {}) };
        // Cấu hình cũ: số lần thả 0 nghĩa là vô hạn
        if (!c.fishing?.fishLoop && c.fishing && !(+c.fishing.baits > 0)) {
            fishing.fishLoop = 'infinite';
            fishing.baits = DEFAULT_FISHING.baits;
        }
        if (fishing.fishLoop !== 'infinite') fishing.fishLoop = 'count';
        // Cấu hình cũ chỉ có một điều kiện nhả dây → chuyển thành danh sách
        if (!Array.isArray(fishing.reelConds)) {
            fishing.reelConds = [{
                method: fishing.reelMethod || 'text',
                region: fishing.reelRegion || null,
                text: fishing.reelText || 'Nhả dây',
                template: fishing.reelTemplate || null,
                threshold: fishing.reelThreshold ?? 80
            }];
        }
        if (!Array.isArray(fishing.recastConds)) fishing.recastConds = [];
        // Đã bỏ điều kiện thanh căng
        fishing.reelConds = fishing.reelConds.filter(cd => cd && cd.method !== 'bar');
        fishing.recastConds = fishing.recastConds.filter(cd => cd && cd.method !== 'bar');
        if (!fishing.reelConds.length) {
            fishing.reelConds = [{ method: 'text', region: null, text: 'Nhả dây', template: null, threshold: 90 }];
        }
        // Đã bỏ OCR: chuyển các chỗ dùng OCR sang đọc chữ HTML
        if (fishing.hookMode === 'ocr') fishing.hookMode = 'text';
        for (const list of [fishing.reelConds, fishing.recastConds]) {
            list.forEach(cd => { if (cd && cd.method === 'ocr') cd.method = 'text'; });
        }
        const refine = { ...DEFAULT_REFINE, ...(c.refine || {}) };
        if (refine.refineLoop !== 'count') refine.refineLoop = 'all';
        const boss = { ...DEFAULT_BOSS, ...(c.boss || {}) };
        // Cấu hình cũ chỉ chọn một mục (pick) → danh sách
        if (!Array.isArray(c.boss?.picks)) boss.picks = c.boss?.pick && c.boss.pick !== 'custom' ? [c.boss.pick] : [];
        delete boss.pick;
        boss.picks = [...new Set(boss.picks)].filter(id => anyChuyen(id) || BACH_VUONG.some(b => b.id === id));
        return {
            ...DEFAULT_CONFIG,
            ...c,
            actions: Array.isArray(c.actions) ? c.actions : [],
            fishing,
            refine,
            boss
        };
    }

    // Chuyển cấu hình thành kế hoạch chạy cho engine
    function buildPlan(raw) {
        const c = normalize(raw);
        const base = { jitter: 0, stopAfterMs: 0 };

        if (c.mode === 'boss') {
            // Thông báo boss chạy ngầm, song song với tính năng khác (xem content.js: bossWatchStart).
            // Mỗi luật là một cách nhận thông báo; chọn nhiều mục thì gộp nhiều luật.
            const b = c.boss;
            const rules = [], labels = [];
            const anyCh = b.picks.map(anyChuyen).filter(Boolean);
            for (const ch of anyCh) {
                const targets = BACH_VUONG.filter(x => x.chuyen === ch);
                rules.push({ chuyen: ch, targets, bosses: targets.map(x => x.boss), map: '' });
                labels.push(`mọi ${ch}`);
            }
            // Từng con (bỏ con đã nằm trong «bất kỳ» cùng chuyển)
            const ones = BACH_VUONG.filter(x => b.picks.includes(x.id) && !anyCh.includes(x.chuyen));
            if (ones.length) {
                rules.push({ chuyen: '', targets: ones, bosses: ones.map(x => x.boss), map: '' });
                labels.push(...ones.map(x => x.boss));
            }
            const bosses = String(b.bosses || '').split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
            if (bosses.length) {
                rules.push({ chuyen: '', targets: [], bosses, map: String(b.map || '').trim() });
                labels.push(...bosses);
            }
            return {
                ...base, label: 'Thông báo boss', boss: true, actions: [], rules,
                watchLabel: labels.length > 3 ? `${labels.slice(0, 3).join(', ')} +${labels.length - 3}` : labels.join(', ')
            };
        }

        if (c.mode === 'refine') {
            // Bấm là chạy vô hạn, không cần cấu hình: luyện hết con chưa luyện rồi chờ cổ mới, tới khi dừng
            return {
                ...base,
                label: 'Luyện hóa cổ',
                refine: true,
                actions: [],
                count: 0, // 0 = vô hạn
                maxTries: DEFAULT_REFINE.maxTries,
                cnWaitMs: toMs(DEFAULT_REFINE.cnWait, 's')
            };
        }

        if (c.mode !== 'fishing') {
            return {
                ...base,
                label: 'Chuỗi thao tác',
                actions: c.actions,
                loopMode: c.loopMode,
                loopCount: Math.max(1, +c.loopCount || 1)
            };
        }

        const f = c.fishing;
        if (f.fishMode !== 'manual') {
            return {
                ...base,
                label: 'Câu cá tự động',
                auto: true,
                actions: [],
                baits: f.fishLoop === 'infinite' ? 0 : Math.max(1, +f.baits || 1), // 0 = vô hạn
                restMs: toMs(f.restWait, 's'),
                reelDelayMs: Math.min(5000, Math.max(0, toMs(f.reelWait ?? 1, 's')))
            };
        }

        const input = (kind, key, x, y) =>
            kind === 'key' ? { input: 'key', key } : { input: 'mouse', button: 'left', x: +x || 0, y: +y || 0 };

        const reel = f.reelStyle === 'watch'
            ? {
                type: 'holdWatch',
                conds: f.reelConds,
                logic: f.reelLogic === 'all' ? 'all' : 'any',
                poll: f.reelPoll,
                timeout: f.reelDuration,
                press: input(f.reelInput, f.reelKey, f.reelX, f.reelY),
                delay: 0
            }
            : f.reelStyle === 'hold'
            ? (f.reelInput === 'key'
                ? { type: 'key', key: f.reelKey, mode: 'hold', hold: f.reelDuration, holdUnit: 's', delay: 0 }
                : { type: 'mouse', button: 'left', x: f.reelX, y: f.reelY, mode: 'hold', hold: f.reelDuration, holdUnit: 's', delay: 0 })
            : {
                type: 'spam',
                ...input(f.reelInput, f.reelKey, f.reelX, f.reelY),
                interval: f.reelInterval, intervalUnit: 'ms',
                duration: f.reelDuration, durationUnit: 's',
                delay: 0
            };

        const press = input(f.hookInput, f.hookKey, f.hookX, f.hookY);
        const hook = ['text', 'image'].includes(f.hookMode)
            ? {
                type: 'watch',
                method: f.hookMode,
                region: f.watchRegion,
                text: f.watchText,
                template: f.template,
                threshold: f.threshold,
                poll: f.watchPoll,
                timeout: f.watchTimeout,
                abortConds: f.recastConds,
                abortLogic: f.recastLogic === 'all' ? 'all' : 'any',
                abortGrace: Math.max(0, +f.recastGrace || 0),
                press,
                delay: +f.reelDelay || 0, delayUnit: 'ms',
                note: 'Chờ cá cắn'
            }
            : {
                type: 'spam', ...press,
                interval: f.hookInterval, intervalUnit: 'ms',
                duration: f.hookDuration, durationUnit: 's',
                delay: +f.reelDelay || 0, delayUnit: 'ms', note: 'Giật'
            };

        return {
            ...base,
            label: 'Câu cá',
            actions: [
                { type: 'key', key: f.castKey || 'F', mode: 'press', delay: f.castWait, delayUnit: 's', note: 'Thả câu', isCast: true },
                hook,
                { ...reel, note: 'Kéo cá' },
                { type: 'wait', delay: f.restWait, delayUnit: 's', note: 'Nghỉ', always: true }
            ],
            loopMode: +f.baits > 0 ? 'count' : 'infinite',
            loopCount: Math.max(1, +f.baits || 1)
        };
    }

    const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, ch => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));

    // Bỏ dấu, chữ thường, gộp khoảng trắng: "GIẬT!" ~ "giat!"
    const foldText = s => String(s ?? '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .toLowerCase().replace(/\s+/g, ' ').trim();

    globalThis.CTL = { DEFAULT_CONFIG, DEFAULT_FISHING, DEFAULT_REFINE, DEFAULT_BOSS, BACH_VUONG, CHUYEN, anyChuyen, normalize, buildPlan, toMs, escapeHtml, foldText };
})();
