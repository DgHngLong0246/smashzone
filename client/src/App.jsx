import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import StoreLayout from './components/layout/StoreLayout.jsx'
import SectionLayout from './components/layout/SectionLayout.jsx'
import { Loading, NotFound } from './components/common/UI.jsx'
import { StoreProvider } from './contexts/StoreContext.jsx'
import { AuthProvider } from './contexts/AuthContext.jsx'
import { CartProvider } from './contexts/CartContext.jsx'
import { WishlistProvider } from './contexts/WishlistContext.jsx'
import { AdminRoute, ProtectedRoute } from './routes/Access.jsx'
import { About, Brands, Contact, Policy } from './pages/public/InfoPages.jsx'

const Home = lazy(() => import('./pages/public/Home.jsx'))
const Catalog = lazy(() => import('./pages/public/Catalog.jsx'))
const ProductDetail = lazy(() => import('./pages/public/ProductDetail.jsx'))
const Cart = lazy(() => import('./pages/public/Cart.jsx'))
const Checkout = lazy(() => import('./pages/public/Checkout.jsx'))
const PaymentResult = lazy(() => import('./pages/user/PaymentResult.jsx'))
const AuthPage = lazy(() => import('./pages/auth/AuthPage.jsx'))
const PasswordReset = lazy(() => import('./pages/auth/PasswordReset.jsx'))
const Profile = lazy(() => import('./pages/user/Account.jsx').then(module => ({ default: module.Profile })))
const Settings = lazy(() => import('./pages/user/Account.jsx').then(module => ({ default: module.Settings })))
const MyOrders = lazy(() => import('./pages/user/Orders.jsx').then(module => ({ default: module.MyOrders })))
const OrderDetail = lazy(() => import('./pages/user/Orders.jsx').then(module => ({ default: module.OrderDetail })))
const Dashboard = lazy(() => import('./pages/admin/Dashboard.jsx'))
const ManageProducts = lazy(() => import('./pages/admin/ManageProducts.jsx'))
const ProductEditor = lazy(() => import('./pages/admin/ProductEditor.jsx'))
const ManageOrders = lazy(() => import('./pages/admin/ManageOrders.jsx'))
const ManageUsers = lazy(() => import('./pages/admin/ManageUsers.jsx'))
const ManageRecords = lazy(() => import('./pages/admin/ManageRecords.jsx'))
const Wishlist = lazy(() => import('./pages/user/Shopping.jsx').then(module => ({ default: module.Wishlist })))
const Addresses = lazy(() => import('./pages/user/Shopping.jsx').then(module => ({ default: module.Addresses })))
const ManageCoupons = lazy(() => import('./pages/admin/ManageShopping.jsx').then(module => ({ default: module.ManageCoupons })))
const ManageReviews = lazy(() => import('./pages/admin/ManageShopping.jsx').then(module => ({ default: module.ManageReviews })))
const ManageBanners = lazy(() => import('./pages/admin/ManageShopping.jsx').then(module => ({ default: module.ManageBanners })))

const accountLinks = [
  ['/account', 'Hồ sơ'], ['/account/orders', 'Đơn hàng'], ['/account/settings', 'Cài đặt'],
  ['/account/wishlist', 'Yêu thích'], ['/account/addresses', 'Sổ địa chỉ'],
]
const adminLinks = [
  ['/admin', 'Tổng quan'], ['/admin/products', 'Sản phẩm'], ['/admin/orders', 'Đơn hàng'],
  ['/admin/users', 'Người dùng'], ['/admin/categories', 'Danh mục'], ['/admin/brands', 'Thương hiệu'],
  ['/admin/coupons', 'Mã ưu đãi'], ['/admin/reviews', 'Đánh giá'],
  ['/admin/banners', 'Banner'],
]

export default function App() {
  return (
    <StoreProvider><AuthProvider><CartProvider><WishlistProvider>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route element={<StoreLayout />}>
            <Route index element={<Home />} />
            <Route path="products" element={<Catalog />} />
            <Route path="products/all" element={<Catalog />} />
            <Route path="products/category/:slug" element={<Catalog />} />
            <Route path="products/:slug" element={<ProductDetail />} />
            <Route path="categories/:slug" element={<Catalog />} />
            <Route path="brands" element={<Brands />} />
            <Route path="about" element={<About />} />
            <Route path="contact" element={<Contact />} />
            <Route path="policies/:slug" element={<Policy />} />
            <Route path="cart" element={<Cart />} />
            <Route path="login" element={<AuthPage key="login" />} />
            <Route path="register" element={<AuthPage key="register" registering />} />
            <Route path="forgot-password" element={<PasswordReset key="forgot" />} />
            <Route path="reset-password" element={<Navigate to="/forgot-password" replace />} />
            <Route element={<ProtectedRoute />}>
              <Route path="checkout" element={<Checkout />} />
              <Route path="payment-result" element={<PaymentResult />} />
              <Route path="account" element={<SectionLayout label="Tài khoản" links={accountLinks} />}>
                <Route index element={<Profile />} />
                <Route path="orders" element={<MyOrders />} />
                <Route path="orders/:id" element={<OrderDetail />} />
                <Route path="settings" element={<Settings />} />
                <Route path="wishlist" element={<Wishlist />} />
                <Route path="addresses" element={<Addresses />} />
              </Route>
              <Route element={<AdminRoute />}>
                <Route path="admin" element={<SectionLayout label="Quản trị" links={adminLinks} />}>
                  <Route index element={<Dashboard />} />
                  <Route path="products" element={<ManageProducts />} />
                  <Route path="products/new" element={<ProductEditor />} />
                  <Route path="products/:id/edit" element={<ProductEditor />} />
                  <Route path="orders" element={<ManageOrders />} />
                  <Route path="orders/:id" element={<OrderDetail admin />} />
                  <Route path="users" element={<ManageUsers />} />
                  <Route path="categories" element={<ManageRecords key="categories" collection="categories" />} />
                  <Route path="brands" element={<ManageRecords key="brands" collection="brands" />} />
                  <Route path="coupons" element={<ManageCoupons />} />
                  <Route path="reviews" element={<ManageReviews />} />
                  <Route path="banners" element={<ManageBanners />} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </WishlistProvider></CartProvider></AuthProvider></StoreProvider>
  )
}
