# VNPAY Sandbox cho SmashZone

## Đăng ký và cấu hình

1. Đăng ký merchant Sandbox bằng email của bạn. Lấy mã terminal và khóa ký từ kênh Sandbox. Chỉ nhập khóa trên backend hoặc màn hình biến môi trường của Render. [Đăng ký VNPAY Sandbox](https://sandbox.vnpayment.vn/devreg/)
2. Triển khai staging với một frontend HTTPS và một backend HTTPS. Thông báo địa chỉ IPN cho VNPAY nếu merchant Sandbox cần khai báo đầu cuối. IPN được gọi trực tiếp vào backend từ máy chủ VNPAY. [Mô hình kết nối VNPAY](https://sandbox.vnpayment.vn/apis/docs/mo-hinh-ket-noi/)
3. Cấu hình các biến sau trong `server/.env` của môi trường thử nghiệm hoặc Render staging.

| Biến | Giá trị |
|---|---|
| `VNPAY_TMN_CODE` | Mã terminal Sandbox được cấp. |
| `VNPAY_HASH_SECRET` | Khóa ký Sandbox được cấp. |
| `VNPAY_PAYMENT_URL` | `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html` |
| `VNPAY_API_URL` | `https://sandbox.vnpayment.vn/merchant_webapi/api/transaction` |
| `VNPAY_RETURN_URL` | Origin HTTPS của backend nối `/api/payments/vnpay/return`. |
| `VNPAY_RESULT_URL` | Origin HTTPS của frontend nối `/payment-result`. |
| IPN khai báo với VNPAY | Origin HTTPS của backend nối `/api/payments/vnpay/ipn`. VNPAY dùng URL đã khai báo cho merchant. |

VNPAY xuất hiện trong checkout khi backend có cấu hình hợp lệ. Giữ terminal, khóa ký, endpoint và cơ sở dữ liệu của Sandbox tách riêng khỏi Production. Dùng cấu hình do VNPAY cấp cho Production sau khi được nghiệm thu. [Tài liệu VNPAY Pay 2.1.0](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html)

Checkout dùng logo do VNPAY cung cấp trên website công khai. [Logo VNPAY](https://vnpay.vn/assets/images/logo-icon/logo-primary.svg)

## Luồng thanh toán

- Đặt hàng tạo đơn, giữ tồn và tạo lần giao dịch VNPAY trong cùng transaction. Giá lấy từ DB và ký ở backend theo HMAC-SHA512. Backend gửi số tiền nguyên VND nhân 100 theo định dạng của cổng.
- IPN xác minh chữ ký, mã merchant, mã giao dịch và số tiền. Chỉ IPN hợp lệ hoặc phản hồi QueryDr đã xác minh mới cập nhật thanh toán. Return URL kiểm tra chữ ký để điều hướng về trang kết quả. Trang kết quả đọc trạng thái của đơn qua API có xác thực chủ sở hữu.
- Một đơn nhận tối đa một khoản thanh toán được áp dụng. Gửi lại IPN đã xử lý trả mã đã xác nhận. Admin xác nhận đơn VNPAY sau khi trạng thái thanh toán đã là PAID.
- Giao dịch chờ có cửa sổ thao tác 15 phút. Nếu VNPAY xác minh hết hạn hoặc QueryDr xác minh thất bại sau cửa sổ này, đơn còn chờ được hủy và hoàn tồn. Kết quả chưa chắc chắn cần đối soát. Khách có thể tạo lần thử mới sau khi cổng xác minh lỗi hoặc hủy và đơn vẫn còn hiệu lực.
- Giao dịch thành công đến sau khi đơn đã hủy, hoặc đến sau khi đơn đã nhận một khoản khác, xuất hiện trong lịch sử với yêu cầu đối soát. Trạng thái đơn và tồn của đơn đã hủy được giữ theo kết quả hủy. [Mã trạng thái VNPAY](https://sandbox.vnpayment.vn/apis/docs/bang-ma-loi/)

## Kiểm thử Sandbox

1. Dùng tài khoản khách ở staging, thêm sản phẩm còn tồn, chọn VNPAY và xác nhận đi đến đúng URL Sandbox. Dùng dữ liệu kiểm thử do VNPAY công bố. [Demo và thẻ thử nghiệm](https://sandbox.vnpayment.vn/apis/vnpay-demo/)
2. Với giao dịch thành công, xác minh trang kết quả, trạng thái PAID, mã giao dịch và số tiền trong chi tiết đơn. Xác nhận admin chỉ xử lý được đơn sau khi nhận kết quả xác minh.
3. Thử hủy, thử giao dịch lỗi và thanh toán lại. Trong **Quản trị → Đơn hàng → Lịch sử giao dịch**, dùng **Truy vấn VNPAY** khi cần đối soát. Theo dõi kết quả đối soát và trạng thái giữ tồn.
4. Xác nhận cổng gọi được IPN HTTPS từ Internet. Kiểm tra các ca phản hồi trước IPN, IPN lặp, hết hạn, số tiền lệch và giao dịch đến muộn. Bộ test cục bộ bao phủ các ca chữ ký và tồn với dữ liệu thử riêng. [Báo cáo kiểm thử](TEST_REPORT.md)

## Hoàn tiền thủ công

1. Từ lịch sử giao dịch, ghi nhận yêu cầu hoàn tiền. Đối chiếu mã `transactionRef`, mã giao dịch VNPAY và số tiền với merchant portal.
2. Thao tác hoàn tiền toàn phần trên merchant portal theo quyền của tài khoản. Khi portal xác nhận đã hoàn, lưu mã hoàn tiền vào mục **Lưu kết quả hoàn tiền** ở chi tiết đơn. Giữ chứng từ đối soát theo quy trình cửa hàng. [Tài liệu QueryDr và hoàn tiền](https://sandbox.vnpayment.vn/apis/docs/truy-van-hoan-tien/querydr%26refund.html)
3. Khi khoản hoàn là khoản thanh toán áp dụng cho đơn, hệ thống cập nhật trạng thái REFUNDED. Đơn còn ở trạng thái chờ hoặc đã xác nhận được hủy và hoàn tồn nếu các lần thanh toán đã rõ kết quả. Đơn đang giao hoặc đã giao cần xử lý hàng trả riêng.

Trạng thái nghiệm thu hiện tại được ghi ở [báo cáo kiểm thử](TEST_REPORT.md). Tích hợp Sandbox qua Internet cần merchant, origin HTTPS và đăng ký IPN.
