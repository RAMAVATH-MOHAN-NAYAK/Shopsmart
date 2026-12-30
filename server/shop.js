import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { randomUUID } from 'node:crypto'
import { quote, newOrder, changeOrder } from '../shared/market.js'
import { productAnswer } from './product-rag.js'
import { optionsFor } from './catalog.js'
export function shopAPI(store, env = process.env, ai = null) {
  const app = express.Router()
  app.use(express.json({ limit: '20kb' }))
  app.use(
    rateLimit({
      windowMs: 60000,
      limit: 140,
      legacyHeaders: false,
      standardHeaders: true,
      message: { error: 'Try again in a minute.' },
    }),
  )
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.headers['sec-fetch-site'] === 'cross-site')
      return res.status(403).json({ error: 'Use this app directly.' })
    if (['/catalog', '/catalog/sync', '/products'].includes(req.path)) return next()
    let key = req.headers.cookie?.match(/(?:^|; )shopper=([0-9a-f-]{36})(?:;|$)/)?.[1]
    if (!key) {
      key = randomUUID()
      if (req.path !== '/suggest')
        res.cookie('shopper', key, {
          sameSite: 'lax',
          httpOnly: true,
          secure: req.secure,
          maxAge: 30 * 86400000,
        })
    }
    req.shopper = key
    next()
  })
  app.get('/catalog', async (req, res) => res.json(await store.catalog.view()))
  app.get('/products', async (req, res) => {
    const { q = '', category, brand, available } = req.query
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit) || 24))
    const page = Math.max(1, Number.parseInt(req.query.page) || 1)
    const term = String(q).trim().toLowerCase().slice(0, 150)
    const rows = (await store.catalog.list()).filter(
      (p) =>
        (!category || category === p.category) &&
        (!brand || brand === p.brand) &&
        (available !== 'true' || p.available) &&
        (!term || [p.full, p.brand, p.group, p.sku, p.description].join(' ').toLowerCase().includes(term)),
    )
    res.json({ total: rows.length, page, limit, products: rows.slice((page - 1) * limit, page * limit) })
  })
  app.post('/catalog/sync', rateLimit({ windowMs: 60000, limit: 4 }), async (req, res) => {
    if (!req.admin) return res.status(403).json({ error: 'Administrator access is required.' })
    if (store.catalog.busy) return res.status(409).json({ error: 'A catalog update is already running.' })
    const outcome = await store.catalog.sync(optionsFor(env))
    if (ai)
      store.catalog.index(ai).catch(() => console.warn('Product indexing interrupted. Run npm run reindex.'))
    await store.audit({ action: 'catalog-sync', role: 'admin', results: outcome.results })
    res.json(outcome)
  })
  app.get('/state', async (req, res) => res.json(await store.state(req.shopper)))
  app.post(['/suggest', '/ask'], rateLimit({ windowMs: 60000, limit: 15 }), async (req, res) => {
    const state = await store.state(req.shopper)
    res.json(await productAnswer({ body: req.body, store, orders: state.orders, ai }))
  })
  async function forLines(lines) {
    return store.catalog.list({ ids: lines.map((x) => x?.id).filter((id) => typeof id === 'string') })
  }
  app.use(async (req, res, next) => {
    try {
      const state = await store.state(req.shopper)
      if (req.body?.revision !== state.revision)
        return res.status(409).json({ error: 'Your cart changed. Refresh to see the latest version.' })
      if (req.method === 'PUT' && req.path === '/cart') {
        const lines = req.body.cart
        if (!Array.isArray(lines)) throw Error('Invalid cart.')
        // Let customers remove an unavailable line even if other stale items remain.
        const onlyRemoving =
          lines.length < state.cart.length &&
          new Set(lines.map((x) => x.id)).size === lines.length &&
          lines.every((item) => state.cart.some((old) => old.id === item.id && old.qty === item.qty))
        if (lines.length && !onlyRemoving) quote(lines, await forLines(lines), state.orders)
        state.cart = lines.map(({ id, qty }) => ({ id, qty }))
      } else if (req.method === 'POST' && req.path === '/orders') {
        const order = newOrder(state.cart, await forLines(state.cart), state.orders, req.body.total)
        state.orders.unshift(order)
        state.cart = []
      } else if (req.method === 'PATCH' && req.path === '/orders') {
        const index = state.orders.findIndex((o) => o.id === req.body.id)
        if (index < 0) throw Error('Order unavailable.')
        state.orders[index] = changeOrder(state.orders[index], req.body.action)
      } else return res.status(404).json({ error: 'Unknown shopping route.' })
      if (!(await store.commit(req.shopper, state)))
        return res.status(409).json({ error: 'Order or cart changed. Refresh to continue.' })
      res.json({ ...state, revision: state.revision + 1 })
    } catch (e) {
      res.status(400).json({ error: e.name === 'Error' ? e.message : 'Review the items in your cart.' })
    }
  })
  return app
}
