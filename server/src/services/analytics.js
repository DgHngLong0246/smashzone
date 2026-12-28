import { Prisma } from '@prisma/client'
import { prisma } from '../config/prisma.js'

const day = 86400000
const offset = 7 * 3600000

// Keep the same recognition date and amount as the installed order schema.
const recognized = Prisma.ProductRefundScalarFieldEnum
const saleDate = recognized ? Prisma.sql`o."salesRecognizedAt"` : Prisma.sql`o."deliveredAt"`
const net = recognized ? Prisma.sql`GREATEST(0, o.subtotal - o.discount - COALESCE(r.refunded, 0))` : Prisma.sql`o."totalAmount"`
const refunds = recognized ? Prisma.sql`LEFT JOIN (SELECT "orderId", SUM(amount) AS refunded
  FROM "ProductRefund" GROUP BY "orderId") r ON r."orderId" = o.id` : Prisma.empty
const sales = Prisma.sql`SELECT o.id, o."userId", o.subtotal, ${saleDate} AS stamp, ${net} AS amount
  FROM "Order" o ${refunds} WHERE o.status = 'DELIVERED' AND o."paymentStatus" <> 'REFUNDED' AND ${saleDate} IS NOT NULL`

export async function analytics(from, until, allProducts = false) {
  const today = new Date(Math.floor((Date.now()+offset)/day)*day-offset)
  const local = new Date(+today+offset)
  const month = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1)-offset)
  const end = until ?? new Date(+today+day)
  const previous = from && new Date(+from - (+end - +from))
  const range = from ? Prisma.sql`AND stamp >= (${from} AT TIME ZONE 'UTC')` : Prisma.empty
  const [summary, ranks, orders] = await Promise.all([
    prisma.$queryRaw`
      WITH sales AS (${sales})
      SELECT COALESCE(SUM(amount),0) AS lifetime,
        COALESCE(SUM(amount) FILTER (WHERE stamp >= (${today} AT TIME ZONE 'UTC')),0) AS today,
        COALESCE(SUM(amount) FILTER (WHERE stamp >= (${month} AT TIME ZONE 'UTC')),0) AS current,
        COUNT(*) FILTER (WHERE stamp < (${end} AT TIME ZONE 'UTC') ${range})::int AS completed,
        COALESCE(SUM(amount) FILTER (WHERE stamp >= (${previous ?? end} AT TIME ZONE 'UTC') AND stamp < (${from ?? end} AT TIME ZONE 'UTC')),0) AS previous
      FROM sales`,
    prisma.$queryRaw`
      WITH sales AS (${sales}), selected AS (
        SELECT * FROM sales WHERE stamp < (${end} AT TIME ZONE 'UTC') ${range}
      ), totals AS (
        SELECT i."productId", SUM(i.quantity) AS quantity,
          SUM(i.subtotal * s.amount / NULLIF(s.subtotal,0)) AS amount
        FROM selected s JOIN "OrderItem" i ON i."orderId" = s.id
        GROUP BY i."productId"
      ), lines AS (
        SELECT p.id, p.name, c.name AS category, b.name AS brand, t.quantity, t.amount
        FROM totals t JOIN "Product" p ON p.id = t."productId"
        JOIN "Category" c ON c.id = p."categoryId" LEFT JOIN "Brand" b ON b.id = p."brandId"
      )
      SELECT 'category' AS kind, category AS name, SUM(quantity)::int AS quantity, SUM(amount) AS amount FROM lines GROUP BY category
      UNION ALL (SELECT 'brand', brand, SUM(quantity)::int, SUM(amount) FROM lines
        WHERE brand IS NOT NULL GROUP BY brand ORDER BY 3 DESC, 2 ${allProducts ? Prisma.empty : Prisma.sql`LIMIT 5`})
      UNION ALL (SELECT 'product', name, SUM(quantity)::int, SUM(amount) FROM lines
        GROUP BY id,name ORDER BY 4 DESC, 2 ${allProducts ? Prisma.empty : Prisma.sql`LIMIT 10`})
      UNION ALL (SELECT 'customer', u.name, COUNT(*)::int, SUM(s.amount) FROM selected s JOIN "User" u ON u.id=s."userId"
        WHERE s."userId" IS NOT NULL GROUP BY u.id ORDER BY 4 DESC,u.id LIMIT 10)`,
    prisma.$queryRaw`
      SELECT to_char("createdAt"+INTERVAL '7 hours','YYYY-MM') AS period, COUNT(*)::int AS count
      FROM "Order" WHERE "createdAt" < (${end} AT TIME ZONE 'UTC') ${from ? Prisma.sql`AND "createdAt" >= (${from} AT TIME ZONE 'UTC')` : Prisma.empty}
      GROUP BY 1`,
  ])
  const categories = ranks.filter(r => r.kind === 'category').sort((a,b) => b.amount-a.amount)
  return {
    ...summary[0], categories, units: categories.reduce((n,r) => n+r.quantity,0),
    brands: ranks.filter(r => r.kind === 'brand').sort((a,b) => b.quantity-a.quantity),
    topProducts: ranks.filter(r => r.kind === 'product').sort((a,b) => b.amount-a.amount),
    customers: ranks.filter(r => r.kind === 'customer').sort((a,b) => b.amount-a.amount),
    monthlyOrders: Object.fromEntries(orders.map(row => [row.period,row.count])),
    demo: process.env.DATABASE_URL === process.env.DEMO_DATABASE_URL && !!process.env.DEMO_DATABASE_URL,
  }
}
