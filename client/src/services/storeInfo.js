const contactEmail = import.meta.env.VITE_STORE_EMAIL?.trim()
const contactPhone = import.meta.env.VITE_STORE_PHONE?.trim()
const contactAddress = import.meta.env.VITE_STORE_ADDRESS?.trim()

export const contact = { email: contactEmail, phone: contactPhone, address: contactAddress }

export const policies = {
  warranty: { label: 'Chính sách bảo hành', body: import.meta.env.VITE_POLICY_WARRANTY },
  returns: { label: 'Chính sách đổi trả', body: import.meta.env.VITE_POLICY_RETURNS },
  shipping: { label: 'Chính sách vận chuyển', body: import.meta.env.VITE_POLICY_SHIPPING },
  privacy: { label: 'Chính sách bảo mật', body: import.meta.env.VITE_POLICY_PRIVACY },
  payment: { label: 'Hướng dẫn thanh toán', body: import.meta.env.VITE_POLICY_PAYMENT },
}
