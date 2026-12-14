// ==============================
// POPUP - CTL AUTO
// ==============================

const { DEFAULT_CONFIG, BACH_VUONG, CHUYEN, normalize, buildPlan, escapeHtml: esc } = globalThis.CTL;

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
    boss: { title: '🔔 Thông báo boss', sub: 'Boss sắp ra thì kêu chuông · chạy ngầm' },
    refine: { title: '🔥 Luyện hóa cổ', sub: 'Tự luyện · giữ kim trong vùng sáng' },
    macro: { title: '⌨ Chuỗi thao tác', sub: 'Nhấn phím / click theo hẹn giờ' }
};

let view = 'home'; // 'home' | 'macro' | 'fishing' | 'refine' | 'boss'
let runStatus = 'ready';

function renderView() {
    const home = view === 'home';
    $('#view-home').hidden = !home;
    $('#view-feature').hidden = home;
    $('#back').hidden = home;
    $('#view-title').textContent = home ? 'Cổ Tiên Lộ Auto' : VIEWS[view].title;
    $('#view-sub').textContent = home ? '' : VIEWS[view].sub;
    $('#pane-macro').hidden = view !== 'macro';
    $('#pane-fishing').hidden = view !== 'fishing';
    $('#pane-refine').hidden = view !== 'refine';
    $('#pane-boss').hidden = view !== 'boss';
    // Thông báo boss: nút chạy/dừng là bật/tắt canh ngầm
    $('#start').textContent = view === 'boss' ? '▶ Bật canh ngầm' : '▶ Bắt đầu';
    $('#stop').textContent = view === 'boss' ? '■ Tắt canh' : '■ Dừng';
    $('#key-hint').innerHTML = view === 'boss'
        ? 'Canh boss chỉ bật / tắt bằng nút, phím <kbd>~`</kbd> không dùng cho canh boss'
        : 'Trên trang game: <kbd>~`</kbd> chạy / dừng tính năng này';
    if (view === 'boss') renderBoss();
    if (home) renderHome();
}

function renderHome() {
    const c = cfg();
    const f = c.fishing;
    const running = runStatus === 'running';
    const baits = f.fishLoop === 'infinite' ? 'Vô hạn' : `${f.baits} lượt`;
    $('#home-fishing-sub').textContent = running && c.mode === 'fishing'
        ? 'Đang chạy…' : `Tự thả, giật, kéo cá · ${baits}`;
    $('#home-refine-sub').textContent = running && c.mode === 'refine'
        ? 'Đang chạy…' : 'Bấm là chạy · luyện liên tục tới khi dừng';
    $('#home-boss-sub').textContent = bossOn.on ? `Đang canh ngầm: ${bossOn.label}` : bossLabel(c.boss);
    $('#home-macro-sub').textContent = running && c.mode === 'macro'
        ? 'Đang chạy…' : `${active().name} · ${c.actions.length} thao tác`;
    $$('.feature').forEach(b => b.classList.toggle('running',
        b.dataset.open === 'boss' ? bossOn.on : running && c.mode === b.dataset.open));
    $('#home-stop').hidden = !running;
}

function openView(mode) {
    view = mode;
    showMessage('');
    if (mode !== 'home' && mode !== 'boss') { // canh boss chạy ngầm riêng, không phải tính năng của phím `
        cfg().mode = mode; // phím ` trên trang chạy tính năng mở gần nhất
        if (mode === 'fishing') cfg().fishing.fishMode = 'auto';
        persist();
    }
    renderView();
    $('#feature-main').scrollTop = 0;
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
    renderBoss();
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
    $('#feature-main').scrollTo({ top: $('#feature-main').scrollHeight, behavior: 'smooth' });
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
        ? 'Câu liên tục tới khi bấm Dừng / phím ~`.'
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
    if (k === 'reelWait') cfg().fishing[k] = Math.min(5, cfg().fishing[k]); // tối đa 5 giây
    if (k === 'baits') $('#fish-loop-hint').textContent = `Dừng sau ${cfg().fishing.baits} lượt.`;
    persist();
});


// Bảng cá câu được (content.js ghi vào chrome.storage.local.fishLog)
const FISH_CO = {
    huyen_thoai: 'Huyền thoại', hiem: 'Hiếm', vua: 'Cá lớn', nho: 'Thường',
    bat_ngo: 'Bất ngờ', rac: 'Đồ vớt', vuong: 'Cá Vương'
};
const FISH_ORDER = ['vuong', 'huyen_thoai', 'hiem', 'vua', 'bat_ngo', 'nho', 'rac'];

function renderFishLog(list = []) {
    const today = new Date().toDateString();
    $('#fish-total').textContent = list.length ? `${list.length} con` : '';
    $('#fish-clear').hidden = !list.length;
    $('#fish-empty').hidden = list.length > 0;
    const by = {};
    list.forEach(e => { by[e.co] = (by[e.co] || 0) + 1; });
    $('#fish-sum').innerHTML = FISH_ORDER.filter(k => by[k])
        .map(k => `<span class="co-${k}">${FISH_CO[k]}<b>${by[k]}</b></span>`).join('');
    $('#fish-rows').innerHTML = list.slice(0, 100).map(e => {
        const d = new Date(e.at);
        const time = new Date(e.at).toDateString() === today
            ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
            : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
        const co = FISH_CO[e.co] ? e.co : 'nho';
        return `<tr><td>${esc(time)}</td><td class="co-${co}">${esc(e.ten)}${e.kyLuc ? ' ★' : ''}</td>` +
            `<td class="co-${co}">${FISH_CO[co]}</td><td>${e.dai ? `${esc(e.dai)} cm` : ''}</td></tr>`;
    }).join('');
}

$('#fish-clear').onclick = async () => {
    if (!confirm('Xóa toàn bộ bảng cá câu được? Không hoàn tác được.')) return;
    await chrome.storage.local.set({ fishLog: [] });
    renderFishLog([]);
};

chrome.storage.local.get('fishLog', r => renderFishLog(Array.isArray(r.fishLog) ? r.fishLog : []));


// Luyện hóa cổ: bấm là chạy vô hạn, không có cài đặt


// Thông báo boss: tick nhiều mục; «★ Bất kỳ» = mọi đầu đàn của chuyển đó; thêm boss khác bằng ô tự nhập
$('#boss-list').innerHTML = CHUYEN.map((ch, i) => `
    <div class="boss-group">
        <div class="boss-group-head">
            <b>Đầu đàn ${esc(ch)}</b>
            <label class="chip any" data-id="any_${i + 1}"><input type="checkbox">★ Bất kỳ</label>
        </div>
        <div class="chips">${BACH_VUONG.filter(x => x.chuyen === ch).map(x => `
            <label class="chip" data-id="${esc(x.id)}" data-any="any_${i + 1}" title="${esc(x.boss)} · ${esc(x.map)}">
                <input type="checkbox">${esc(x.boss)} <small>${esc(x.map)}</small>
            </label>`).join('')}
        </div>
    </div>`).join('');

let bossOn = { on: false, label: '' }; // trạng thái canh ngầm ở tab đang mở

const bossPlan = (b = cfg().boss) => buildPlan({ mode: 'boss', boss: b });

function bossLabel(b) {
    const label = bossPlan(b).watchLabel;
    return label ? `Chờ ${label}` : 'Boss sắp ra thì kêu chuông, đưa tab game lên';
}

const validateBoss = () => bossPlan().rules.length ? '' : 'Chọn ít nhất một boss cần đón.';

function renderBoss() {
    const b = cfg().boss;
    const picks = new Set(b.picks);
    $$('#boss-list .chip').forEach(el => {
        const covered = !!el.dataset.any && picks.has(el.dataset.any); // đã nằm trong «Bất kỳ»
        const on = picks.has(el.dataset.id) || covered;
        el.classList.toggle('on', on);
        el.classList.toggle('covered', covered);
        el.querySelector('input').checked = on;
    });
    $$('[data-b]').forEach(el => { if (document.activeElement !== el) el.value = b[el.dataset.b] ?? ''; });
    if (String(b.bosses || '').trim()) $('#boss-custom').open = true;
    const n = picks.size + (String(b.bosses || '').trim() ? 1 : 0);
    $('#boss-count').textContent = n ? `${n} mục` : '';
    $('#boss-clear').hidden = !picks.size;
    const st = $('#boss-status');
    st.textContent = bossOn.on ? `● Đang canh: ${bossOn.label}` : '○ Chưa bật canh ở tab này';
    st.classList.toggle('on', bossOn.on);
}

// Đang canh mà đổi lựa chọn: canh luôn theo lựa chọn mới
function bossChanged() {
    renderBoss();
    persist();
    if (bossOn.on && !validateBoss()) {
        sendToTab({ command: 'boss-on', config: cfg() }).then(refreshBossStatus).catch(() => {});
    }
}

$('#boss-list').addEventListener('change', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const b = cfg().boss;
    const id = chip.dataset.id;
    b.picks = e.target.checked ? [...new Set([...b.picks, id])] : b.picks.filter(x => x !== id);
    if (e.target.checked && id.startsWith('any_')) { // «Bất kỳ» đã gồm các con cùng chuyển
        const same = BACH_VUONG.filter(x => `any_${CHUYEN.indexOf(x.chuyen) + 1}` === id).map(x => x.id);
        b.picks = b.picks.filter(x => !same.includes(x));
    }
    bossChanged();
});

$('#boss-clear').onclick = () => {
    cfg().boss.picks = [];
    bossChanged();
};

$('#pane-boss').addEventListener('input', e => {
    const k = e.target.dataset.b;
    if (!k) return;
    cfg().boss[k] = e.target.value;
    bossChanged();
});

async function refreshBossStatus() {
    try {
        const tab = await activeTab();
        const r = tab?.id ? await chrome.tabs.sendMessage(tab.id, { command: 'boss-status' }) : null;
        bossOn = { on: !!r?.on, label: r?.label || '' };
    } catch {
        bossOn = { on: false, label: '' };
    }
    if (view === 'boss') renderBoss();
    if (view === 'home' && profiles.length) renderHome();
}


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
    if (area === 'local' && changes.fishLog) renderFishLog(changes.fishLog.newValue || []);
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
    if (c.mode === 'boss') return validateBoss();
    if (c.mode === 'fishing' || c.mode === 'refine') return ''; // chạy tự động: không cần cấu hình gì
    if (!c.actions.length) return 'Chưa có thao tác nào.';
    const bad = c.actions.findIndex(a => a.type === 'mouse' && !a.x && !a.y);
    if (bad >= 0) return `Thao tác ${bad + 1} chưa chọn tọa độ.`;
    return '';
}

async function start() {
    if (view === 'boss') return bossOnOff(true);
    if (view !== 'home') cfg().mode = view; // chạy đúng tính năng đang mở (kể cả sau khi đổi cấu hình)
    const err = validate();
    showMessage(err);
    if (err) return;
    await persistNow();
    try {
        // Bắt đầu câu cá bằng nút = lượt mới: tool xóa bảng cá cũ (bật bằng phím ~` thì ghi tiếp)
        await sendToTab({ command: 'start', config: cfg(), freshLog: cfg().mode === 'fishing' });
        window.close();
    } catch {
        showMessage('Không chạy được trên trang này (trang chrome:// hoặc cửa hàng tiện ích).');
    }
}

// Bật / tắt canh boss ngầm ở tab đang mở (không đụng tới tính năng đang chạy)
async function bossOnOff(on) {
    const err = on ? validateBoss() : '';
    showMessage(err);
    if (err) return;
    await persistNow();
    try {
        await sendToTab(on ? { command: 'boss-on', config: cfg() } : { command: 'boss-off' });
        await refreshBossStatus();
        if (on) window.close();
    } catch {
        showMessage('Không bật được trên trang này: mở tab game rồi thử lại.');
    }
}

async function stop() {
    if (view === 'boss') return bossOnOff(false);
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

// Phím ~` trong popup: chạy/dừng (bỏ qua khi đang gõ). Canh boss chỉ bật/tắt bằng nút.
document.addEventListener('keydown', e => {
    if (!(e.code === 'Backquote' || e.key === '`' || e.key === '~') || e.repeat) return;
    if (e.target.closest('input, select, textarea, dialog')) return;
    if (view === 'boss') return;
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

    // Cấu hình cũ: Thông báo boss từng là tính năng của phím ` → trả về câu cá
    profiles.forEach(p => { if (p.config.mode === 'boss') p.config.mode = 'fishing'; });

    renderAll();
    showStatus(r.runStatus);
    refreshBossStatus();
    chrome.storage.local.set({ profiles, activeProfileId });
});
