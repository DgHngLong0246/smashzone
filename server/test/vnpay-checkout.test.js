import test from 'node:test'
import assert from 'node:assert/strict'
import { checkoutVnpayConfig, requireCheckoutVnpay, requireVnpay } from '../src/services/vnpay.js'

test('sandbox checkout is labeled and can be disabled independently of callbacks', t => {
  const old = { ...process.env }
  t.after(() => { process.env = old })
  Object.assign(process.env, {
    NODE_ENV: 'production', VNPAY_TMN_CODE: 'TEST0001', VNPAY_HASH_SECRET: 'fixture',
    VNPAY_PAYMENT_URL: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    VNPAY_API_URL: 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction',
    VNPAY_RETURN_URL: 'https://shop.example.test/return', VNPAY_RESULT_URL: 'https://shop.example.test/result',
  })
  delete process.env.VNPAY_ALLOW_SANDBOX
  delete process.env.VNPAY_CHECKOUT_ENABLED
  assert.equal(checkoutVnpayConfig(), null)
  assert.throws(requireCheckoutVnpay, /tạm ngừng/)
  assert.ok(requireVnpay())
  process.env.VNPAY_CHECKOUT_ENABLED = 'true'
  assert.equal(requireCheckoutVnpay().sandbox, true)
  process.env.VNPAY_ALLOW_SANDBOX = 'false'
  assert.equal(checkoutVnpayConfig(), null)
  assert.throws(requireCheckoutVnpay, /tạm ngừng/)
  assert.ok(requireVnpay())
  process.env.VNPAY_ALLOW_SANDBOX = 'true'
  assert.ok(requireCheckoutVnpay())
  process.env.VNPAY_API_URL = 'https://gateway.example.test/query'
  assert.equal(checkoutVnpayConfig(), null)
  process.env.VNPAY_PAYMENT_URL = 'https://gateway.example.test/pay'
  assert.equal(requireCheckoutVnpay().sandbox, false)
  process.env.VNPAY_CHECKOUT_ENABLED = 'false'
  assert.equal(checkoutVnpayConfig(), null)
  assert.ok(requireVnpay())
})
