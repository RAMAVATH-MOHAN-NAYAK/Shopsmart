export const categories = ['Electronics', 'Fashion', 'Home appliances', 'Books', 'Healthcare', 'Groceries']
export const money = (cents) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
export const retailer = (p) => new URL(p.url).hostname.replace(/^www\./, '')
export const displayPrice = (p) => Math.max(p.price, p.listPrice)
export const stages = ['Placed', 'Confirmed', 'Processing', 'Shipped', 'Out for delivery', 'Delivered']
export function inventory(product, orders) {
  if (!product.available) return 0
  const used = orders
    .filter((o) => !o.cancelled)
    .flatMap((o) => o.items)
    .reduce((n, it) => n + (it.id === product.id ? it.qty : 0), 0)
  return Math.max(0, product.limit - used)
}
export function quote(lines, catalog, orders = []) {
  if (!Array.isArray(lines) || !lines.length || lines.length > 100)
    throw Error('Your cart is empty or too large.')
  const seen = new Set()
  const items = lines.map(({ id, qty }) => {
    const p = catalog.find((p) => p.id === id)
    if (!p || seen.has(id) || !Number.isInteger(qty) || qty < 1 || qty > inventory(p, orders))
      throw Error('Review item availability and quantities in the cart.')
    seen.add(id)
    return {
      id,
      qty,
      title: p.title,
      thumbnail: p.thumbnail,
      localImage: p.localImage,
      url: p.url,
      price: p.price,
      listPrice: displayPrice(p),
      variant: p.variant,
      live: p.live || false,
    }
  })
  const subtotal = items.reduce((s, p) => s + p.listPrice * p.qty, 0)
  const total = items.reduce((s, p) => s + p.price * p.qty, 0)
  return { items, subtotal, savings: subtotal - total, total }
}
export function newOrder(lines, catalog, orders, expected, id) {
  const q = quote(lines, catalog, orders)
  if (q.total !== expected) throw Error('Prices have changed. Refresh and check the total before ordering.')
  const now = Date.now()
  return {
    ...q,
    id: id || 'ORD-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
    created: now,
    events: [now],
    cancelled: false,
  }
}
export function changeOrder(order, action) {
  if (!order || order.cancelled) throw Error('This order is unavailable.')
  if (action === 'cancel' && order.events.length <= 3)
    return { ...order, cancelled: true, cancelledAt: Date.now() }
  if (action === 'advance' && order.events.length < stages.length)
    return { ...order, events: [...order.events, Date.now()] }
  throw Error('The order has already progressed beyond this action.')
}
