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
  - Kéo cá kiểu **lực căng**: giữ R để cuốn, cá sắp vùng / đang vùng thì nhả hẳn; cá lao phải thì giữ A, lao trái thì giữ D.
    Không nhả theo một ngưỡng cố định mà theo **dự đoán**: tool tự đo độ trễ mạng (từ lúc nhả tới lúc lực căng hết tăng)
    và "mức vọt" của con cá (lực căng tăng nhiều nhất trong một khoảng độ trễ, gồm cả cú lao / giật bất ngờ),
    rồi giữ lực căng dưới trần = 100% − mức vọt − dư an toàn. Cá càng dữ thì trần càng thấp; mức vọt được nhớ cho những con cùng kiểu sau.
    Nếu theo đà hiện tại không kịp kéo vào bờ trước khi hết giờ (đồng hồ góc khung «Kéo cá») thì nới trần dần, cuối giờ chấp nhận rủi ro.
  - Game có báo kiểu kéo riêng («lặn sâu», «lao rất nhanh», «quẫy dày và giật mạnh») thì tool dùng ngưỡng tương ứng (quẫy mạnh: giữ xa vạch đỏ).
  - Kéo cá kiểu **thanh dọc**: giữ/nhả R theo quãng phanh để giữ cá trong vùng sáng.
  - Cá rỉa sạch mồi thì thu câu (nếu còn đang chờ) và thả lại ngay, không nghỉ.
  - Thả 3 lần không được (hết mồi / đứng sai chỗ) thì tự dừng và báo.
  - Sổng cá thì hiện lý do (đứt dây / cá giãy đứt / kéo lâu quá); Console (F12, lọc «CTL Auto») có bảng diễn biến lực căng 4 giây cuối.
  - **Thiên Trì Điếu Hội / Thiên Trì Ngư Vương**: trong giờ câu thì câu như thường tới khi hết mồi hội; lúc cả ao đánh Cá Vương
    hoặc chưa tới đợt thì đứng chờ, không dừng. Đợt câu Cá Vương mở thì bấm nút «Thả câu Cá Vương» ngay,
    không thu câu giữa chừng, phao chìm là **giật ngay không chờ** (Cá Vương bốc trong nhóm giật trễ ít nhất; tool báo số ms game ghi nhận),
    kéo theo kiểu thận trọng của Cá Vương (khoảng 23 giây), kéo hụt thì chờ đợt sau thả lại. Không kịp thả trong đợt thì chờ đợt sau.
    Cần để bảng hội câu hiện (không bấm ẩn ×) để tool đọc được pha của hội.
  - **Chuyển sang tab khác vẫn câu được.** Thả câu và cuốn dây đi qua đúng sự kiện mà nút cảm ứng của game dùng
    (`cg:tuong-tac`, `cg:giu-r`, phát từ `page_bridge.js` chạy trong trang). Phím F/R thì không được vì game xử lý
    chúng theo khung hình, mà tab ẩn là game dừng vẽ. Sau khi cài / cập nhật extension phải **tải lại trang game một lần**.
    Lúc cửa sổ mất focus game tự nhả cuốn dây; tool gửi lại lệnh cuốn ngay sau đó và nhắc lại định kỳ khi đang cuốn.
    Kéo cá kiểu thanh dọc vẫn cần tab hiển thị (thanh chỉ cập nhật khi game vẽ).
    Tab ẩn thì Chrome hãm bộ đếm giờ, nhưng tool phản ứng theo thay đổi giao diện nên vẫn kịp giật.
- **⌨ Chuỗi thao tác**: chọn cấu hình ở thanh trên cùng; thêm Phím / Chuột / Chờ, sắp xếp bằng ↑ ↓, nhân bản bằng ⧉.
  Bấm vào tiêu đề thẻ để thu gọn. Lặp 1 lần / số lần / vô hạn.
- **Tùy chọn chung** (cả hai tính năng): dao động thời gian ±%, tự dừng sau N phút.
- Mọi thay đổi được lưu tự động.

Phím tắt trên trang: **`** (phím dấu huyền, cạnh số 1) chạy/dừng tính năng mở gần nhất, **Esc** dừng.

## Lưu ý

Luật công khai của Cổ Tiên Lộ chỉ cho phép auto click. Tính năng nhận diện chỉ nên dùng khi đã được admin xác nhận cho phép; giữ lại tin nhắn xác nhận đó.
