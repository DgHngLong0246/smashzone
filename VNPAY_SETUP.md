# Kiểm tra VNPAY

## Thanh toán mô phỏng tại máy

Khởi động PostgreSQL và dùng schema đã tạo theo [hướng dẫn demo](HUONG_DAN_DEMO_COD.md). Giữ NODE_ENV=test và TEST_DATABASE_URL trỏ đến schema shipping_demo có dữ liệu. Build frontend với VITE_API_URL=/api. Chạy `node server/demo-payment.mjs` tại thư mục gốc thay cho server thông thường, rồi mở http://127.0.0.1:4180/try.

Chọn **Tạo đơn thử và xem số tiền**, sau đó **Thanh toán thử**. Mỗi lần tạo đơn sẽ giữ một ống cầu trong kho demo. Trình mô phỏng dùng khóa riêng theo phiên, gửi IPN có chữ ký tới API trên máy rồi chuyển về trang kết quả. Không nhập thông tin thẻ. Đơn đã trả tiền vẫn cần giao thành công để ghi nhận doanh thu. Máy chủ này chỉ dành cho thử nghiệm cục bộ.

### Quét mã bằng điện thoại

Chạy các lệnh sau từ thư mục gốc thay cho lệnh khởi động demo ở trên. Dùng IPv4 của card Wi-Fi đang kết nối theo ipconfig, thay địa chỉ ví dụ bằng địa chỉ máy bạn.

```powershell
npm.cmd ci --prefix server/demo-qr
$env:DEMO_QR_IP='192.168.1.6'
node server/demo-payment.mjs
```

Mở http://127.0.0.1:4180/try trên máy tính. Tạo đơn, quét QR bằng camera điện thoại cùng Wi-Fi và chọn **Xác nhận thanh toán thử**. Máy tính tự mở kết quả. Mã chỉ dùng cho một giao dịch demo trong thời gian đếm ngược. Đây là liên kết HTTP nội bộ, chỉ dùng trên mạng riêng tin cậy. Cổng 4182 phục vụ trang xác nhận, không chia sẻ liên kết QR với người khác. Không dùng ứng dụng ngân hàng. Nếu điện thoại không kết nối, kiểm tra IP, chế độ cách ly thiết bị và quyền truy cập mạng riêng của Node.js.

## Kết nối cổng VNPAY

Thông báo “Website này chưa được phê duyệt” xuất hiện tại cổng thanh toán. Đối chiếu mã website và môi trường với VNPAY trước khi thử lại. Phản hồi IPN không xác nhận trạng thái phê duyệt.

1. Đối chiếu VNPAY_TMN_CODE trên Render với mã trong Merchant Admin của đúng môi trường. Yêu cầu cấp lại khóa đã lộ, cập nhật VNPAY_HASH_SECRET trong biến môi trường máy chủ. Không đưa khóa vào frontend, ảnh chụp hoặc Git.
2. Với sandbox, dùng VNPAY_PAYMENT_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html và VNPAY_API_URL=https://sandbox.vnpayment.vn/merchant_webapi/api/transaction. Với giao dịch thật, dùng thông tin do VNPAY cấp riêng sau phê duyệt.
3. Đăng ký IPN tại https://smashzone-api-0zra.onrender.com/api/payments/vnpay/ipn với VNPAY. VNPAY_RETURN_URL trỏ tới https://smashzone-api-0zra.onrender.com/api/payments/vnpay/return và VNPAY_RESULT_URL tới trang /payment-result trên frontend tương ứng. Tách riêng endpoint và database khi dùng máy chủ thử nghiệm.
4. Bản trình bày cho phép sandbox theo mặc định khi cả hai URL đều trỏ tới sandbox. Trang thanh toán hiển thị cảnh báo chỉ dùng thẻ thử nghiệm. Đặt VNPAY_ALLOW_SANDBOX=false khi bán hàng thật. VNPAY_CHECKOUT_ENABLED=false dừng mọi lượt thanh toán mới qua VNPAY. Cả hai cài đặt đều giữ IPN và truy vấn đối soát cho giao dịch cũ.
5. Triển khai lại sau khi đổi cấu hình. GET /api/payments/methods cho biết máy chủ có cho phép tạo thanh toán hay không. Dùng kịch bản SIT của VNPAY để xác minh chữ ký, số tiền, trạng thái và gửi lại IPN. Nếu vẫn bị từ chối, gửi mã tra cứu và thời gian cho bộ phận hỗ trợ. Không gửi khóa bí mật.

[Tài liệu tích hợp của VNPAY](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html)
