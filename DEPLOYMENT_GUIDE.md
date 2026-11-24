# Triển khai SmashZone

## PostgreSQL

Chuẩn bị database riêng cho staging, kiểm thử và production. Dùng URL trực tiếp của PostgreSQL cho Prisma Migrate và biến môi trường `DATABASE_URL` riêng cho từng dịch vụ. Với nhà cung cấp quản lý PostgreSQL, giữ cấu hình TLS theo thông tin kết nối được cấp. Đặt `TEST_DATABASE_URL` riêng cho test, có quyền tạo schema.

Với URL Neon có hậu tố `-pooler` trong hostname, `db:migrate` và `db:status` tự chọn hostname trực tiếp cho tiến trình Prisma Migrate. Có thể đặt `DIRECT_DATABASE_URL` để chỉ định URL migration. API tiếp tục dùng `DATABASE_URL`.

```powershell
npm.cmd ci
npm.cmd run db:validate -w server
npm.cmd run db:generate -w server
npm.cmd run db:status -w server
npm.cmd run db:migrate -w server
```

Kiểm tra migration trên bản staging chứa dữ liệu tương đương và tạo bản sao lưu trước khi mở đợt triển khai production. Seed dùng cho dữ liệu trình diễn. Với dữ liệu cửa hàng, cấu hình danh mục/ảnh và SKU từ trang quản trị. Tạo tài khoản quản trị qua `npm run db:admin -w server` với biến môi trường được mô tả trong README.

## Render

- Tạo Blueprint ở thư mục gốc. `render.yaml` cài dependency, sinh Prisma Client và áp migration trước khi chạy API. Gói Free dùng build cho bước migration. Gói có pre-deploy có thể chuyển bước migrate sang pre-deploy theo hướng dẫn Render. [Các bước deploy Render](https://render.com/docs/deploys)
- Nhập `DATABASE_URL`, `JWT_SECRET` đủ 32 byte ngẫu nhiên, `CLIENT_URL` là origin Vercel, `TRUST_PROXY=1` cho cấu hình một proxy tin cậy và `COOKIE_CROSS_SITE=false` khi dùng rewrite cùng origin.
- Khi bật upload, thêm `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET`. Khi bật gửi email, thêm các biến SMTP và `PASSWORD_RESET_URL` trỏ tới `/reset-password` trên frontend HTTPS.
- `/api/health` kiểm tra tiến trình, `/api/health/ready` chạy truy vấn đọc `SELECT 1`. Render dùng readiness làm health check. Các lỗi HTTP 5xx có `X-Request-Id` để tra log.

## Vercel

1. Import repo, chọn Root Directory là thư mục gốc và Node.js 22.x. Tạo project để có domain frontend, sau đó đặt domain này vào `CLIENT_URL` ở Render.
2. Giữ VITE_API_URL=/api hoặc dùng mặc định. Cấu hình vercel.json chuyển tiếp API đến https://smashzone-api-0zra.onrender.com trước khi phục vụ các đường dẫn SPA.
3. Điền thông tin liên hệ và chính sách đã được chủ cửa hàng duyệt từ mẫu `client/.env.example`. Các giá trị `VITE_*` là dữ liệu công khai trong build frontend.
4. Khi bật thanh toán trực tuyến, cấu hình Return URL và IPN backend HTTPS theo [VNPAY_SETUP.md](VNPAY_SETUP.md).

```powershell
npm.cmd run smoke -- https://your-store.vercel.app
```

Smoke xác nhận deep link, bundle, API JSON cho catalog/health, quyền phiên khách và phản hồi API 404. Sau đó kiểm tra trình duyệt trên staging với một tài khoản khách và một tài khoản quản trị. Xác nhận cookie bảo mật, quy trình COD, reset mật khẩu, upload Cloudinary và VNPAY Sandbox.

## Vận hành và phục hồi

- Sao lưu định kỳ và trước migration. Dùng backup của nhà cung cấp hoặc cấu hình hai service libpq chỉ định nguồn và đích khác nhau. Lưu tệp dump mã hóa, giới hạn người truy cập và thử phục hồi vào một database mới. [PostgreSQL pg_dump](https://www.postgresql.org/docs/16/app-pgdump.html) · [PostgreSQL pg_restore](https://www.postgresql.org/docs/16/app-pgrestore.html)

```text
pg_dump --dbname=service=smashzone_source --format=custom --file=smashzone.dump
pg_restore --dbname=service=smashzone_restore_check --no-owner --no-acl --exit-on-error smashzone.dump
```

- Sau phục hồi, kiểm tra trạng thái migration, số đơn và dòng đơn, tồn SKU, khoản thanh toán được áp dụng và smoke trên API kết nối DB phục hồi. Nếu cần lùi ứng dụng, kiểm tra tương thích schema rồi lùi phiên bản app. Giữ lịch sử migration.
- Theo dõi lỗi 5xx và trạng thái readiness. Đối chiếu báo cáo thu COD với đơn giao thành công. Đối chiếu mã đơn, mã giao dịch, số tiền và thời điểm VNPAY với merchant portal. Xử lý giao dịch chuyển tới sau khi hủy và khoản thu trùng theo quy trình hoàn tiền.
- Chạy `npm run images:prune -w server` để xem danh sách ảnh đủ điều kiện. Khi đã xác nhận đúng môi trường và bucket, chạy `npm run images:prune -w server -- --apply`. Tác vụ chỉ xét ảnh được đăng ký qua upload của phiên bản này, đã quá 48 giờ và không tham chiếu ở sản phẩm, danh mục, thương hiệu hoặc banner. Hẹn lịch chạy bằng công cụ vận hành của môi trường.
