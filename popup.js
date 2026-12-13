// ==============================
// POPUP - CTL AUTO
// ==============================

const { DEFAULT_CONFIG, normalize, escapeHtml: esc } = globalThis.CTL;

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

let profiles = [];
let activeProfileId;

const active = () => profiles.find(p => p.id === activeProfileId) || profiles[0];
const cfg = () => active().config;

const UNIT_OPTS = `
    <option value="ms">ms</option>
    <option value="s">giây</option>
    <option value="m">phút</option>`;
const UNIT_LABEL = { ms: 'ms', s: 'giây', m: 'phút' };
const TYPE_LABEL = { key: 'Phím', mouse: 'Chuột', wait: 'Chờ' };
const BTN_LABEL = { left: 'Trái', right: 'Phải', middle: 'Giữa' };

const NEW_ACTION = {
    key: () => ({ type: 'key', key: 'F', mode: 'press', hold: 1, holdUnit: 's', delay: 500, delayUnit: 'ms' }),
    mouse: () => ({ type: 'mouse', button: 'left', mode: 'click', x: 0, y: 0, hold: 1, holdUnit: 's', delay: 500, delayUnit: 'ms' }),
    wait: () => ({ type: 'wait', delay: 1, delayUnit: 's' })
};


// ==============================
// LƯU TRỮ (tự động)
// ==============================

let saveTimer;

function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
        active().updatedAt = Date.now();
        await chrome.storage.local.set({ profiles, activeProfileId });
        const s = $('#saved');
        s.textContent = 'Đã lưu ✓';
        s.classList.add('flash');
        setTimeout(() => { s.textContent = 'Tự động lưu'; s.classList.remove('flash'); }, 900);
    }, 250);
}

async function persistNow() {
    clearTimeout(saveTimer);
    await chrome.storage.local.set({ profiles, activeProfileId });
}


// ==============================
// RENDER: PROFILES + TABS
// ==============================

function renderProfiles() {
    $('#profile-select').innerHTML = profiles
        .map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`)
        .join('');
    $('#profile-select').value = activeProfileId;
    $('#delete-profile').disabled = profiles.length < 2;
}

// ==============================
// MENU ↔ TỪNG TÍNH NĂNG
// ==============================

const VIEWS = {
    fishing: { title: '🎣 Câu cá tự động', sub: 'Tự thả · giật · kéo cá' },
    refine: { title: '🔥 Luyện hóa cổ', sub: 'Tự bấm luyện hóa · giữ kim trong vùng sáng' },
    macro: { title: '⌨ Chuỗi thao tác', sub: 'Nhấn phím / click theo hẹn giờ' }
};

let view = 'home'; // 'home' | 'macro' | 'fishing' | 'refine'
let runStatus = 'ready';

function renderView() {
    const home = view === 'home';
    $('#view-home').hidden = !home;
    $('#view-feature').hidden = home;
    $('#back').hidden = home;
    $('#view-title').textContent = home ? 'Cổ Tiên Lộ Auto' : VIEWS[view].title;
    $('#view-sub').textContent = home ? '` : chạy/dừng · Esc: dừng' : VIEWS[view].sub;
    $('#profile-bar').hidden = view !== 'macro';
    $('#pane-macro').hidden = view !== 'macro';
    $('#pane-fishing').hidden = view !== 'fishing';
    $('#pane-refine').hidden = view !== 'refine';
    if (home) renderHome();
}

function renderHome() {
    const c = cfg();
    const f = c.fishing;
    const running = runStatus === 'running';
    const baits = f.fishLoop === 'infinite' ? 'Vô hạn' : `${f.baits} lượt`;
    $('#home-fishing-sub').textContent = running && c.mode === 'fishing'
        ? 'Đang chạy…' : `${baits} · nghỉ ${f.restWait || 0} giây`;
    const r = c.refine;
    $('#home-refine-sub').textContent = running && c.mode === 'refine'
        ? 'Đang chạy…' : r.refineLoop === 'count' ? `Luyện ${r.count} con` : 'Luyện hết các con chưa luyện hóa';
    $('#home-macro-sub').textContent = running && c.mode === 'macro'
        ? 'Đang chạy…' : `${active().name} · ${c.actions.length} thao tác`;
    $$('.feature').forEach(b => b.classList.toggle('running', running && c.mode === b.dataset.open));
    $('#home-stop').hidden = !running;
}

function openView(mode) {
    view = mode;
    showMessage('');
    if (mode !== 'home') {
        cfg().mode = mode; // phím ` trên trang chạy tính năng mở gần nhất
        if (mode === 'fishing') cfg().fishing.fishMode = 'auto';
        persist();
    }
    renderView();
    $('#view-feature main').scrollTop = 0;
}

$$('[data-open]').forEach(b => b.onclick = () => openView(b.dataset.open));
$('#back').onclick = () => openView('home');
$('#home-stop').onclick = () => stop();

function renderAll() {
    showMessage('');
    renderProfiles();
    renderView();
    renderActions();
    renderLoop();
    renderFishing();
    renderRefine();
    renderCommon();
}


// ==============================
// RENDER: ACTIONS
// ==============================

function summary(a) {
    const after = +a.delay ? ` → chờ ${a.delay} ${UNIT_LABEL[a.delayUnit] || 'ms'}` : '';
    if (a.type === 'wait') return `${a.delay || 0} ${UNIT_LABEL[a.delayUnit] || 'ms'}`;
    const hold = a.mode === 'hold' ? ` · giữ ${a.hold} ${UNIT_LABEL[a.holdUnit] || 's'}` : '';
    if (a.type === 'key') return `${a.key || '?'}${hold}${after}`;
    return `${BTN_LABEL[a.button] || 'Trái'} (${a.x}, ${a.y})${hold}${after}`;
}

function bodyHtml(a) {
    const typeSel = `
        <label class="narrow">Loại
            <select data-k="type">
                <option value="key">Phím</option>
                <option value="mouse">Chuột</option>
                <option value="wait">Chờ</option>
            </select>
        </label>`;

    const delay = a.type === 'wait'
        ? `<label>Thời gian chờ <input data-k="delay" type="number" min="0" step="any" value="${esc(a.delay)}"></label>
           <label class="narrow">Đơn vị <select data-k="delayUnit">${UNIT_OPTS}</select></label>`
        : `<label>Chờ sau đó <input data-k="delay" type="number" min="0" step="any" value="${esc(a.delay)}"></label>
           <label class="narrow">Đơn vị <select data-k="delayUnit">${UNIT_OPTS}</select></label>`;

    const hold = `
        <div class="row" data-hold>
            <label>Thời gian giữ <input data-k="hold" type="number" min="0" step="any" value="${esc(a.hold ?? 1)}"></label>
            <label class="narrow">Đơn vị <select data-k="holdUnit">${UNIT_OPTS}</select></label>
        </div>`;

    if (a.type === 'key') {
        return `
            <div class="row">${typeSel}
                <label>Phím <input data-k="key" maxlength="20" value="${esc(a.key)}" placeholder="F, Space, Enter…"></label>
                <label class="narrow">Kiểu
                    <select data-k="mode"><option value="press">Nhấn</option><option value="hold">Giữ</option></select>
                </label>
            </div>
            ${hold}
            <div class="row">${delay}</div>`;
    }

    if (a.type === 'mouse') {
        const unset = !a.x && !a.y;
        return `
            <div class="row">${typeSel}
                <label class="narrow">Nút
                    <select data-k="button"><option value="left">Trái</option><option value="right">Phải</option><option value="middle">Giữa</option></select>
                </label>
                <label class="narrow">Kiểu
                    <select data-k="mode"><option value="click">Click</option><option value="hold">Giữ</option></select>
                </label>
            </div>
            <div class="row">
                <label class="narrow">X <input data-k="x" type="number" value="${esc(a.x)}"></label>
                <label class="narrow">Y <input data-k="y" type="number" value="${esc(a.y)}"></label>
                <div class="pick-box"><button class="pick" data-pick-action>⌖ Chọn trên trang</button></div>
            </div>
            ${unset ? '<div class="estimate" style="color:var(--red)">Chưa chọn tọa độ</div>' : ''}
            ${hold}
            <div class="row">${delay}</div>`;
    }

    return `<div class="row">${typeSel}${delay}</div>`;
}

function renderActions() {
    const list = cfg().actions;
    const box = $('#actions');

    box.innerHTML = list.map((a, i) => `
        <div class="action ${a.collapsed ? 'collapsed' : ''}" data-i="${i}" data-type="${esc(a.type)}">
            <div class="a-head" data-act="toggle">
                <span class="a-idx">${i + 1}</span>
                <span class="badge">${TYPE_LABEL[a.type] || a.type}</span>
                <span class="a-summary">${esc(summary(a))}</span>
                <span class="a-tools">
                    <button data-act="up" title="Lên" ${i === 0 ? 'disabled' : ''}>↑</button>
                    <button data-act="down" title="Xuống" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
                    <button data-act="dup" title="Nhân bản">⧉</button>
                    <button data-act="del" title="Xóa">✕</button>
                </span>
            </div>
            <div class="a-body">${bodyHtml(a)}</div>
        </div>`).join('');

    // Đặt giá trị select (an toàn hơn chèn selected vào chuỗi)
    $$('#actions .action').forEach(el => {
        const a = list[+el.dataset.i];
        el.querySelectorAll('select[data-k]').forEach(s => {
            const def = { delayUnit: 'ms', holdUnit: 's', mode: a.type === 'mouse' ? 'click' : 'press', button: 'left' };
            s.value = a[s.dataset.k] ?? def[s.dataset.k];
        });
        const hold = el.querySelector('[data-hold]');
        if (hold) hold.hidden = a.mode !== 'hold';
    });

    $('#action-count').textContent = `${list.length} thao tác`;
    $('#empty').hidden = list.length > 0;
    $('#toggle-all').hidden = list.length === 0;
    $('#toggle-all').textContent = list.every(a => a.collapsed) ? 'Mở tất cả' : 'Thu gọn tất cả';
}

function refreshCard(i) {
    const el = $(`#actions .action[data-i="${i}"]`);
    if (!el) return;
    const a = cfg().actions[i];
    el.querySelector('.a-summary').textContent = summary(a);
}

// Sửa trường trong thẻ thao tác
$('#actions').addEventListener('input', e => {
    const k = e.target.dataset.k;
    if (!k || k === 'type') return;
    const i = +e.target.closest('.action').dataset.i;
    const a = cfg().actions[i];
    a[k] = e.target.type === 'number' ? (+e.target.value || 0) : e.target.value;
    if (k === 'mode') {
        const hold = e.target.closest('.action').querySelector('[data-hold]');
        if (hold) hold.hidden = a.mode !== 'hold';
    }
    refreshCard(i);
    persist();
});

$('#actions').addEventListener('change', e => {
    if (e.target.dataset.k !== 'type') return;
    const i = +e.target.closest('.action').dataset.i;
    const old = cfg().actions[i];
    cfg().actions[i] = { ...NEW_ACTION[e.target.value](), delay: old.delay, delayUnit: old.delayUnit };
    renderActions();
    persist();
});

$('#actions').addEventListener('click', e => {
    const el = e.target.closest('.action');
    if (!el) return;
    const i = +el.dataset.i;
    const list = cfg().actions;

    if (e.target.closest('[data-pick-action]')) {
        return startPick({ kind: 'action', index: i });
    }

    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;

    switch (btn.dataset.act) {
        case 'toggle':
            list[i].collapsed = !list[i].collapsed;
            break;
        case 'up':
            [list[i - 1], list[i]] = [list[i], list[i - 1]];
            break;
        case 'down':
            [list[i + 1], list[i]] = [list[i], list[i + 1]];
            break;
        case 'dup':
            list.splice(i + 1, 0, { ...structuredClone(list[i]), collapsed: false });
            break;
        case 'del':
            list.splice(i, 1);
            break;
    }
    e.stopPropagation();
    renderActions();
    persist();
});

$$('[data-add]').forEach(b => b.onclick = () => {
    cfg().actions.forEach(a => a.collapsed = true);
    cfg().actions.push(NEW_ACTION[b.dataset.add]());
    renderActions();
    persist();
    $('main').scrollTo({ top: $('#actions').scrollHeight, behavior: 'smooth' });
});

$('#toggle-all').onclick = () => {
    const list = cfg().actions;
    const collapse = !list.every(a => a.collapsed);
    list.forEach(a => a.collapsed = collapse);
    renderActions();
    persist();
};


// ==============================
// LOOP
// ==============================

function renderLoop() {
    const c = cfg();
    $$('#loop-mode button').forEach(b => b.classList.toggle('on', b.dataset.v === c.loopMode));
    $('#count-wrap').hidden = c.loopMode !== 'count';
    $('#loop-count').value = c.loopCount;
}

$('#loop-mode').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    cfg().loopMode = b.dataset.v;
    renderLoop();
    persist();
};

$('#loop-count').oninput = e => {
    cfg().loopCount = Math.max(1, +e.target.value || 1);
    persist();
};


// ==============================
// FISHING
// ==============================

// Câu cá chạy tự động hoàn toàn: chỉ còn số lần thả và thời gian nghỉ
function renderFishing() {
    const f = cfg().fishing;
    $$('[data-f]').forEach(el => { el.value = f[el.dataset.f] ?? ''; });
    const infinite = f.fishLoop === 'infinite';
    $$('#fish-loop button').forEach(b => b.classList.toggle('on', b.dataset.v === f.fishLoop));
    $('#fish-count-wrap').hidden = infinite;
    $('#fish-loop-hint').textContent = infinite
        ? 'Câu liên tục tới khi bấm Dừng / Esc.'
        : `Dừng sau ${f.baits} lượt.`;
}

$('#fish-loop').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    cfg().fishing.fishLoop = b.dataset.v;
    renderFishing();
    persist();
};

$('#pane-fishing').addEventListener('input', e => {
    const k = e.target.dataset.f;
    if (!k) return;
    const min = k === 'baits' ? 1 : 0;
    cfg().fishing[k] = Math.max(min, +e.target.value || 0);
    if (k === 'baits') $('#fish-loop-hint').textContent = `Dừng sau ${cfg().fishing.baits} lượt.`;
    persist();
});


// Luyện hóa cổ: số con, số lần hỏng cho phép, thời gian điều tức
function renderRefine() {
    const r = cfg().refine;
    $$('[data-r]').forEach(el => { el.value = r[el.dataset.r] ?? ''; });
    $$('#refine-loop button').forEach(b => b.classList.toggle('on', b.dataset.v === r.refineLoop));
    $('#refine-count-wrap').hidden = r.refineLoop !== 'count';
    $('#refine-loop-hint').textContent = r.refineLoop === 'count'
        ? `Dừng sau khi luyện hóa xong ${r.count} con (hoặc hết con chưa luyện).`
        : 'Luyện lần lượt tới khi hết con chưa luyện hóa trong bảng Cổ.';
}

$('#refine-loop').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    cfg().refine.refineLoop = b.dataset.v;
    renderRefine();
    persist();
};

$('#pane-refine').addEventListener('input', e => {
    const k = e.target.dataset.r;
    if (!k) return;
    const min = k === 'cnWait' ? 5 : 1;
    cfg().refine[k] = Math.max(min, +e.target.value || 0);
    if (k === 'count') renderRefine();
    persist();
});


// ==============================
// COMMON OPTIONS
// ==============================

function renderCommon() {
    $$('[data-c]').forEach(el => { el.value = cfg()[el.dataset.c] ?? 0; });
}

$$('[data-c]').forEach(el => el.oninput = () => {
    cfg()[el.dataset.c] = Math.max(0, +el.value || 0);
    persist();
});


// ==============================
// PROFILES
// ==============================

function askName(title, value) {
    return new Promise(resolve => {
        const d = $('#name-dialog');
        $('#name-title').textContent = title;
        $('#name-input').value = value;
        d.returnValue = '';
        d.onclose = () => {
            const name = $('#name-input').value.trim();
            resolve(d.returnValue === 'ok' && name ? name : null);
        };
        $('#name-input').onkeydown = e => {
            if (e.key === 'Enter') { e.preventDefault(); d.close('ok'); }
        };
        d.showModal();
        $('#name-input').select();
    });
}

function addProfile(name, config) {
    const p = { id: crypto.randomUUID(), name, config: normalize(config) };
    profiles.push(p);
    activeProfileId = p.id;
    renderAll();
    persist();
}

$('#profile-select').onchange = e => {
    activeProfileId = e.target.value;
    renderAll();
    persist();
};

$('#rename-profile').onclick = async () => {
    const name = await askName('Đổi tên cấu hình', active().name);
    if (!name) return;
    active().name = name;
    renderProfiles();
    persist();
};

$('#new-profile').onclick = async () => {
    const name = await askName('Cấu hình mới', `Cấu hình ${profiles.length + 1}`);
    if (name) addProfile(name, { ...structuredClone(DEFAULT_CONFIG), actions: [] });
};

$('#dup-profile').onclick = async () => {
    const name = await askName('Nhân bản cấu hình', `${active().name} (bản sao)`);
    if (name) addProfile(name, structuredClone(cfg()));
};

$('#delete-profile').onclick = () => {
    if (profiles.length < 2) return;
    if (!confirm(`Xóa cấu hình "${active().name}"? Không hoàn tác được.`)) return;
    profiles = profiles.filter(p => p.id !== activeProfileId);
    activeProfileId = profiles[0].id;
    renderAll();
    persist();
};


// ==============================
// STATUS + MESSAGE
// ==============================

const STATUS_TEXT = { running: 'Đang chạy', stopped: 'Đã dừng', ready: 'Sẵn sàng' };

function showStatus(s) {
    runStatus = STATUS_TEXT[s] ? s : 'ready';
    const el = $('#status');
    el.textContent = STATUS_TEXT[runStatus];
    el.className = `status ${runStatus}`;
    if (view === 'home' && profiles.length) renderHome();
}

function showMessage(text) {
    const m = $('#message');
    m.textContent = text;
    m.hidden = !text;
}

chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.runStatus) showStatus(changes.runStatus.newValue);
});


// ==============================
// GỬI LỆNH TỚI TRANG
// ==============================

async function activeTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
}

async function sendToTab(message) {
    const tab = await activeTab();
    if (!tab?.id) throw new Error('no-tab');
    try {
        await chrome.tabs.sendMessage(tab.id, message);
    } catch {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['shared.js', 'content.js'] });
        await chrome.tabs.sendMessage(tab.id, message);
    }
}

function validate() {
    const c = cfg();
    if (c.mode === 'fishing' || c.mode === 'refine') return ''; // chạy tự động: không cần cấu hình gì
    if (!c.actions.length) return 'Chưa có thao tác nào.';
    const bad = c.actions.findIndex(a => a.type === 'mouse' && !a.x && !a.y);
    if (bad >= 0) return `Thao tác ${bad + 1} chưa chọn tọa độ.`;
    return '';
}

async function start() {
    if (view !== 'home') cfg().mode = view; // chạy đúng tính năng đang mở (kể cả sau khi đổi cấu hình)
    const err = validate();
    showMessage(err);
    if (err) return;
    await persistNow();
    try {
        await sendToTab({ command: 'start', config: cfg() });
        window.close();
    } catch {
        showMessage('Không chạy được trên trang này (trang chrome:// hoặc cửa hàng tiện ích).');
    }
}

async function stop() {
    try { await sendToTab({ command: 'stop' }); } catch {}
    showStatus('stopped');
}

async function startPick(target) {
    await persistNow();
    await chrome.storage.local.set({ pickTarget: target, pickingProfileId: activeProfileId });
    try {
        await sendToTab({ command: 'pick' });
        window.close();
    } catch {
        showMessage('Không chọn được vị trí trên trang này.');
    }
}

$('#start').onclick = start;
$('#stop').onclick = stop;

// Phím ` trong popup: chạy/dừng (bỏ qua khi đang gõ)
document.addEventListener('keydown', e => {
    if (e.code !== 'Backquote' || e.repeat) return;
    if (e.target.closest('input, select, textarea, dialog')) return;
    e.preventDefault();
    chrome.storage.local.get('runStatus', r => r.runStatus === 'running' ? stop() : start());
});


// ==============================
// KHỞI TẠO
// ==============================

chrome.storage.local.get(['config', 'profiles', 'activeProfileId', 'runStatus'], r => {
    if (r.profiles?.length) {
        profiles = r.profiles.map(p => ({ ...p, config: normalize(p.config) }));
        activeProfileId = profiles.some(p => p.id === r.activeProfileId) ? r.activeProfileId : profiles[0].id;
    } else {
        profiles = [{ id: crypto.randomUUID(), name: 'Cấu hình 1', config: normalize(r.config || structuredClone(DEFAULT_CONFIG)) }];
        activeProfileId = profiles[0].id;
    }

    // Chuyển đổi thao tác chuột cũ (không có mode) sang 'click'
    profiles.forEach(p => p.config.actions.forEach(a => {
        if (a.type === 'mouse' && !a.mode) a.mode = 'click';
    }));

    renderAll();
    showStatus(r.runStatus);
    chrome.storage.local.set({ profiles, activeProfileId });
});
