// Oldest month first. Keep historical orders closed, with open orders in the latest month.
export const monthlyOrders = [11, 13, 10, 15, 12, 16, 14, 17, 19, 15, 20, 18]
export const orderCount = monthlyOrders.reduce((total, n) => total + n, 0)
export const customerCount = 96
