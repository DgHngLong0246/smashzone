import snapshot from '../demo/snapshot.json'
import { summary } from '../demo/summary.js'

export function sampleReport(period, today = new Date(Date.now()+7*3600000).toISOString().slice(0,10)) {
  if (!period.from || !period.to || !Number.isFinite(Date.parse(period.from)) || !Number.isFinite(Date.parse(period.to))) return null
  return summary({ ...snapshot, asOf: today }, period)
}

function ranking(rows, field = 'amount') {
  const totals = new Map()
  for (const { name, quantity, amount } of rows) {
    const row = totals.get(name) ?? { name, quantity: 0, amount: 0 }
    row.quantity += Number(quantity)
    row.amount += Number(amount)
    totals.set(name, row)
  }
  return [...totals.values()].sort((a,b) => b[field] - a[field])
}

// Keep warehouse counts, collection totals and the action queue live.
export function combinedReport(live, sample) {
  if (!sample) return live
  const a = live.insights, b = sample.insights
  const result = { ...live, insights: { ...a }, statuses: { ...live.statuses } }
  for (const key of ['revenue','orders','delivered','cancelled','users']) result[key] = Number(live[key]) + sample[key]
  for (const key of Object.keys(sample.statuses)) result.statuses[key] += sample.statuses[key]
  for (const key of ['completed','units','lifetime','today','current','previous']) result.insights[key] = Number(a[key]) + b[key]
  const amounts = new Map(sample.monthlyRevenue.map(r => [r.month,r.amount]))
  result.insights.monthlyOrders = { ...a.monthlyOrders }
  result.monthlyRevenue = live.monthlyRevenue.map(({month,amount}) => {
    result.insights.monthlyOrders[month] = (a.monthlyOrders[month] ?? 0) + (b.monthlyOrders[month] ?? 0)
    return { month, amount: Number(amount) + (amounts.get(month) ?? 0) }
  })
  result.insights.categories = ranking([...a.categories,...b.categories])
  result.insights.brands = ranking([...a.brands,...b.brands],'quantity').slice(0,5)
  result.insights.topProducts = ranking([...a.topProducts,...b.topProducts])
  result.insights.customers = [...a.customers,...b.customers].sort((x,y) => y.amount-x.amount).slice(0,10)
  return result
}
