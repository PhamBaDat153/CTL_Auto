# Cổ Tiên Lộ Auto

Tiện ích Chrome hỗ trợ chơi **Cổ Tiên Lộ** (cotienlo.com), gồm 4 tính năng:

| Tính năng | Làm gì |
|---|---|
| 🎣 **Câu cá tự động** | Tự thả câu, giật đúng lúc, kéo cá theo lực căng; chạy được cả khi chuyển tab |
| 🔥 **Luyện hóa cổ** | Tự luyện lần lượt các con cổ chưa luyện hóa, giữ kim trong vùng sáng |
| 🔔 **Thông báo boss** | Canh ngầm thông báo đầu đàn, boss đã chọn sắp ra thì kêu chuông và đưa tab game lên |
| ⌨ **Chuỗi thao tác** | Nhấn phím / click chuột theo chuỗi hẹn giờ, lặp lại tùy ý |

> **Lưu ý:** luật công khai của Cổ Tiên Lộ chỉ cho phép auto click. Các tính năng đọc trạng thái game
> (câu cá, luyện hóa, thông báo boss) chỉ nên dùng khi đã được admin xác nhận cho phép; giữ lại tin nhắn xác nhận đó.

---

## Cài đặt

1. Mở `chrome://extensions`, bật **Developer mode** (góc phải trên).
2. Bấm **Load unpacked** và chọn thư mục này.
3. **Tải lại trang game** một lần để tiện ích gắn vào trang.

Cập nhật code: bấm nút ⟳ trên thẻ tiện ích trong `chrome://extensions`, rồi tải lại trang game.

## Dùng chung

- Bấm biểu tượng tiện ích để mở popup. Màn đầu là **menu 4 tính năng**; bấm một tính năng để vào màn riêng, nút **‹** để quay lại.
- Mỗi màn có phần cài đặt ở trên, mục **📖 Hướng dẫn sử dụng** (bấm để mở) và nút **▶ Bắt đầu / ■ Dừng** ở dưới.
- Mọi thay đổi được **lưu tự động**.
- Khi đang chạy: menu tô xanh tính năng đang chạy và có nút dừng nhanh; trang game hiện thanh trạng thái ở giữa dưới.
- Phím tắt trên trang game:
  - <kbd>~`</kbd> (phím dấu huyền, cạnh số 1): chạy / dừng tính năng mở gần nhất (câu cá, luyện hóa hoặc chuỗi thao tác).
    Dùng cho mọi tính năng **trừ Thông báo boss**: canh boss chỉ bật / tắt bằng nút trong popup.
    Trong popup, phím <kbd>~`</kbd> cũng chạy / dừng tính năng đang mở (không có tác dụng ở màn Thông báo boss).
  - Không còn dùng <kbd>Esc</kbd> để dừng (Esc chỉ hủy lúc đang chọn tọa độ / vùng trên trang).

---

## 🎣 Câu cá tự động

### Hướng dẫn sử dụng

1. Mang hộp mồi, đứng sát mép nước tới khi hiện chữ **«F · Câu cá»**.
2. Mở popup → **Câu cá tự động**, chọn **Số lượt** (dừng sau N lần thả) hoặc **Vô hạn**, số giây nghỉ giữa các lượt
   và **Chờ rồi mới cuốn** (mặc định 1 giây, xem dưới).
3. Bấm **▶ Bắt đầu**. Muốn dừng: **■ Dừng** hoặc phím <kbd>~`</kbd>.

### Tool làm gì

- **Thả câu** bằng F. Thả hụt (NPC / người đi ngang làm F tương tác nhầm, bảng khác đang mở…) thì thả lại ngay;
  tool **không tự dừng** vì thả hụt, kể cả hết mồi (thanh trạng thái báo nếu có vẻ hết mồi).
- **Giật** khi nút Giật thật hiện ra (phao chìm hẳn), không bấm lúc cá mới mổ thử.
- **Chờ rồi mới cuốn**: cá vừa cắn câu (khung kéo lực căng hiện) thì chờ 1 giây mới bắt đầu giữ R.
  Cá huyền thoại / Cá Vương giật rất mạnh lúc đầu, cuốn ngay là đứt dây. Trong lúc chờ tool vẫn đọc lực căng
  (để học độ mạnh của con cá) và vẫn kéo A / D theo hướng cá. Đặt 0 để cuốn ngay như trước.
- **Cá vừa lao sang bên**: nếu đang cuốn và lực căng từ 30% trở lên thì nhả R một nhịp (bằng độ trễ mạng, tối đa 0,35 giây)
  cho phím A / D kịp có tác dụng rồi cuốn lại ngay. Không nhả thì vừa cuốn vừa bị cá kéo, lực căng vọt quá nhanh
  (cá huyền thoại, kéo nhanh gấp đôi) là đứt dây. Hai nhịp nhả cách nhau ít nhất 1 giây cuốn, nên cá đổi hướng liên tục
  cũng không làm tool ngừng cuốn.
- **Chống kẹt**: đã nhả quá 1,5 giây mà lực căng không nguy hiểm thì tool tự cuốn lại.
- **Kéo cá kiểu lực căng**: giữ R để cuốn, cá sắp vùng / đang vùng thì nhả; cá lao phải thì giữ A, lao trái thì giữ D.
  Tool tự đo độ trễ mạng và «mức vọt» lực căng của từng kiểu cá để nhả sớm vừa đủ, không theo một ngưỡng cố định;
  sắp hết giờ kéo thì nới dần cho kịp kéo vào bờ. Lực căng được kiểm tra liên tục (mỗi lần giao diện đổi, tối đa 4 ms một lần).
- **Kéo cá kiểu thanh dọc**: giữ / nhả R theo quãng phanh để giữ cá trong vùng sáng.
- **Cá rỉa sạch mồi**: thu câu và thả lại ngay.
- **Sổng cá**: báo lý do (đứt dây, cá giãy đứt, kéo lâu quá). Console (F12, lọc «CTL Auto») có diễn biến lực căng 4 giây cuối.

### Bảng cá câu được

Mỗi lần kéo được cá lên, tool đọc bảng «khoe cá» của game và ghi lại **giờ, tên cá, hạng, độ dài** (★ = kỷ lục mới).
Màn Câu cá tự động trong popup có bảng **Cá câu được lượt này**: tổng số, số con theo hạng
(Cá Vương, Huyền thoại, Hiếm, Cá lớn, Bất ngờ, Thường, Đồ vớt) và danh sách 100 con gần nhất (tối đa 300 con).
- Bấm **▶ Bắt đầu** trong popup là **xóa bảng**, ghi lượt mới.
- Bật / dừng bằng phím <kbd>~`</kbd> thì **ghi tiếp** vào bảng cũ.
- Bấm **Xóa bảng** để xóa bất cứ lúc nào.

### Thiên Trì Điếu Hội / Thiên Trì Ngư Vương

- Trong giờ câu thì câu như thường tới khi hết mồi hội; lúc cả ao đánh Cá Vương hoặc chưa tới đợt thì đứng chờ.
- Đợt câu Cá Vương mở thì bấm «Thả câu Cá Vương» ngay, phao chìm là giật ngay, kéo theo kiểu thận trọng.
- Cần để **bảng hội câu hiện** (không bấm ẩn ×) để tool biết đang ở pha nào.

### Chạy khi chuyển tab

Chuyển sang tab / cửa sổ khác vẫn câu được: thả câu và cuốn dây đi qua sự kiện nút cảm ứng của game
(phát từ `page_bridge.js`), game xử lý cả khi tab ẩn. Kéo cá kiểu thanh dọc thì vẫn cần tab hiện.

---

## 🔥 Luyện hóa cổ

### Hướng dẫn sử dụng

1. Mở **bảng Cổ** (phím <kbd>V</kbd>), để cửa sổ game hiện trên màn hình.
2. Mở popup → **Luyện hóa cổ** → **▶ Bắt đầu** (hoặc bấm phím <kbd>~`</kbd> trên trang game).
   Không có gì phải cài: tool **chạy vô hạn** tới khi bạn bấm **■ Dừng** hoặc <kbd>~`</kbd>.

### Tool làm gì

- Bấm **Luyện hóa** trên thẻ từng con chưa luyện, rồi chơi mini-game giữ kim trong vùng sáng bằng R
  (đọc được cả kiểu **thanh dọc** lẫn **mặt đồng hồ**).
- Cổ chưa chịu («Ý chí nó còn mạnh…») thì luyện lại; hỏng 5 lần liền thì để con đó sau, 1 phút sau thử lại.
- Cổ bị thương («Chờ N giây rồi thử lại») thì luyện con khác, hết giờ chờ thì quay lại.
- Hết chân nguyên thì ngồi điều tức (X) 60 giây, đứng dậy (X) rồi luyện tiếp.
- Hết con chưa luyện thì đứng chờ (xem lại mỗi 5 giây); có cổ mới là luyện tiếp.
- Bấm mà game không phản hồi cũng tính là một lần hỏng, để không kẹt mãi một con.

> **Không chuyển tab khi đang luyện**: game chỉ cập nhật kim khi trang đang hiện.

---

## 🔔 Thông báo boss (canh ngầm)

Canh thông báo **Bách thú vương (đầu đàn)** đã chọn; boss sắp ra thì kêu chuông, hiện thông báo và đưa tab game lên
trước để bạn tự đi tới boss. Chạy **ngầm, song song** với câu cá / luyện hóa / chuỗi thao tác.

### Hướng dẫn sử dụng

1. Mở popup → **Thông báo boss**, **tick các boss muốn chờ** (chọn được nhiều con):
   - Từng con: mỗi con kèm map nó hiện.
   - **★ Bất kỳ** ở đầu mỗi nhóm: mọi đầu đàn của chuyển đó (các con trong nhóm tự được gộp vào).
   - **Boss khác (tự nhập)**: gõ tên boss, cách nhau bằng dấu phẩy.
   - **Bỏ chọn hết** để xóa nhanh các mục đã tick.
2. Trong **Cài đặt game**, mục **«Thông báo thú đầu đàn»** để mức đủ thấp để thấy chuyển đã chọn
   (vd. chọn con Nhất chuyển thì để «Tất cả»).
3. Bấm **▶ Bật canh ngầm**. Góc phải dưới trang game hiện «🔔 Canh boss: …». Sau đó cứ chạy tính năng khác như thường.
4. Tắt bằng **■ Tắt canh** trong màn Thông báo boss.

### Danh sách đầu đàn

| Chuyển | Đầu đàn · map |
|---|---|
| Nhất | Huyền Thạch Viên Vương · Mỏ Cũ — Vụ Ảnh Ưng Vương · Vụ Lĩnh Hạ — Thanh Khê Lộc Vương · Khê Cốc |
| Nhị | Mặc Thủy Thiềm Vương · Hắc Thủy Hồ — Lang Nha Vương · Lang Cốc — Hàn Sương Ngao Vương · Bắc Lĩnh |
| Tam | Xích Viêm Viên Vương · Xích Nham Cốc — Kim Thổ Trư Vương · Hoàng Thổ Lĩnh — Thủy Trúc Lang Vương · Sương Trúc Lâm — Phong Lôi Lang Vương · Đèo Bắc Phong |
| Tứ | Bạch Ngọc Sư Vương · Vương Đình — Chưng Viêm Kỳ Lân · Cốc Noãn Chiểu — Nguyệt Ảnh Hồ Vương · Hồ Nguyệt Nha — Băng Tinh Lộc Vương · Thảo nguyên tuyết |

Map lấy theo thông báo thật trong game. Game đổi thì sửa `BACH_VUONG` trong `shared.js`.

### Tool làm gì

1. **Canh thông báo** của game:
   - «Đầu đàn Tứ chuyển sắp hiện ở Hồ Nguyệt Nha sau 30 giây…» (câu này không có tên boss nên tool canh theo map;
     trang có khi hiện thiếu chữ «Đ» thành «ầu đàn …», vẫn bắt được);
   - «{tên} đã ra ở {map}, gần …» và «Có con đầu đàn vừa hiện ở {map} ({chuyển})».
   - Câu «đã bị hạ / thu phục / bỏ đi» và thông báo của map không chọn thì bỏ qua.
2. Thấy boss đã chọn:
   - **dừng tính năng đang chạy** (nếu có) để không giành phím với bạn; không tự chạy lại sau đó;
   - **kêu chuông** và hiện câu thông báo ở góc phải trên trang game (30 giây);
   - **đưa cửa sổ và tab game lên trước**.
3. **Không tự di chuyển**: bạn tự đi tới boss.
4. Báo xong vẫn canh tiếp. Cùng một map chỉ báo **một lần trong 3 phút** (không kêu lại khi «sắp hiện» rồi «đã ra»).

### Ghi chú

- Canh ở tab game nơi bạn bấm Bật. Tải lại trang (cùng tab) vẫn canh tiếp; đóng tab thì phải bật lại.
- Phím <kbd>~`</kbd> chỉ chạy / dừng tính năng khác, **không tắt canh**.
- Đang canh mà đổi lựa chọn trong popup thì tool canh luôn theo lựa chọn mới.
- Trình duyệt có thể chặn tiếng chuông nếu bạn chưa bấm vào trang game lần nào sau khi tải trang.

---

## ⌨ Chuỗi thao tác

### Hướng dẫn sử dụng

1. Mở popup → **Chuỗi thao tác**. Chọn hoặc tạo cấu hình ở thanh trên cùng
   (✎ đổi tên, ＋ tạo mới, ⧉ nhân bản, 🗑 xóa).
2. Thêm thao tác:
   - **＋ Phím**: nhấn hoặc giữ một phím (F, Space, Enter…) trong bao lâu.
   - **＋ Chuột**: click hoặc giữ chuột trái / phải / giữa; bấm **⌖ Chọn trên trang** rồi click vào trang để lấy tọa độ.
   - **＋ Chờ**: nghỉ một khoảng (ms / giây / phút).
   Mỗi thao tác có ô **chờ sau đó** trước khi sang thao tác kế.
3. Sắp xếp bằng ↑ ↓, nhân bản bằng ⧉, xóa bằng ✕; bấm vào tiêu đề thẻ để thu gọn.
4. Chọn **Lặp lại**: 1 lần, số lần hoặc vô hạn, rồi bấm **▶ Bắt đầu**.

---

## Cấu trúc thư mục

| File | Vai trò |
|---|---|
| `manifest.json` | Khai báo tiện ích (Manifest V3) |
| `popup.html`, `popup.css`, `popup.js` | Giao diện popup |
| `shared.js` | Cấu hình mặc định, chuyển cấu hình thành kế hoạch chạy, danh sách đầu đàn |
| `content.js` | Chạy trong trang: các tính năng, thanh trạng thái, canh boss |
| `page_bridge.js` | Chạy trong ngữ cảnh trang: gửi sự kiện nút cảm ứng cho game (câu cá khi tab ẩn) |
| `background.js` | Lưu tọa độ chọn trên trang, chụp ảnh tab, đưa cửa sổ / tab game lên trước khi boss sắp ra |
