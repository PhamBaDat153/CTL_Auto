# Cổ Tiên Lộ Auto

Tiện ích Chrome tự nhấn phím / click chuột theo chuỗi hẹn giờ.

## Cài đặt

Mở `chrome://extensions`, bật **Developer mode**, chọn **Load unpacked** và trỏ tới thư mục này.
Sau khi cập nhật code, bấm nút ⟳ trên thẻ tiện ích rồi tải lại trang game.

## Sử dụng

Mở popup sẽ thấy **menu chọn tính năng**; bấm vào một tính năng để vào màn riêng của nó, nút **‹** để quay lại menu.
Khi đang chạy, menu tô xanh tính năng đang chạy và có nút dừng nhanh.

- **🎣 Câu cá tự động** (không cần cấu hình): đứng sát mép nước (hiện «F · Câu cá»), có mồi, bấm **Bắt đầu**.
  Chỉ cần chọn **Số lượt** (dừng sau N lần thả) hoặc **Vô hạn** (câu tới khi bấm Dừng / Esc hoặc hết mồi),
  và thời gian nghỉ giữa các lượt.
  Tool đọc trạng thái câu cá mà game gắn trên giao diện (`data-cau-ca`, `data-mini`, `data-keo-cang`…):
  - Thả câu bằng F; chờ tới khi nút **Giật** thật hiện ra mới bấm F (không bao giờ bấm nút «giật sớm» lúc phao mới nhấp).
  - Kéo cá kiểu **lực căng**: giữ R để cuốn, nhả khi lực căng ≥ ~76% hoặc cá vùng; cá lao phải thì giữ A, lao trái thì giữ D.
  - Kéo cá kiểu **thanh dọc**: giữ/nhả R theo quãng phanh để giữ cá trong vùng sáng.
  - Cá rỉa sạch mồi thì thu câu (nếu còn đang chờ) và thả lại ngay, không nghỉ.
  - Thả 3 lần không được (hết mồi / đứng sai chỗ) thì tự dừng và báo.
  - Nên để cửa sổ game hiển thị: tab bị ẩn thì Chrome hãm bộ đếm giờ, tool vẫn phản ứng theo thay đổi giao diện nhưng kém mượt hơn.
- **⌨ Chuỗi thao tác**: chọn cấu hình ở thanh trên cùng; thêm Phím / Chuột / Chờ, sắp xếp bằng ↑ ↓, nhân bản bằng ⧉.
  Bấm vào tiêu đề thẻ để thu gọn. Lặp 1 lần / số lần / vô hạn.
- **Tùy chọn chung** (cả hai tính năng): dao động thời gian ±%, tự dừng sau N phút.
- Mọi thay đổi được lưu tự động.

Phím tắt trên trang: **`** (phím dấu huyền, cạnh số 1) chạy/dừng tính năng mở gần nhất, **Esc** dừng.

## Lưu ý

Luật công khai của Cổ Tiên Lộ chỉ cho phép auto click. Tính năng nhận diện chỉ nên dùng khi đã được admin xác nhận cho phép; giữ lại tin nhắn xác nhận đó.
