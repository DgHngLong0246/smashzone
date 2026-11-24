# Kiểm toán dự án SmashZone

Ngày đánh giá 24/11/2026. Phạm vi gồm mã ứng dụng, migration, seed, kịch bản kiểm thử và cấu hình triển khai trong working tree. Các thay đổi có sẵn ở README và API client được tính vào hiện trạng đánh giá.

## A. Tổng quan

SmashZone là monorepo npm workspaces. Frontend React 19, Vite, Tailwind CSS, React Router, Axios, React Hook Form và Zod. Backend Express 5 chia thành router, middleware, validator và service. Router đảm nhiệm vai trò controller. Prisma 6 kết nối PostgreSQL. SMTP phục vụ đặt lại mật khẩu, Cloudinary phục vụ ảnh. Vite chuyển tiếp API khi phát triển. Render chạy API và Vercel phục vụ SPA.

Luồng dữ liệu chính đi từ trang React qua API client và context tới Express, rồi qua service và Prisma. Giỏ khách lưu localStorage, giỏ đăng nhập lưu PostgreSQL; merge có biên nhận theo mã yêu cầu. JWT trong cookie tham chiếu phiên có thể thu hồi trong DB. Server xác định giá và tồn kho khi đặt đơn.

Điểm mạnh là có đường đi dữ liệu thật cho phần lớn luồng COD, giao dịch tồn kho, ràng buộc SQL và phân quyền tại API. Điểm yếu chính là cấu hình triển khai cần nối API, thiếu định danh cho lần đặt hàng và chất lượng dữ liệu mẫu chưa đủ để bán. Dự án đủ nền tảng để dựng bản demo COD. Cần vượt qua kiểm thử tích hợp trên PostgreSQL riêng và smoke staging trước khi nghiệm thu.

## B. Bảng chức năng

COMPLETE có bằng chứng chạy trong đợt audit. UNVERIFIED có đường nối mã nguồn và còn thiếu kiểm thử thực tế. PARTIAL có phần triển khai và thiếu một phần nghiệp vụ. BUG có hành vi sai xác định được từ mã. MOCK dùng placeholder hoặc dữ liệu minh họa ở chức năng được nêu. MISSING chưa tìm thấy triển khai.

### Khách hàng

| Chức năng | Trạng thái | Vấn đề hoặc bằng chứng | Ưu tiên | File liên quan |
|---|---|---|---|---|
| Banner và slider | PARTIAL | Hero và banner giao hàng là nội dung tĩnh; chưa có slider | P3 | client/src/pages/public/Home.jsx |
| Danh mục và phân loại | UNVERIFIED | API danh mục và route theo slug; seed có vợt, giày, quần áo, cầu, túi, dây, phụ kiện | P1 | Home.jsx, Catalog.jsx, server/prisma/seed-data.js |
| Mới và bán chạy | UNVERIFIED | Hai danh sách gọi API theo createdAt và soldCount; soldCount tăng khi giao thành công | P2 | Home.jsx, services/catalog.js, services/orders.js |
| Sản phẩm nổi bật và đang giảm giá | MISSING | Chưa có bộ sản phẩm nổi bật và danh sách lọc theo giá gốc lớn hơn giá bán; thẻ có badge giảm | P2 | Home.jsx, ProductCard.jsx, validators/catalog.js |
| Thương hiệu nổi bật | PARTIAL | Lấy năm thương hiệu đầu theo tên; thiếu tiêu chí chọn nổi bật | P3 | Home.jsx, routes/catalog.js |
| Tìm theo tên, lọc danh mục/thương hiệu/giá/tồn, sort, phân trang, rỗng | UNVERIFIED | Catalog gửi query, API có phân trang và thứ tự ổn định; giao diện có empty state | P1 | Catalog.jsx, services/catalog.js, utils/http.js |
| Lọc theo thông số | MISSING | Validator và truy vấn chưa nhận thuộc tính kỹ thuật | P2 | validators/catalog.js, services/catalog.js |
| Chi tiết, ảnh, mô tả, giá, thông số và liên quan | UNVERIFIED | Gallery, giá gốc, JSON thông số, truy vấn cùng danh mục; seed dùng ảnh theo nhóm và mô tả mẫu | P1 | ProductDetail.jsx, ProductCard.jsx, prisma/seed.js |
| Biến thể, tồn, thêm giỏ, mua ngay | UNVERIFIED | Chọn tổ hợp SKU bằng select, tồn theo SKU; mua ngay thêm vào giỏ rồi mở checkout của cả giỏ | P1 | ProductDetail.jsx, CartContext.jsx, services/cart.js |
| Đánh giá, bình luận, yêu thích | MISSING | Thiếu UI, API và mô hình lưu | P2 | App.jsx, app.js, schema.prisma |
| Giỏ khách và giỏ đăng nhập | UNVERIFIED | Thêm, chỉnh số lượng và xóa; giỏ khách dựa vào snapshot, server so tồn khi merge và checkout | P1 | Cart.jsx, CartContext.jsx, guestCart.js, routes/cart.js |
| Tổng tiền, phí giao và địa chỉ | UNVERIFIED | Server dùng Decimal; 30.000 ₫ dưới 1 triệu, miễn phí từ 1 triệu; địa chỉ nhập theo đơn | P1 | Checkout.jsx, services/cart.js, validators/checkout.js |
| Thanh toán và xác nhận đặt hàng | PARTIAL | COD duy nhất, thành công chuyển sang chi tiết đơn; chưa có thanh toán trực tuyến | P1 | Checkout.jsx, routes/orders.js, schema.prisma |
| Thất bại và gửi lại đơn | PARTIAL | Có lỗi 409 và khóa submit trong UI; chưa trả lại đơn đã tạo khi gửi lại cùng yêu cầu sau mất phản hồi | P1 | Checkout.jsx, CartContext.jsx, services/orders.js |
| Mã giảm giá | MISSING | Thiếu nhập mã, kiểm tra điều kiện và snapshot giảm giá | P2 | Checkout.jsx, services/orders.js, schema.prisma |
| Đăng ký, đăng nhập, đăng xuất, hồ sơ, đổi mật khẩu | UNVERIFIED | UI và API có kết nối, kiểm tra phiên ở server | P1 | AuthPage.jsx, Account.jsx, AuthContext.jsx, routes/auth.js |
| Quên và đặt lại mật khẩu | UNVERIFIED | UI, token băm, thời hạn và thu hồi phiên; gửi email phụ thuộc SMTP | P2 | PasswordReset.jsx, routes/auth.js, services/email.js |
| Sổ địa chỉ | MISSING | Hồ sơ có tên/số điện thoại, đơn lưu địa chỉ giao | P2 | Account.jsx, schema.prisma |
| Lịch sử, theo dõi và hủy | UNVERIFIED | API theo chủ sở hữu; khách có thể hủy PENDING và CONFIRMED; chưa có timeline hay tracking của hãng giao | P1 | Orders.jsx, routes/orders.js, services/orders.js |

### Quản trị

| Chức năng | Trạng thái | Vấn đề hoặc bằng chứng | Ưu tiên | File liên quan |
|---|---|---|---|---|
| Tổng doanh thu, đơn, khách, sản phẩm và biểu đồ | PARTIAL | Tổng doanh thu gồm phí giao của đơn DELIVERED; tổng user gồm cả ADMIN; sản phẩm đếm mục đang hiện; biểu đồ cố định sáu tháng | P2 | routes/admin.js, Dashboard.jsx |
| Tồn thấp và bán chạy | PARTIAL | Có cảnh báo tồn ≤5, hiển thị tối đa 10 mục; thiếu bảng bán chạy ở dashboard dù đã lưu soldCount | P2 | routes/admin.js, Dashboard.jsx |
| Sản phẩm, giá, tồn, hiển thị | UNVERIFIED | Thêm/sửa, DELETE chuyển ẩn, PATCH hiện lại; có tìm theo tên, lọc danh mục và trạng thái | P1 | ProductEditor.jsx, ManageProducts.jsx, routes/catalog.js |
| Danh mục và thương hiệu | UNVERIFIED | Có CRUD; chặn xóa mục còn sản phẩm tham chiếu | P1 | ManageRecords.jsx, routes/catalog.js |
| Biến thể | PARTIAL | Giữ SKU cũ bằng cách vô hiệu hóa; chặn chuyển sản phẩm tồn chung có sẵn sang tồn theo biến thể; thuộc tính nhập tự do | P2 | ProductEditor.jsx, services/catalog.js |
| Quản lý ảnh | PARTIAL | Nhập URL hoặc upload Cloudinary; ảnh upload bỏ dở hoặc bị gỡ khỏi sản phẩm có thể còn trên Cloudinary | P2 | ProductEditor.jsx, routes/uploads.js, services/catalog.js |
| Xem và lọc đơn | PARTIAL | Danh sách, chi tiết, lọc trạng thái; thiếu tìm mã đơn/tên người nhận | P1 | ManageOrders.jsx, Orders.jsx, routes/orders.js |
| Xác nhận, vận chuyển, hủy và hoàn tồn | UNVERIFIED | Chuyển trạng thái có điều kiện; hủy trong PENDING/CONFIRMED trả tồn trong giao dịch | P1 | Orders.jsx, services/orders.js, utils/transaction.js |
| Trạng thái thanh toán | PARTIAL | DELIVERED tự đặt PAID; thiếu đối soát COD và luồng ghi nhận thanh toán độc lập | P2 | services/orders.js, schema.prisma |
| Tài khoản và phân quyền | UNVERIFIED | Danh sách, tìm, khóa/mở; kiểm tra ADMIN ở API; khởi tạo admin qua script, chưa có UI đổi vai trò | P1 | ManageUsers.jsx, routes/admin.js, middleware/auth.js, prisma/create-admin.js |
| Coupon, đánh giá, banner, nội dung | MISSING | Chưa có CRUD quản trị; trang liên hệ đang dùng placeholder | P2 | App.jsx, InfoPages.jsx, routes/admin.js |
| Báo cáo doanh thu | PARTIAL | Có số tổng và biểu đồ; thiếu khoảng ngày tùy chọn, tách phí giao và xuất báo cáo | P2 | Dashboard.jsx, routes/admin.js |

### Nghiệp vụ cầu lông

| Chức năng | Trạng thái | Hiện trạng và giá trị | Ưu tiên | File liên quan |
|---|---|---|---|---|
| 3U/4U/5U và kích cỡ giày/quần áo | PARTIAL | SKU chọn được trọng lượng/kích cỡ; seed có ví dụ 3U/4U, thiếu lọc có cấu trúc và dữ liệu chuẩn đủ dải; chọn size là nghiệp vụ cốt lõi | P1 | seed-data.js, seed.js, ProductDetail.jsx |
| Độ cứng, điểm cân bằng, mức căng, lối chơi, trình độ | MISSING | Có chỗ hiển thị JSON thông số; năm tiêu chí chưa lọc được. Ưu tiên trọng lượng, độ cứng và lối chơi để tăng giá trị đồ án | P2 | ProductDetail.jsx, validators/catalog.js |
| Màu sắc và cỡ cán | PARTIAL | Tổ hợp SKU hỗ trợ qua JSON nhập tự do, chưa có trường chuẩn hóa riêng | P2 | schema.prisma, ProductEditor.jsx |
| So sánh thông số | MISSING | Phù hợp làm điểm nhấn sau khi chuẩn hóa dữ liệu | P2 | Catalog.jsx, ProductDetail.jsx |
| Dịch vụ căng dây, chọn loại dây/mức căng | MISSING | Cần tùy chọn, tính phụ phí, giới hạn theo vợt và snapshot đơn | P3 | ProductDetail.jsx, services/orders.js |
| Gợi ý theo ngân sách | PARTIAL | Lọc giá đáp ứng tra cứu theo ngân sách; chưa có gợi ý theo nhu cầu/trình độ | P3 | Catalog.jsx, services/catalog.js |
| Combo vợt/dây/quấn cán/phụ kiện | MISSING | Cần quy tắc giá và tồn theo thành phần | P3 | schema.prisma, services/orders.js |
| Chính sách bảo hành | MISSING | Cần trang chính sách trước khi bán thật; theo dõi yêu cầu bảo hành có thể làm sau | P2 | InfoPages.jsx, App.jsx |

## C. Kiến trúc, API, Database, chất lượng và ưu tiên

### Backend và hợp đồng API

| Phần | Đánh giá |
|---|---|
| Tổ chức | server/src/app.js lắp middleware và router. routes giữ xử lý HTTP, services giữ nghiệp vụ, validators dùng Zod. Dashboard và một số thao tác admin truy vấn Prisma trong router, phù hợp quy mô hiện tại. |
| API và HTTP | Có endpoint auth, products/categories/brands, cart, orders, admin, upload. utils/http.js chuẩn hóa kết quả và pagination; errors.js xử lý 400/404/409/413/503/500; tạo tài nguyên trả 201. |
| Nhất quán | Axios dùng envelope success/data/meta; form hiểu lỗi Zod theo field. Ghi sản phẩm thực hiện ở /api/products, đọc quản trị qua /api/admin/products. Các endpoint ghi danh mục/thương hiệu và sản phẩm áp dụng authenticate và adminOnly. |
| Đặt hàng | services/orders.js đọc giỏ thuộc user, tính lại giá, trừ tồn có điều kiện stock ≥ số lượng, tạo snapshot rồi xóa dòng giỏ trong Serializable. transaction.js retry xung đột; hủy trả tồn và kiểm tra trạng thái trong cùng giao dịch. Đây là bằng chứng thiết kế chống oversell, kết quả chạy cạnh tranh cần test DB riêng. |
| API cần bổ sung hoặc củng cố | POST /api/orders cần idempotency; GET /api/admin/orders cần tìm mã và lọc theo ngày nếu dùng vận hành; GET /api/products cần bộ lọc thông số/giảm giá; dashboard cần bán chạy và quy ước doanh thu; cần vòng đời ảnh. Sau MVP cân nhắc /addresses, /wishlist, /reviews, /coupons, /banners, /reports và API thanh toán theo nhu cầu. |
| Health và triển khai | GET /api/health trả liveness, chưa kiểm tra DB. BUG P0 có điều kiện: bản Vercel dùng cấu hình mặc định với base /api chỉ có SPA fallback. README đã hướng dẫn thêm rewrite /api trước fallback; kết quả triển khai thực tế chưa kiểm tra. Bằng chứng ở vercel.json, client/src/services/api.js và README.md § triển khai. |

### Cơ sở dữ liệu

| Thực thể | Đánh giá |
|---|---|
| User, Session, PasswordResetToken | PK riêng; email chuẩn hóa và unique; session/token quan hệ user, có chỉ mục thời hạn; admin/user ở enum; hash mật khẩu ở User. |
| Address | Chưa có sổ địa chỉ; Order giữ snapshot tên, điện thoại, địa chỉ và tỉnh. |
| Product, Category, Brand | Slug unique; FK danh mục/thương hiệu Restrict; index danh sách theo trạng thái, ngày, brand/category và soldCount. Product lưu specifications JSON. |
| ProductVariant, ProductImage | SKU unique; FK tổ hợp productId/variantId bảo đảm đúng sản phẩm ở giỏ/đơn. Ảnh có thứ tự và publicId unique khi có giá trị; xóa bản ghi DB và xóa asset Cloudinary là hai việc riêng. |
| Cart, CartItem, CartMergeReceipt | Một giỏ mỗi user; partial unique index phân biệt dòng có SKU và dòng tồn chung, tránh trùng do NULL. Merge receipt có PK tổ hợp; nên có chính sách dọn receipt cũ khi quy mô tăng. |
| Order, OrderItem | Mã đơn unique và index theo user/trạng thái/ngày. Item giữ tên, nhãn biến thể, giá, số lượng và thành tiền. FK Restrict và ẩn sản phẩm giúp bảo toàn lịch sử. |
| Payment | Method/status trên Order đủ cho COD cơ bản; thiếu giao dịch, tham chiếu cổng thanh toán, đối soát và hoàn tiền. |
| Review, Coupon, Wishlist | Chưa có schema; thêm theo roadmap, với unique theo nghiệp vụ như cặp user/product cho wishlist. |
| Inventory | Stock lưu ở Product hoặc SKU; CHECK không âm và nghiệp vụ chọn một nguồn tồn. Chưa có lịch sử điều chỉnh, lý do, người thao tác hay đa kho. |
| Tiền và toàn vẹn | Decimal(14,2), phép tính server dùng Prisma Decimal. CHECK giá, số lượng, đẳng thức tổng tiền và snapshot từng dòng. Migration SQL có ràng buộc bổ sung ngoài Prisma schema; giữ quy trình migration thay vì chỉ đồng bộ schema. |
| Seed và dữ liệu trùng | Ba migration và seed upsert theo slug với update rỗng, thuận tiện chạy demo mà giữ mục đã có. Dữ liệu có ảnh chung, mô tả chung và thông số tối giản. SKU unique nhưng tổ hợp options tự do vẫn có thể trùng về mặt nghiệp vụ. Chưa kiểm tra dữ liệu DB đang chạy. |

### UI/UX

- Nhận diện xanh lime, thẻ và form dùng CSS dùng chung. Header có tìm kiếm và biểu tượng giỏ, navigation chia public/account/admin, footer có link thông tin. CSS có breakpoint responsive và bảng dùng vùng cuộn. Chưa đo layout trên desktop, tablet và mobile bằng trình duyệt.
- Catalog giữ bộ lọc trong URL, hỗ trợ empty state và đếm kết quả. UI có skeleton, nhánh lỗi/thử lại, toast live region, validation và dialog xác nhận. Xem Catalog.jsx, components/common/UI.jsx, contexts/StoreContext.jsx và styles.css.
- Nhãn điều hướng, aria-label của nút icon và aria-pressed của thumbnail đã có. Cần kiểm tra bàn phím, focus sau dialog, thông báo lỗi form và tương phản thực tế. Trang liên hệ là MOCK; chưa phát hiện link tĩnh hỏng chỉ bằng kiểm tra router. Các luồng bấm và link sâu vẫn cần kiểm tra trình duyệt.
- Giá trị biên cần nghiệm thu gồm bộ lọc không ra kết quả, SKU hết hàng khi đổi lựa chọn, giỏ cũ khi tồn thay đổi, lỗi khi gửi đơn, redirect khách sau mua ngay và truy cập lại trang chi tiết khi refresh.

### Bảo mật và hiệu năng

- SQL injection: Prisma ORM và raw query dạng tagged template có tham số ở đường chạy chính. Không thấy ghép SQL từ dữ liệu request trong các đường chạy đã rà. SQL unsafe ở teardown test dùng tên schema sinh nội bộ. XSS: React render text và ảnh có kiểm tra URL ở validator; vẫn cần kiểm thử dữ liệu nhập và triển khai thực tế.
- Session: bcrypt, JWT kiểm thuật toán/issuer/audience, cookie HttpOnly/Secure ở production, SameSite theo cấu hình và tra phiên trong DB. CSRF yêu cầu header riêng và kiểm tra Origin khi có, với CORS allowlist. API admin kiểm quyền và API đơn lọc owner; kiểm thử runtime mới xác nhận 401 cho phiên khách. Giá đặt hàng lấy từ DB.
- Rate limit chung 120 yêu cầu theo cửa sổ trong app.js, giới hạn riêng nhóm auth nhạy cảm. Giới hạn theo instance; kiểm tra cấu hình TRUST_PROXY và hành vi HTTPS/cookie trên staging. server/.env được git ignore và không có lịch sử file trong các ref Git cục bộ đã kiểm tra.
- Upload giới hạn admin, dung lượng, số lượng, kiểm tra MIME và magic bytes, giới hạn định dạng Cloudinary. Dùng memoryStorage, tối đa khoảng 40 MiB dữ liệu ảnh cho một request; cần theo dõi giới hạn bộ nhớ và dọn asset bỏ dở.
- App lazy-load route, ảnh thẻ dùng loading=lazy, build có chunk riêng. JS entry 354,19 kB/115,84 kB gzip và CSS 38,60 kB/6,44 kB gzip. Chưa có ảnh responsive theo kích thước, đo LCP hoặc đo API. Payload danh sách hiện kèm ảnh và biến thể; tìm chứa chuỗi và phân trang offset nên đo trước khi thêm index/trigram. Dashboard chạy nhiều truy vấn song song và thống kê tồn toàn bộ sản phẩm đang bán.
- Dependency: npm audit không nhận được kết quả advisory từ npm registry. Hiện chưa có kết luận về lỗ hổng dependency.

### Ưu tiên

| Mức | Kết luận |
|---|---|
| P0 – Critical | Nối API cho cấu hình Vercel dùng trong triển khai trước nghiệm thu. Chưa xác nhận lỗ hổng nghiêm trọng bằng runtime. |
| P1 – High | Nghiệm thu phân quyền, đơn, tồn và giá trên DB riêng; thêm idempotency; hoàn tất danh mục, tìm/mua/đặt COD, quản lý và tìm đơn. |
| P2 – Medium | Dữ liệu kỹ thuật, báo cáo, trạng thái UI, ảnh, sổ địa chỉ, bảo hành, đánh giá và mã giảm giá theo phạm vi. |
| P3 – Low | Slider, gợi ý nâng cao, combo, căng dây tùy chọn và mở rộng thanh toán/vận hành khi có nhu cầu. |

## D. Kiểm thử và chấm điểm

| Kiểm tra | Kết quả |
|---|---|
| Build | npm.cmd run build đạt trên Node 26.13.0; Rollup cảnh báo vị trí chú thích PURE từ Zod. Cấu hình Render chọn Node 22, cần build CI trên phiên bản mục tiêu. |
| Prisma validate | Đạt với DATABASE_URL giả trỏ loopback. Kiểm tra schema tĩnh, chưa áp migration. |
| API Express cục bộ | COMPLETE cho GET /api/health 200, GET route không tồn tại 404 và GET /api/auth/me ở phiên khách 401. Chạy localhost cổng ngẫu nhiên, các route này không cần DB. |
| Lint | Chưa có script lint trong ba manifest. |
| Tích hợp và staging | Chưa có TEST_DATABASE_URL cho DB riêng hoặc URL staging đã xác định. Không chạy test tích hợp, smoke staging, migration, seed, SMTP hay Cloudinary. Bộ test có teardown xóa schema thử nghiệm. |
| Dependency | npm.cmd audit thất bại ở endpoint advisory, chưa xác minh được. |

| Luồng đầu cuối | Truy vết và giới hạn |
|---|---|
| 1. Đăng ký → đăng nhập → hồ sơ | AuthPage/AuthContext → routes/auth → User/Session; test backend có xác thực; chưa chạy luồng DB/UI. |
| 2. Tìm → lọc → chi tiết | Catalog → GET products → ProductDetail; chưa đối chiếu kết quả với dữ liệu runtime. |
| 3. SKU → giỏ → checkout | ProductDetail → CartContext → routes/cart/orders; chờ kiểm thử merge và tồn theo SKU. |
| 4. Đặt đơn → DB → admin xác nhận | services/orders tạo snapshot, Orders gửi PATCH admin; chờ kiểm thử giao dịch và đọc lại. |
| 5. Admin cập nhật → khách theo dõi | PATCH admin → GET của chủ đơn; chờ kiểm thử chuyển trạng thái và tải lại UI. |
| 6. Admin tạo sản phẩm → cửa hàng | ProductEditor → POST products → GET công khai lọc isActive; chờ xác minh theo slug với dữ liệu mới. |
| 7. Hủy → hoàn tồn | PATCH cancel → transitionOrder; test có kịch bản tồn/checkout cạnh tranh, chưa thực thi. |
| 8. User truy cập admin | AdminRoute và adminOnly; test có kỳ vọng 403, chưa chạy với phiên USER thật. |

Điểm theo thang 10 phản ánh độ đầy đủ, chất lượng triển khai đọc từ mã và mức xác minh đạt được. Các hạng mục có DB hoặc dịch vụ ngoài chỉ được tính theo bằng chứng thiết kế và kiểm tra đã chạy.

| Tiêu chí | Điểm | Căn cứ |
|---|---:|---|
| Frontend | 7 | Build đạt, phân tuyến rõ và tích hợp API; thiếu nghiệm thu luồng trình duyệt. |
| Backend | 7 | Service, validation, lỗi và giao dịch tương đối đầy đủ; thiếu idempotency và kiểm thử DB đã chạy. |
| Database | 8 | FK, unique, index, CHECK và snapshot tốt; thiếu lịch sử tồn và chuẩn hóa thông số. |
| UI/UX | 6 | Component dùng chung và xử lý trạng thái; thiếu đo responsive/a11y và nội dung thật. |
| Security | 7 | Phiên thu hồi, phân quyền, CSRF và giới hạn upload; chưa kiểm tra advisory và cookie production. |
| Performance | 6 | Lazy load, ảnh lazy và index cơ bản; payload danh sách và hiệu năng thực tế chưa đo. |
| Customer Features | 6 | Nền tảng mua COD; còn thiếu sổ địa chỉ, mã giảm giá, đánh giá và lọc kỹ thuật. |
| Admin Features | 7 | Quản lý sản phẩm, đơn, người dùng và dashboard; thiếu tìm đơn và đối soát. |
| Code Quality | 7 | Module và validation rõ, có test tích hợp; chưa có lint và nghiệm thu tự động đầy đủ. |
| Deployment Readiness | 5 | Build đạt, có hướng dẫn Render/Vercel; thiếu rewrite mặc định và smoke staging. |

**Tổng thể 6,6/10** theo trung bình cộng 66/100, trọng số bằng nhau. Điều kiện nghiệm thu và phạm vi từng nhóm có trong [kế hoạch phát triển](DEVELOPMENT_ROADMAP.md).
