# Demo vận chuyển COD trên Windows

Dùng PostgreSQL cục bộ riêng đã chạy, không dùng máy chủ thật. Cấu hình bên dưới giả định tài khoản postgres có thể kết nối trên loopback, cổng 5432. Chọn cổng thực tế và schema mới dạng shipping_demo kèm chữ số. Không hạ bảo mật máy chủ để chạy demo. Dùng Node tương thích dự án và cài phụ thuộc trước.

```powershell
$env:NODE_ENV='test'
$env:TEST_DATABASE_URL='postgresql://postgres@127.0.0.1:5432/postgres?schema=shipping_demo3'
$env:DATABASE_URL=$env:TEST_DATABASE_URL
$env:DIRECT_DATABASE_URL=$env:TEST_DATABASE_URL
$env:JWT_SECRET=[guid]::NewGuid().ToString('N')
$env:CLIENT_URL='http://localhost:5173'
$env:API_PROXY_TARGET='http://localhost:4000'
$env:VITE_API_URL='/api'
$env:SHIPPING_DEMO_PASSWORD=Read-Host 'Mật khẩu demo riêng từ 12 ký tự'
npm.cmd run db:generate -w server
npm.cmd run db:validate -w server
npm.cmd run db:migrate -w server
npm.cmd run db:status -w server
node server/prisma/seed-shipping.js
```

Dừng nếu lệnh lỗi. Script chỉ ghi schema trống phù hợp trên localhost. Chạy một lần. Tài khoản cùng mật khẩu trên, gồm admin@example.test, ship1 đến ship3 và buyer1 đến buyer3 cùng đuôi @example.test. 12 đơn minh họa gồm một thanh toán VNPAY mô phỏng. Không gọi cổng thanh toán.

Trong cửa sổ trên chạy `node server/src/server.js` để không nạp .env thật. Ở cửa sổ khác đặt lại VITE_API_URL và API_PROXY_TARGET như trên rồi chạy `npm.cmd run dev -w client`. Mở http://localhost:5173/login bằng ba hồ sơ trình duyệt riêng.

## Kịch bản bảo vệ

1. Admin vào /admin/delivery chọn đơn chờ phân công của buyer1, giao cho ship1. Với đơn mới, vào Đơn hàng xác nhận liên hệ, đóng gói và chuyển sẵn sàng trước.
2. ship1 vào /shipper/orders, nhận đơn, lấy hàng, bắt đầu giao. Kiểm tra số tiền, xác nhận giao và nhập đúng tiền mặt. Mở Thu hộ.
3. buyer1 vào /account/orders, xem hành trình, đánh giá sản phẩm ngay sau khi giao, lưu phiếu bằng tùy chọn Save as PDF của trình duyệt. Chọn sản phẩm để đổi trả.
4. Admin vào /admin/settlements, chọn đúng khoản trên, lập phiếu và xác nhận số tiền. So sánh với /admin trước và sau. In phiếu và xuất CSV. Dùng khoản khác để thử số lệch.
5. Thử ship2 nhận đơn đã phân công, lấy hàng, giao thất bại, chọn lý do, hẹn lại hoặc chuyển hoàn và bàn giao. Admin vào /admin/failed kiểm hàng trước khi ghi kho.
6. Vào /admin/returns duyệt yêu cầu mẫu. Chỉ xác nhận hoàn khi có chứng từ. Trên demo dùng mã thử riêng. Kiểm tra chuông và nhật ký.

## Nâng cấp dữ liệu hiện hữu

Sao lưu và thử khôi phục ở bản sao cô lập. Kiểm tra đích của cả hai URL và lịch sử migration. Hai migration mới là 20261228000100_shipping và 20261228000200_notices. Nếu có lệch lịch sử, dừng kiểm tra. Chỉ chạy db:migrate khi đã xác minh tất cả migration chờ áp dụng, rồi kiểm tra db:status và tạo lại Prisma Client. So sánh số đơn, doanh số và tồn trước và sau. Không reset, db push hoặc seed vào dữ liệu đang sử dụng.
