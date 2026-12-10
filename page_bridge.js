// Chạy trong "main world" của trang (cùng chỗ với code game).
// Content script chạy ở thế giới riêng nên chi tiết (detail) dạng object của CustomEvent không sang được trang;
// file này nhận lệnh dạng chuỗi rồi phát lại đúng các sự kiện mà nút cảm ứng của game dùng:
//   cg:tuong-tac        = bấm F (tương tác / thả câu)
//   cg:giu-r {giu}      = giữ / nhả R (cuốn dây)
// Các sự kiện này game xử lý ngay, kể cả khi tab bị ẩn (phím F/R thì phải chờ khung hình của Phaser,
// mà tab ẩn thì Phaser dừng vẽ).
(() => {
    if (window.__ctlAutoBridge) return;
    window.__ctlAutoBridge = true;
    window.addEventListener('ctl-auto:game', e => {
        const cmd = typeof e.detail === 'string' ? e.detail : '';
        if (cmd === 'tuong-tac') window.dispatchEvent(new CustomEvent('cg:tuong-tac'));
        else if (cmd === 'giu:1' || cmd === 'giu:0') {
            window.dispatchEvent(new CustomEvent('cg:giu-r', { detail: { giu: cmd === 'giu:1' } }));
        }
    });
    document.documentElement.dataset.ctlAutoBridge = '1';
})();
