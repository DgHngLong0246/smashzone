import { z } from 'zod'

const name = z.string().trim().min(2).max(100)
const email = z.string().trim().toLowerCase().max(254).email()
const password = z.string().min(12).refine(value => Buffer.byteLength(value, 'utf8') <= 72 && value.trim().length, 'Mật khẩu tối đa 72 byte UTF-8 và không chỉ có khoảng trắng.')
const currentPassword = z.string().min(1).refine(value => Buffer.byteLength(value, 'utf8') <= 72)
export const phone = z.string().trim().regex(/^(?:0|\+84)[0-9]{9}$/)
export const credentials = z.strictObject({ email, password: currentPassword })
export const registration = z.strictObject({ name, email, password, phone: phone.optional() })
export const profile = z.strictObject({ name: name.optional(), phone: phone.nullable().optional() }).refine(body => Object.keys(body).length)
export const passwordChange = z.strictObject({ currentPassword, newPassword: password })
export const forget = z.strictObject({ email })
export const reset = z.strictObject({ token: z.string().regex(/^[a-f0-9]{64}$/), newPassword: password })
export const emailChange = z.strictObject({ newEmail: email, currentPassword })
