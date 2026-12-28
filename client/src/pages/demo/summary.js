const sum = (list, field) => list.reduce((n, item) => n + item[field], 0)
const top = (map, key = 'amount', limit = 10) => [...map.values()].sort((a,b) => b[key]-a[key]).slice(0,limit)
function add(map, name, amount, quantity) {
  const row = map.get(name) || { name, amount:0, quantity:0 }
  row.amount += amount
  row.quantity += quantity
  map.set(name,row)
}

export function summary(snapshot, {from,to}) {
  const { asOf, orders, products } = snapshot
  const period = date => date >= from && date <= to
  const first = new Date(from.slice(0,7)+'-01')
  const months = []
  while (first.toISOString().slice(0,10) <= to && months.length < 25) {
    months.push(first.toISOString().slice(0,7))
    first.setUTCMonth(first.getUTCMonth()+1)
  }
  if (from > to || months.length > 24) return null
  const previous = new Date(2*Date.parse(from)-Date.parse(to)-86400000).toISOString().slice(0,10)
  const placed = orders.filter(o=>period(o.placed))
  const statuses = {PENDING:0,CONFIRMED:0,SHIPPING:0,DELIVERED:0,CANCELLED:0}
  const monthlyOrders = {}
  for (const o of placed) {
    statuses[o.status]++
    const month = o.placed.slice(0,7)
    monthlyOrders[month] = (monthlyOrders[month] || 0)+1
  }
  const paid = orders.filter(o=>o.status==='DELIVERED' && o.payment==='PAID')
  const sales = paid.filter(o=>period(o.delivered))
  const categories = new Map(), brands = new Map(), customers = new Map(), ranking = new Map()
  for (const o of sales) {
    add(customers,'Khách mẫu '+o.customer,o.net,1)
    const subtotal = o.items.reduce((n,line)=>n+line[2],0)
    for (const [id,quantity,value] of o.items) {
      const p = products[id]
      const amount = o.net*value/subtotal
      add(categories,p.category,amount,quantity)
      add(brands,p.brand,amount,quantity)
      add(ranking,p.name,amount,quantity)
    }
  }
  return {
    revenue:sum(sales,'net'), orders:placed.length, products:products.length, users:snapshot.customers,
    stock:sum(products,'stock'), outOfStock:products.filter(p=>!p.stock).length,
    lowStockCount:products.filter(p=>p.stock>0 && p.stock<=10).length,
    pending:statuses.PENDING, delivered:statuses.DELIVERED, cancelled:statuses.CANCELLED, statuses,
    monthlyRevenue:months.map(month=>({month, amount:sum(sales.filter(o=>o.delivered.startsWith(month)),'net')})),
    insights:{
      demo:true, monthlyOrders, completed:sales.length, units:sum([...ranking.values()],'quantity'),
      lifetime:sum(paid,'net'), today:sum(paid.filter(o=>o.delivered===asOf),'net'),
      current:sum(paid.filter(o=>o.delivered.startsWith(asOf.slice(0,7))),'net'),
      previous:sum(paid.filter(o=>o.delivered>=previous && o.delivered<from),'net'),
      categories:top(categories,'amount',Infinity), brands:top(brands,'quantity',Infinity), customers:top(customers), topProducts:top(ranking,'amount',Infinity),
    },
    placed, best:top(ranking,'quantity'),
  }
}
