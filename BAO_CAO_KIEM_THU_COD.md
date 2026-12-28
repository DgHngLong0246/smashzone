# Kiểm thử vận chuyển trên môi trường cục bộ

PostgreSQL thử nghiệm độc lập, Node 26.13, Chrome qua Playwright. Prisma generate, validate, migrate deploy, npm run lint và npm run build thành công. Lệnh node --test --test-concurrency=2 server/test/*.test.js đạt 10/10, không bỏ qua bài nào. Các tình huống bên dưới được nhóm trong bài tích hợp delivery.test.js, bộ cũ và kiểm tra thủ công bằng công cụ.

|STT|Tình huống|Kết quả quan sát|
|---|---|---|
|1|Đặt COD|201, có dòng sản phẩm|
|2|Admin xác nhận, đóng gói, phân công|Thành công, phân công trùng bị chặn|
|3|Nhận đơn|ACCEPTED thành công|
|4|Lấy và giao|PICKED_UP rồi IN_TRANSIT|
|5|Thu đủ|Có Collection và mốc doanh số|
|6|Đối soát|Phiếu khớp trả 200|
|7|Thất bại, hẹn lại|Giao lại được|
|8|Hoàn kho|Giữ nguyên tồn tới khi kho nhận|
|9|Biến thể|Tồn từ 1 về 2, lặp trả 409|
|10|Combo|Hai thành phần cùng SKU từ 0 về 2|
|11|Thu lặp|Một Collection|
|12|Đối soát trùng|Bị chặn 409|
|13|Doanh thu|Mốc ghi nhận không đổi sau đối soát|
|14|VNPAY đã trả|Từ chối thu COD, cho giao|
|15|VietQR đã trả|Từ chối thu COD, cho giao|
|16|Shipper khác|404|
|17|USER vào quản trị và điều phối|403|
|18|Shipper bị khóa|Phiên cũ nhận 401|
|19|Thu thiếu và bàn giao thiếu|Chưa ghi doanh thu khi thu thiếu. Phiếu lệch DISPUTED|
|20|Yêu cầu trả|Nhận yêu cầu, vượt số lượng trả 409|
|21|Hoàn một phần|Tạo một ProductRefund trị giá 50.000 ₫|
|22|Hai Admin cùng nhận một khoản|Một 200 và một 409 với hai UUID|
|23|Mất phản hồi|Chrome ngắt phản hồi sau khi máy chủ trả 200. Gửi lại 200, một khoản thu|
|24|Khác tháng|Đưa ngày đặt về tháng 1/2001. Kỳ đó có giá trị đơn và đối soát 0. Kỳ hiện tại có số đã đối soát|
|25|Đơn cũ|Chèn đơn COD đã trả trước hai migration mới. Sau nâng cấp vẫn có mã old, 100.000 ₫, mốc doanh số và 0 vận đơn|

## Trình duyệt

Đã mở 12 trang gồm tổng quan, đơn, hồ sơ shipper, tổng quan Admin, vận chuyển, đối soát, trả hàng, hiệu suất, nhân viên, nhật ký, danh sách và chi tiết đơn khách. Đo chiều rộng tài liệu ở 320, 375, 390, 430, 768, 1024, 1366, 1440 và 1920 px trong hai giao diện. Lượt cuối không thấy tràn ngang, lỗi JS chưa bắt hay HTTP lỗi ngoài kiểm tra phiên 401. Đã trích nội dung phiếu và dựng PDF A4 118.580 byte bằng Chrome. Chưa in giấy hoặc kiểm chứng ngắt trang với đơn dài.

## Lỗi gặp và giới hạn

- Bổ sung stringing rỗng cho checkout demo. Bài tích hợp từng bị 429 do lặp cùng kiểm tra quyền trên mọi đơn. Giữ các trường hợp từ chối trên một đơn, giữ nguyên giới hạn API. Chờ chuyển trang đăng nhập và đúng chủ đề thay cho thời gian cố định sau một lượt hết thời gian và một lần đọc chủ đề quá sớm.
- Thanh toán trả trước dùng trạng thái thử nghiệm. Chưa kiểm chứng chuyển tiền thật, hoàn tiền qua ngân hàng, thiết bị vật lý, tải lớn hoặc triển khai trực tuyến. Ảnh minh chứng dùng URL HTTPS. PDF dùng chức năng lưu của trình duyệt.
- Phiếu bàn giao thiếu hoặc thừa giữ nguyên để điều tra. Chưa có phiếu điều chỉnh bổ sung. Báo cáo hiệu suất dựa trên trạng thái hiện tại, chưa thống kê mọi lần thất bại sau khi giao lại thành công. Danh sách vận đơn tải theo quyền rồi phân trang ở trình duyệt.
- Luồng đổi trả và xác nhận nhận hàng dành cho tài khoản sở hữu đơn. Đổi hàng cùng SKU. Hoàn sản phẩm giới hạn tiền hàng sau giảm. Chưa kiểm thử xuyên suốt đổi hàng, hàng hỏng, mọi nút in và xuất CSV. Tổng quan cũ có phần mô phỏng riêng, cần đọc mục dòng tiền thực tế để kiểm tra COD.
