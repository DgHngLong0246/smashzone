# Vận chuyển và thu hộ SmashZone

React dùng phiên đăng nhập hiện tại. Express xác thực vai trò và kiểm tra quyền trên từng vận đơn. Prisma chạy các bước thay đổi tiền và kho trong giao dịch Serializable. PostgreSQL kiểm tra số tiền, số lượng, khóa duy nhất và tạo thông báo từ Order, OrderEvent. Chuông tải lại sau 45 giây khi tab hiển thị.

## Dữ liệu

- User có thể có một Driver dùng chung ID. Driver quản lý nhiều Shipment và Settlement.
- Order có tối đa một Shipment, thêm receivedAt để ghi nhận phản hồi của khách. Order cũ có thể không có vận đơn. OrderEvent lưu người thực hiện, thời điểm, nội dung và dữ liệu nội bộ.
- Shipment có tối đa một Collection. Nhiều Collection cùng shipper gắn với một Settlement. Mỗi phiếu dùng UUID chống gửi lặp.
- ReturnRequest liên kết Order và OrderItem. OrderItemInventory lưu thành phần combo khi đặt. ProductRefund lưu khoản đã xác minh theo mã tham chiếu. Notice thuộc một User.

```mermaid
stateDiagram-v2
  [*] --> ASSIGNED: READY và đủ điều kiện thanh toán
  ASSIGNED --> ACCEPTED
  ACCEPTED --> PICKED_UP
  PICKED_UP --> IN_TRANSIT
  IN_TRANSIT --> DELIVERED
  IN_TRANSIT --> FAILED
  FAILED --> RESCHEDULED
  RESCHEDULED --> IN_TRANSIT
  FAILED --> RETURNING
  RETURNING --> HANDOVER
  HANDOVER --> RETURNED: Admin kiểm tra
```

Admin được đổi người trước khi lấy hàng. Mặc định sau 3 lần giao, Admin quyết định hẹn lại hoặc hoàn. Chỉ hàng đạt kiểm tra được cộng kho. Đổi sau bán dùng cùng SKU, xuất hàng thay thế khi hoàn tất. Thời hạn RETURN_DAYS mặc định 7 ngày từ lúc giao. Quy trình duyệt đi qua chờ nhận, đã nhận, kiểm tra, xác minh hoàn tiền nếu có rồi hoàn tất. Có thể từ chối khi xét duyệt hoặc kiểm tra.

## API dưới /api/delivery

|Quyền|Phương thức và đường dẫn|Tác dụng|
|---|---|---|
|Chủ tài khoản|GET, PATCH /notices|Danh sách, đánh dấu một hoặc tất cả|
|Chủ đơn thành viên|POST /orders/:id/missing, /orders/:id/returns|Báo chưa nhận hàng, gửi yêu cầu theo dòng|
|Admin, shipper|GET /|Vận đơn, phiếu và hồ sơ theo quyền|
|Admin, shipper|POST /shipments/:id|Chuyển trạng thái. Shipper chỉ được xử lý đơn của mình. Admin kiểm hàng, quyết định sau thất bại và xác minh thiếu tiền|
|Admin|POST /drivers, PATCH /drivers/:id|Tạo và sửa tài xế. Khóa qua PATCH /api/admin/users/:id/status|
|Admin|POST /assign, /settle|Phân công, nhận tiền theo nhóm cùng shipper|
|Admin|GET /returns, POST /returns/:id|Xem và xử lý đổi trả|
|Admin|GET /activity|200 sự kiện gần nhất|

GET /api/admin/dashboard bổ sung dispatch và shippingFinance. Toàn bộ tổng quan lấy số liệu từ API của cửa hàng.

## Cách đọc tiền

- Tiền hàng = tạm tính − giảm giá. COD = tiền hàng + phí vận chuyển. Đơn đã trả trước không tạo Collection.
- Giao và thu đủ tạo mốc doanh số duy nhất. Thu sai tạo DISPUTED, cần Admin xác minh và ghi lý do. Khách không cần xác nhận lại. Báo chưa nhận hàng tạo sự kiện NOT_RECEIVED và thông báo cho Admin một lần, giữ nguyên doanh số và trạng thái thanh toán. Đánh giá mới của thành viên đã mua sản phẩm trong đơn đã giao hiển thị ngay. Admin có thể ẩn và hiện lại.
- Phải bàn giao = tổng tiền thu đã xác minh được chọn. Chênh lệch = thực nhận − phải bàn giao. Chỉ phiếu khớp được tính vào tiền đã đối soát. Phiếu lệch giữ nguyên để kiểm tra, chưa phân bổ số tiền nhận một phần cho từng vận đơn.
- Ví dụ đơn 2.000.000 ₫ giảm 100.000 ₫, vận chuyển 30.000 ₫ có doanh số hàng 1.900.000 ₫. Thu hộ 1.930.000 ₫. Khi đối soát đủ, số chưa tất toán giảm 1.930.000 ₫ và tiền đã đối soát tăng tương ứng. Doanh số giữ nguyên.
- Khoảng ngày Việt Nam dùng UTC+7. Đặt hàng theo createdAt, giao theo deliveredAt, doanh số theo salesRecognizedAt, thu hộ theo collectedAt, phiếu theo createdAt và hoàn sản phẩm theo recordedAt. Số chưa tất toán là số hiện tại gồm khoản còn tranh chấp. Tiền hoàn sản phẩm tối đa bằng tiền hàng sau giảm, không kèm phí vận chuyển.
