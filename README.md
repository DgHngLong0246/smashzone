# SmashZone – Badminton Store

SmashZone có cửa hàng theo danh mục, lọc thông số cầu lông, giỏ hàng chọn từng dòng, đặt COD và tích hợp VNPAY. Xem [tiến độ triển khai](IMPLEMENTATION_PROGRESS.md), [kết quả kiểm thử](TEST_REPORT.md), [cấu hình VNPAY Sandbox](VNPAY_SETUP.md) và [hướng dẫn triển khai](DEPLOYMENT_GUIDE.md).

## Kiến trúc

React quản lý giao diện và điều hướng. Express cung cấp REST API dưới `/api` và thực thi xác thực, phân quyền, giá và tồn kho. Prisma kết nối PostgreSQL. Cloudinary lưu tệp ảnh, PostgreSQL lưu URL, mã ảnh, giao dịch và dữ liệu nghiệp vụ. Trong môi trường phát triển, Vite chuyển tiếp `/api` đến Express.

```text
smashzone/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/{common,layout,products,cart}/
│   │   ├── pages/{public,auth,user,admin}/
│   │   ├── contexts/
│   │   ├── hooks/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── prisma/{schema.prisma,seed.js,migrations/}
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── validators/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   └── package.json
└── package.json
```

Cây trên là cấu trúc dự kiến. Phase 1 tạo các thư mục đã có mã nguồn.

## Thiết kế PostgreSQL

| Model | Trường và quan hệ chính |
| --- | --- |
| User | id, name, email unique, passwordHash, phone, role, isActive, createdAt, updatedAt |
| Category | id, name, slug unique, description |
| Brand | id, name, slug unique, logoUrl |
| Product | id, name, slug unique, description, price, originalPrice, stock, specifications, categoryId, brandId, isActive, createdAt, updatedAt |
| ProductVariant | id, productId, sku unique, options, stock, isActive |
| ProductImage | id, productId, imageUrl, publicId, sortOrder |
| Cart | id, userId unique, createdAt |
| CartItem | id, cartId, productId, variantId tùy chọn, quantity |
| Order | id, userId, orderCode unique, recipientName, phone, shippingAddress, province, note, subtotal, shippingFee, totalAmount, status, paymentMethod, paymentStatus, createdAt, updatedAt |
| OrderItem | id, orderId, productId, variantId tùy chọn, productName, variantLabel, unitPrice, quantity, subtotal |
| PasswordResetToken | id, userId, tokenHash unique, expiresAt, usedAt |

Dùng khóa ngoại cho các quan hệ, `Decimal(14,2)` cho giá, enum cho vai trò và trạng thái. Tạo index cho sản phẩm theo danh mục, thương hiệu và thời gian tạo, đơn theo người dùng và thời gian tạo, đơn theo trạng thái, và ảnh theo sản phẩm và thứ tự. Migration sẽ đặt unique index riêng cho dòng giỏ có và không có biến thể để xử lý đúng giá trị NULL của PostgreSQL.

Checkout sẽ dùng transaction để đọc giá, giảm tồn với điều kiện tồn đủ, tạo đơn và xóa các dòng đã mua. Đơn hàng lưu tên, biến thể và giá tại thời điểm mua. Hủy đơn sẽ cập nhật trạng thái có điều kiện và hoàn tồn trong cùng transaction.

## Trang và component

| Khu vực | Trang | Component dự kiến |
| --- | --- | --- |
| Cửa hàng | `/`, `/products`, `/products/:slug`, `/categories/:slug`, `/brands`, `/about`, `/contact` | Header, Footer, SearchForm, Hero, CategoryGrid, ProductCard, ProductFilters, Pagination, ProductGallery |
| Mua hàng | `/cart`, `/checkout` | CartItem, QuantityInput, OrderSummary, CheckoutForm |
| Tài khoản | `/login`, `/register`, `/change-password`, `/account`, `/account/orders`, `/account/orders/:id`, `/account/settings` | AuthForm, ProtectedRoute, ProfileForm, OrderList, OrderStatus |
| Quản trị | `/admin`, `/admin/products`, `/admin/products/new`, `/admin/products/:id/edit`, `/admin/orders`, `/admin/users`, `/admin/categories`, `/admin/brands` | AdminRoute, AdminLayout, DashboardStats, RevenueChart, ProductForm, ImageUploader, OrderTable, UserTable |
| Dùng chung | Tất cả | Skeleton, Toast, EmptyState, ConfirmDialog |

## Kế hoạch triển khai

1. **Setup** — Tạo npm workspaces, React/Vite/Tailwind, Express, layout, routing và API health.
2. **Giao diện** — Hoàn thiện các màn hình bằng dữ liệu mẫu, Axios, Context, React Hook Form và Zod.
3. **Cơ sở dữ liệu** — Tạo Prisma schema, migration, seed 20+ sản phẩm và script khởi tạo admin từ biến môi trường.
4. **Backend** — Hoàn thiện REST API, JWT qua cookie HttpOnly, bcrypt, giới hạn đăng nhập, kiểm tra CSRF, Multer và Cloudinary.
5. **Tích hợp** — Kết nối API thật, đồng bộ giỏ, checkout COD, bảo vệ trang tài khoản và quản trị.
6. **Kiểm thử và triển khai** — Kiểm thử auth, đơn hàng và tồn kho trên PostgreSQL. Triển khai Vercel, Render và Neon, rồi kiểm tra luồng mua hàng trên môi trường triển khai.

## Chạy trong VS Code

Dùng Node.js 22.12 trở lên. Mở terminal tại thư mục chứa README rồi chạy:

```powershell
npm install
npm run dev
```

- Giao diện: mở URL `Local` do Vite in trong terminal. Mặc định là http://localhost:5173. Nếu cổng này đang bận, Vite sẽ chọn cổng trống tiếp theo.
- API trực tiếp: http://localhost:4000/api/health
- API qua Vite: thêm `/api/health` vào URL `Local` của Vite.

`npm run build` tạo bản dựng frontend tại `client/dist`. Dự án chạy với cấu hình mặc định. Nếu cần đổi cổng API, sao chép `server/.env.example` thành `server/.env` và cập nhật `client/.env` dựa trên mẫu tương ứng.

## Mã nguồn Phase 1

- `client/src/App.jsx` khai báo các route.
- `client/src/components/layout/StoreLayout.jsx` chứa header sticky, tìm kiếm và footer dùng chung.
- `client/src/services/api.js` là Axios client với cấu hình gửi cookie.
- `client/vite.config.js` cấu hình Tailwind và proxy API.
- `server/src/app.js` cấu hình middleware và phản hồi JSON.
- `server/src/server.js` lắng nghe cổng từ môi trường.

## Phase 2 – Giao diện mẫu ban đầu

- `client/src/pages/public/` có trang chủ, danh mục, chi tiết sản phẩm, giỏ hàng và đặt hàng COD.
- `client/src/pages/auth/`, `client/src/pages/user/` và `client/src/pages/admin/` chứa biểu mẫu tài khoản, đơn hàng và màn hình quản trị.
- `client/src/contexts/` quản lý tài khoản và giỏ hàng bằng React Context. Phase 5 chuyển các context sang dùng cookie phiên và API thật.
- Ảnh trong `client/public/images/` được tạo bằng ImageGen và dùng để minh họa nhóm sản phẩm. Dữ liệu mẫu hiện được nạp qua seed PostgreSQL của Phase 3.
- React Hook Form và Zod kiểm tra biểu mẫu đăng ký, đăng nhập, đặt hàng, hồ sơ và chỉnh sửa sản phẩm.

Phase 2 từng lưu tài khoản, sản phẩm và đơn demo dưới khóa `smashzone.phase2.v1` trong trình duyệt. Dữ liệu đó vẫn nằm ở origin cũ và cần nhập lại nếu muốn chuyển vào PostgreSQL.

## Phase 3 – Cơ sở dữ liệu

- `server/prisma/schema.prisma` định nghĩa các model, quan hệ, chỉ mục và enum. Sản phẩm đơn dùng `Product.stock`. Sản phẩm có biến thể lưu tồn kho ở từng `ProductVariant`; tồn hiển thị là tổng tồn của các biến thể đang bán.
- `server/prisma/migrations/` tạo bảng và thêm các ràng buộc SQL cho giỏ hàng, số lượng và tiền. Khóa ngoại ghép đảm bảo biến thể trên dòng giỏ hoặc dòng đơn thuộc đúng sản phẩm.
- `server/prisma/seed.js` thay danh mục bán hàng bằng 72 mặt hàng trong `server/prisma/catalog-products.txt`. Lệnh xóa sản phẩm cũ không còn tham chiếu và lưu trữ sản phẩm cũ còn tham chiếu. Chạy lại giữ các sửa đổi của admin trên mặt hàng đã nhập. Chỉ chạy lệnh thay danh mục trên cơ sở dữ liệu phát triển hoặc kiểm thử.
- `server/src/config/prisma.js` cung cấp Prisma Client dùng chung cho script và API sắp triển khai. `server/prisma/create-admin.js` tạo quản trị viên bằng bcrypt và báo lỗi nếu email đã tồn tại.

### Kết nối và migration

Tạo database `smashzone` trên PostgreSQL cục bộ hoặc dùng database phát triển riêng trên Neon. Sao chép file cấu hình mẫu nếu chưa có `server/.env`:

```powershell
if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
```

Điền `DATABASE_URL` trong `server/.env`, theo dạng `postgresql://USER:PASSWORD@localhost:5432/smashzone?schema=public` cho PostgreSQL cục bộ. Với Neon, sao chép chuỗi kết nối từ **Connect** và giữ tham số SSL trong URL. Xem [hướng dẫn kết nối Prisma của Neon](https://neon.com/blog/better-postgres-with-prisma-experience).

Từ thư mục gốc dự án, chạy:

```powershell
npm install
npm run db:validate -w server
npm run db:generate -w server
npm run db:migrate -w server
npm run db:seed -w server
npm run db:status -w server
```

`db:migrate` áp dụng migration đã lưu. Khi thay đổi schema trong môi trường phát triển, chạy `npm run db:migrate:dev -w server -- --name ten_thay_doi` để tạo migration mới. Prisma có thể cần quyền tạo shadow database khi chạy lệnh này. Xem [tài liệu Prisma Migrate](https://docs.prisma.io/docs/orm/v6/prisma-migrate/getting-started).

### Tạo tài khoản quản trị

Điền `ADMIN_NAME` và `ADMIN_EMAIL` trong `server/.env`. Từ PowerShell, nhập mật khẩu bằng lời nhắc ẩn:

```powershell
$smashzoneAdminSecret = Read-Host 'Mật khẩu admin' -AsSecureString
try {
  $env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $smashzoneAdminSecret).Password
  npm run db:admin -w server
} finally {
  Remove-Item Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
  $smashzoneAdminSecret.Dispose()
}
```

Mật khẩu cần ít nhất 12 ký tự và tối đa 72 byte UTF-8. Lệnh tạo admin chỉ thêm tài khoản mới. Sau khi tạo thành công, dùng email và mật khẩu đó tại `/login`.

## Phase 4 – REST API

Các route nằm trong `server/src/routes/`. `server/src/validators/` kiểm tra dữ liệu đầu vào bằng Zod. `server/src/services/` chứa nghiệp vụ phiên đăng nhập, danh mục, giỏ và đơn hàng. Migration Phase 4 bổ sung bảng phiên, thời điểm giao hàng và số lượng đã bán.

| Nhóm | Endpoint dưới `/api` |
| --- | --- |
| Xác thực | `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/change-password`; `GET /auth/me`, `PATCH /auth/me`, `PATCH /auth/change-email`, `PATCH /auth/change-password` |
| Danh mục công khai | `GET /products`, `/products/:slug`, `/categories`, `/categories/:slug/facets`, `/brands` |
| Giỏ hàng | `GET /cart`, `POST /cart/items`, `POST /cart/merge`, `PATCH` và `DELETE /cart/items/:id` |
| Đơn của tài khoản | `POST /orders`, `GET /orders/my-orders`, `GET /orders/:id`, `GET /orders/recover/:key`, `PATCH /orders/:id/cancel` |
| VNPAY | `GET /payments/methods`, `POST /payments/vnpay/:id/create`, `GET /payments/vnpay/return`, `GET /payments/vnpay/ipn` |
| Tiện ích | `/shopping/addresses`, `/shopping/wishlist`, `/shopping/reviews/:productId`, `/shopping/banners`, `POST /shopping/coupon-preview` |
| Quản trị danh mục | `POST /products`, `/categories`, `/brands`; `PATCH` và `DELETE` với `/:id`; `GET /admin/products` và `/admin/products/:id` |
| Quản trị cửa hàng | `GET /admin/dashboard`, `/admin/orders`, `/admin/orders/:id`, `/admin/users`, `/admin/users/:id`; `PATCH /admin/orders/:id/status`, `/admin/users/:id/status`; `POST /admin/uploads/images` |

- Thành công trả `{ success: true, data }`. Các danh sách phân trang có thêm `meta`; dùng `page` và `limit`. Giá và tổng tiền trả về dạng chuỗi để giữ độ chính xác Decimal.
- Sau đăng nhập, giữ cookie HttpOnly bằng `withCredentials: true` hoặc cookie jar. Gửi header `X-SmashZone-Request: 1` trên mọi yêu cầu thay đổi dữ liệu, kể cả đăng nhập và đăng xuất. Production kiểm tra origin theo `CLIENT_URL`.
- Danh sách sản phẩm nhận `q`, `category`, `brand`, `min`, `max`, `stock`, `sort`, `promo`, `bundle` và `attrs`. Lấy khóa và giá trị bộ lọc kỹ thuật từ endpoint facets. `attrs` lưu cặp khóa–giá trị dưới dạng query string bên trong tham số.
- Gửi `{ productId, variantId, quantity }` để thêm hàng. Checkout nhận thông tin giao hàng, `idempotencyKey` dạng UUID, phương thức COD hoặc VNPAY và `itemIds` để đặt từng dòng. Backend tính lại giá và tồn trong transaction. Đơn lưu tên, giá, SKU và tùy chọn lúc mua.
- Đơn đi qua `PENDING → CONFIRMED → SHIPPING → DELIVERED`. Có thể hủy trước khi giao và kho được hoàn một lần trong cùng transaction. Khi giao xong, đơn COD chuyển sang `PAID`.
- Upload dùng `multipart/form-data`, trường `images`, tối đa 8 ảnh JPEG, PNG hoặc WebP, mỗi ảnh tối đa 5 MiB. Dùng các cặp `imageUrl` và `publicId` trả về khi tạo hoặc cập nhật sản phẩm.

### Chạy và kiểm thử Phase 4

Cập nhật `server/.env` dựa trên mẫu. Cần `DATABASE_URL` và `JWT_SECRET` ngẫu nhiên dài ít nhất 32 byte. Đổi mật khẩu yêu cầu email và mật khẩu hiện tại, không cần cấu hình gửi thư. Với frontend và API chạy trên hai site khác nhau qua HTTPS, đặt `COOKIE_CROSS_SITE=true` và khai báo origin frontend chính xác trong `CLIENT_URL`. Trình duyệt có thể chặn cookie bên thứ ba, nên triển khai cùng site hoặc qua proxy cùng origin khi khả thi.

```powershell
npm install
npm run db:generate -w server
npm run db:migrate -w server
npm run dev
```

Trên Windows, nếu Prisma báo `EPERM` khi sinh client, dừng tiến trình dev đang dùng Prisma rồi chạy lại lệnh. Dùng `GET /api/health` để kiểm tra Express và `GET /api/products` để kiểm tra truy vấn PostgreSQL.

Để chạy kiểm thử tích hợp, đặt `TEST_DATABASE_URL` trỏ tới PostgreSQL thử nghiệm với quyền tạo schema rồi chạy `npm test -w server`. Bộ kiểm thử tạo schema riêng, áp dụng migration và dọn schema sau khi chạy. Nó kiểm tra phiên đăng nhập, CSRF, phân quyền, CRUD sản phẩm, giỏ, checkout cạnh tranh và hoàn tồn.

## Phase 5 – Kết nối React với API thật

`client/src/services/api.js` cấu hình Axios gửi cookie và header CSRF. `client/src/hooks/useResource.js` tải dữ liệu theo trang, hủy yêu cầu cũ khi người dùng đổi bộ lọc và cung cấp thao tác thử lại. React Context đọc phiên từ `/auth/me`; quyền quản trị được kiểm tra lại tại API.

Mở terminal tại thư mục gốc. Dừng các phiên dev đang chạy trước khi sinh Prisma Client trên Windows. Cần có `DATABASE_URL` và `JWT_SECRET` trong `server/.env`.

```powershell
npm install
npm run db:generate -w server
npm run db:migrate -w server
npm run dev
```

1. Mở URL **Local** do Vite in ra. Đăng nhập bằng email và mật khẩu đã tạo theo mục **Tạo tài khoản quản trị**. Tài khoản admin được đưa đến `/admin`.
2. Mở **Quản trị → Sản phẩm → Thêm sản phẩm**, nhập thông tin và bấm **Lưu sản phẩm**. Thông số dùng mỗi dòng `Tên = Giá trị`. Sản phẩm, giá, tồn kho và biến thể được lưu trong PostgreSQL và vẫn hiện sau khi tải lại hoặc khởi động lại.
3. Đăng xuất, chọn sản phẩm và thêm vào giỏ. Sau khi đăng nhập hoặc đăng ký, giỏ khách được đồng bộ vào giỏ tài khoản. Migration Phase 5 lưu mã đồng bộ để một lần gửi lại cùng giỏ khách không cộng số lượng hai lần.
4. Đặt đơn COD bằng thông tin mẫu trên database thử nghiệm, kiểm tra trạng thái trong **Tài khoản → Đơn hàng**, rồi vào quản trị để cập nhật đơn.

Upload ảnh qua file dùng cấu hình Cloudinary. Có thể nhập URL ảnh HTTPS trực tiếp khi chỉnh sửa sản phẩm.

## Phase 6 – Kiểm thử và triển khai

Trong **Quản trị → Đơn hàng**, admin có thể bấm **Xác nhận đơn** ngay trên dòng có trạng thái **Chờ xác nhận** hoặc trong chi tiết đơn. Khách đặt đơn COD và có thể xem trạng thái trong **Tài khoản → Đơn hàng**. API chỉ cho admin chuyển sang **Đã xác nhận**. Đơn đã xác nhận chuyển tiếp sang **Đang giao**, sau đó **Đã giao**.

### GitHub

Đưa mã nguồn lên repo GitHub của bạn. Giữ các tệp `.env` và `.env.*` chứa thông tin riêng trên máy hoặc trong phần biến môi trường của dịch vụ. Đổi mật khẩu Neon hoặc admin nếu đã chia sẻ trước đó. Repo có workflow `.github/workflows/ci.yml` chạy kiểm thử API với PostgreSQL 17 và build frontend.

### Render

Tạo **Blueprint** từ repo ở thư mục gốc. `render.yaml` khai báo dịch vụ Node.js, sinh Prisma Client, kiểm tra lịch sử migration và readiness. Cung cấp `DATABASE_URL` của Neon và `CLIENT_URL` là origin HTTPS chính thức của Vercel. Render tự tạo `JWT_SECRET`. Áp dụng migration đang chờ trên database đích bằng `npm run db:migrate -w server` trước khi triển khai bản thay đổi schema. Lệnh seed thay danh mục hiện có và được dùng để nạp mẫu ở môi trường phát triển hoặc kiểm thử.

Ghi lại origin của web service, ví dụ `https://ten-api.onrender.com`. Kiểm tra `/api/health` và `/api/products?limit=1` trên origin đó. Cloudinary là cấu hình tùy chọn trên Render.

### Vercel

Import cùng repo, giữ Root Directory tại thư mục gốc và chọn Node.js 22.x. Cấu hình vercel.json chuyển tiếp /api đến backend Render hiện tại. Đặt CLIENT_URL bằng origin Vercel và COOKIE_CROSS_SITE=false trên Render.

Chạy kiểm tra sau khi cả hai dịch vụ báo deploy thành công:

```powershell
npm run smoke -- https://ten-cua-hang.vercel.app
```

Lệnh kiểm tra tải trực tiếp route SPA, asset JavaScript, API qua proxy, danh mục và phiên khách. Trên môi trường thử nghiệm, đăng nhập admin, tạo một sản phẩm, đặt đơn COD bằng tài khoản khách, xác nhận đơn ở trang quản trị rồi kiểm tra trạng thái và tồn kho sau khi tải lại. Kiểm tra tải ảnh nếu bật Cloudinary.

Tài liệu nền tảng [Vercel](https://vercel.com/docs/routing/rewrites) và [Render](https://render.com/docs/blueprint-spec).

## Quy trình sau khi nâng cấp

### Chuyển khoản VietQR

Lưu ảnh QR gốc thành `client/public/images/vietqr.png` để thử cục bộ. Trên Render, đặt `VIETQR_IMAGE_URL` bằng URL HTTPS cố định của ảnh gốc. Dùng URL mới nếu đổi tài khoản nhận để các đơn cũ giữ đúng ảnh. Checkout hiển thị phương thức này khi có ảnh cấu hình.

Sau khi đặt đơn, khách thấy mã QR, số tiền và mã đơn dùng làm nội dung chuyển khoản. Trong chi tiết đơn quản trị, đối chiếu sao kê rồi nhập mã giao dịch ngân hàng và bấm **Xác nhận đã nhận tiền**. Đơn đã nhận tiền cần liên hệ cửa hàng để xử lý hoàn tiền.

- Chạy `npm ci`, cấu hình `server/.env` và `client/.env` từ các mẫu. Dùng `npm run db:validate -w server` và `npm run db:generate -w server` để chuẩn bị Prisma Client. Trên Windows, dùng `npm.cmd` khi PowerShell chặn `npm.ps1`.
- Với DB phát triển hoặc staging, chạy `npm run db:status -w server` rồi `npm run db:migrate -w server` sau khi đã kiểm tra đích kết nối. Seed dùng cho dữ liệu trình diễn. Tạo tài khoản quản trị bằng lệnh đã mô tả ở phần PostgreSQL.
- Chạy `npm run dev` để phát triển và `npm run lint`, `npm test`, `npm run build`, `npm audit` để kiểm tra. Đưa `TEST_DATABASE_URL` của DB riêng vào biến môi trường tiến trình trước khi chạy test. Bộ test tạo rồi dọn schema có tên ngẫu nhiên.
- Điền thông tin đã xác nhận của cửa hàng qua nhóm `VITE_STORE_*` và `VITE_POLICY_*`. Các trang chính sách hiển thị thông báo chờ xác nhận khi nội dung còn trống.
- Quản trị truy cập **Sản phẩm** để tạo SKU, giá riêng, quy tắc căng dây hoặc combo. Danh mục công khai dùng ảnh và trạng thái hiển thị được lưu trong DB. Bộ lọc kỹ thuật lấy giá trị từ thông số và SKU hiện có.
- Lệnh `npm run images:prune -w server` liệt kê ảnh upload đã quá 48 giờ và đủ điều kiện. Chế độ áp dụng được mô tả trong [hướng dẫn triển khai](DEPLOYMENT_GUIDE.md).

## Tối ưu hiệu năng và giao diện

Xem [kiểm toán](PERFORMANCE_AUDIT.md), [kết quả build](PERFORMANCE_REPORT.md), [thay đổi giao diện](UI_UX_CHANGELOG.md), [báo cáo thử tải](LOAD_TEST_REPORT.md) và [hướng dẫn mở rộng](SCALING_GUIDE.md). Các script k6 dùng biến tiến trình STAGING_URL, ALLOW_STAGING_LOAD và PRODUCT_SLUG của môi trường staging được phép.

## Dashboard và dữ liệu mô phỏng

Dùng PostgreSQL **cục bộ**, tạo database trống tên `smashzone_demo` và cấp quyền tạo schema cùng tên cho tài khoản riêng. Dùng Node.js 22.12 trở lên. Tạo `server/.env.demo` (đã được Git bỏ qua) với các giá trị riêng của bản demo.

```dotenv
DEMO_DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/smashzone_demo?schema=smashzone_demo
ADMIN_EMAIL=admin@example.test
ADMIN_PASSWORD=
JWT_SECRET=
```

Điền mật khẩu mới từ 12 ký tự, tối đa 72 byte, và JWT_SECRET ngẫu nhiên tối thiểu 32 byte. Không dùng thông tin thật, không khai báo biến thanh toán hoặc kết nối production. Chạy từ thư mục gốc.

```sh
npm ci
npm run db:generate -w server
npm run db:seed:demo
npm run db:check:demo -w server
npm run build
npm run demo
```

Mở http://127.0.0.1:4180/admin và đăng nhập bằng tài khoản trong file demo. Frontend dùng đường dẫn API tương đối /api, hãy để trống VITE_API_URL khi build. Demo chỉ chạy trên loopback. Lệnh seed không nằm trong quy trình triển khai. Script áp dụng migration cho database demo, nhập danh mục từ repo, bổ sung ảnh cục bộ và tạo dữ liệu mẫu trong transaction. Nếu gặp lỗi sau khi nhập danh mục, dùng database demo trống khác trên một instance riêng. Chạy lại khi đã có đủ đơn mẫu sẽ giữ nguyên dữ liệu. Tài khoản mô phỏng có email example.test, đơn có tiền tố DEMO-SZ-, biến thể có SKU DEMO-. Tồn kho là số cuối kỳ sau giao dịch, tránh cộng cả tồn của biến thể và sản phẩm cha.

Kiểm tra số liệu ngay sau khi tạo bằng db:check:demo. Bản nhỏ có 180 đơn, từ 10 đến 20 đơn mỗi tháng, và 7–8 đơn vị cho mỗi sản phẩm đang bán. Nếu đã có bản cũ, dùng schema trống với `?schema=smashzone_demo_small` trong server/.env.demo để giữ riêng bản cũ. Lịch mô phỏng dùng bộ sinh cố định trong 12 tháng lịch đến ngày chạy, múi giờ Việt Nam. Đơn hoàn tiền mang trạng thái DELIVERED và thanh toán REFUNDED. Chỉ số số lượng bán trên Dashboard loại các đơn này, còn soldCount của danh mục đếm sản phẩm đã giao theo logic cửa hàng. Tổng doanh thu tuân theo cách tính của API quản trị. Giá trị theo danh mục phân bổ theo tỷ lệ giá từng dòng. Số đơn tính theo ngày tạo. So sánh doanh thu với khoảng liền trước có cùng số ngày. Tồn kho và số khách hàng luôn là ảnh chụp hiện tại.

### Bản trình bày trực tuyến

Mở `/demo` để xem báo cáo chỉ đọc. Các bộ lọc tương đối tính đến ngày cuối trong bộ mẫu. Trang này dùng bản xuất tĩnh đã ẩn thông tin khách hàng, không truy vấn API quản trị. Từ thư mục gốc, sau khi kiểm tra database demo cục bộ, chạy `node --env-file=server/.env.demo server/prisma/export-demo.js` để làm mới snapshot. Chỉ phát hành bản xuất đã kiểm tra từ dữ liệu mô phỏng. Doanh thu demo là tiền hàng sau giảm giá, loại đơn hoàn tiền và phí vận chuyển.

## Vận chuyển và thu hộ COD

Xem [kiến trúc và API](SHIPPER_COD_SYSTEM.md), [thiết lập demo và migration](HUONG_DAN_DEMO_COD.md) và [kết quả kiểm thử](BAO_CAO_KIEM_THU_COD.md). Admin giao đơn tại /admin/delivery và nhận tiền tại /admin/settlements. Shipper vào /shipper. Khách theo dõi tại /account/orders.
