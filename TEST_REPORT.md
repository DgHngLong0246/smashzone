# Báo cáo kiểm thử SmashZone

Ngày 24/11/2026. Kiểm thử cục bộ chạy trên Windows, Node 26.13.0, npm 11.20.0 và Prisma 6.19.3. CI của repo cấu hình Node 22 và PostgreSQL 17.

## Lệnh và môi trường

| Kiểm tra | Kết quả | Phạm vi |
|---|---|---|
| Cài đặt đối chiếu lockfile | Đạt | `npm install --package-lock-only --ignore-scripts --offline --no-audit` thành công với cache và giữ lockfile. |
| `npm run lint` | Đạt | Script kiểm tra cú pháp nguồn server, seed, test, script và module dùng chung. Build Vite biên dịch frontend JSX. |
| `npm run db:validate -w server` | Đạt | Schema hợp lệ với URL loopback dành cho kiểm tra tĩnh. |
| `prisma generate` | Đạt ở thư mục QA | Sinh client được khi xuất ra thư mục QA riêng. Ở thư mục client mặc định, Windows báo EPERM khi thay DLL đang được sử dụng. |
| Kiểm thử API | 3 ca trong 2 nhóm đạt | Chạy `server/test/api.test.js` và `server/test/shopping.test.js` qua Express và Prisma, mỗi nhóm có PostgreSQL nhúng PGlite qua socket loopback riêng. Migration deploy áp đủ 11 migration. |
| Nâng cấp dữ liệu và phục hồi | Đạt trên DB nhúng | Thêm đơn COD và dòng đơn theo schema cũ, áp 8 migration mới, xuất rồi nạp snapshot PGlite vào instance khác. Mã, giá đã mua, tồn và chuyển danh mục cho sản phẩm quấn cán vẫn đúng. |
| `npm run build` | Đạt | Hai cảnh báo chú thích PURE từ Zod trong Rollup. Bản build vẫn hoàn thành. |
| Smoke Vite preview và API | Đạt | HTTP deep link, tải bundle, catalog JSON, liveness, readiness, API 401 cho khách và JSON 404. Seed riêng đạt 21 sản phẩm, 8 danh mục và 5 thương hiệu. Ảnh Phụ kiện trả JPEG qua Vite. |
| Cấu hình Vercel | Đạt khi tải cấu hình cục bộ | Kiểm tra origin mẫu và thứ tự rewrite API/SPA. Triển khai Vercel/Render chưa được chạy. |
| `npm audit` | Đạt · 0 lỗ hổng được báo | Lần đầu registry báo hai advisory mức cao qua `@prisma/config`. Override có phạm vi thay `deepmerge-ts` thành 8.0.2 và `effect` thành 3.22.1. Giữ Prisma 6.19.3, sinh client và chạy lại migration/test. [DeepmergeTS advisory](https://github.com/RebeccaStevens/deepmerge-ts/security/advisories/GHSA-ggr8-5vv4-36mx) · [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw) |
| PostgreSQL cấu hình hiện tại | Chưa kết nối được | Đã thử truy vấn đọc `SELECT 1`; Prisma báo lỗi khởi tạo kết nối. Mọi migration và dữ liệu kiểm thử dùng DB nhúng riêng. |

## Kịch bản kiểm thử API đã chạy

| Nhóm | Bằng chứng |
|---|---|
| Tài khoản và phân quyền | Đăng ký, đăng nhập, đổi mật khẩu, reset token một lần, logout, thu hồi phiên, chặn user thường ở API admin, chặn sửa giỏ/xem/hủy đơn của người khác và kiểm tra CSRF. |
| Catalog | Thêm sản phẩm và danh mục, tìm tên, lọc tồn, lọc thuộc tính vợt kết hợp, lấy khuyến mãi, ẩn sản phẩm hay danh mục và vẫn đọc được danh mục ẩn phía admin. |
| Giỏ, đặt đơn và tồn | Merge khách gửi lặp, chọn từng dòng, Mua ngay một phần số lượng, giá backend từ DB, từ chối giá do client gửi, snapshot, xung đột mua SKU cuối, idempotency gửi lặp và dùng lại khóa khác payload, hủy và hoàn tồn một lần. PGlite dùng pool một kết nối ở kiểm thử này. |
| Đơn và quản trị | Tìm mã đơn, xác nhận, chuyển giao, hoàn thành, hủy đúng trạng thái và xác minh số tiền trong dashboard. |
| VNPAY | Payload số tiền lấy từ giá SKU, chặn xác nhận đơn chưa thu, Return URL chỉ điều hướng, IPN sai chữ ký/số tiền bị từ chối, IPN lặp, hủy thử lại, hết hạn hoàn tồn, thanh toán đến sau khi đã hủy, yêu cầu và ghi nhận hoàn tiền lặp an toàn. Test QueryDr xác minh checksum phản hồi và từ chối nội dung bị sửa. Callback và phản hồi cổng trong kiểm thử dùng khóa QA. |
| Tiện ích và dịch vụ | Yêu thích không trùng, địa chỉ mặc định và quyền chủ sở hữu, snapshot giao hàng, ưu đãi hết hạn/hết lượt, phụ phí và khoảng căng dây, tồn combo dùng chung linh kiện, hoàn combo theo snapshot kể cả sau khi sửa cấu hình. |
| Review, banner và ảnh | Chặn review trước khi nhận hàng, duyệt và tính trung bình, bật/tắt banner và chế độ xem trước dọn ảnh giữ lại ảnh còn tham chiếu. |

## Hiệu năng và nghiệm thu còn lại

- Build trước nâng cấp có JS entry 115,84 kB gzip và CSS 6,44 kB gzip. Build nâng cấp có JS entry 117,33 kB gzip và CSS 7,56 kB gzip. Các trang tính năng tải riêng theo route. Ảnh Phụ kiện đã nén khoảng 39 kB và danh sách API lấy một ảnh mỗi sản phẩm.
- Cần chạy trình duyệt tại 360, 768 và 1280 px để xác minh overflow, tương tác bộ lọc, bàn phím và focus. Chưa đo LCP hay tải ảnh CDN ở trình duyệt.
- Cần chạy bộ API trên PostgreSQL 17 nhiều kết nối qua CI hoặc staging để xác minh tranh tồn thực tế và diễn tập phục hồi bằng công cụ PostgreSQL của môi trường đích.
- Cần VNPAY Sandbox, IPN HTTPS, URL Vercel/Render, SMTP và Cloudinary để kiểm tra kết quả giao dịch, QueryDr, email reset, upload thật và dọn ảnh ở staging. [Hướng dẫn VNPAY Sandbox](VNPAY_SETUP.md) · [Hướng dẫn triển khai](DEPLOYMENT_GUIDE.md)
