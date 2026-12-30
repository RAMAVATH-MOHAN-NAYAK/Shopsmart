import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import express from 'express'
import { MongoClient } from 'mongodb'
import { readSnapshot } from '../server/catalog.js'
import { feedURL, normalize } from '../server/feeds.js'
const { products } = readSnapshot()
import { suggest, answerAboutItems } from '../shared/assistant.js'
import { quote, inventory, changeOrder, newOrder, stages } from '../shared/market.js'
import { shopAPI } from '../server/shop.js'
import { createAPI } from '../server/app.js'
import { createStore } from '../server/store.js'
const items = products
const p = items.find((x) => x.available && x.limit >= 2)
const line = { id: p.id, qty: 2 }
test('Each listing has a unique ID, original product URL, source, price and retailer thumbnail', () => {
  assert.equal(new Set(products.map((p) => p.id)).size, products.length)
  assert.equal(new Set(products.map((p) => p.category)).size, 6)
  for (const item of products) {
    assert.ok(item.price > 0 && Number.isSafeInteger(item.price))
    assert.equal(new URL(feedURL(item.source)).hostname, new URL(item.url).hostname)
    assert.match(item.thumbnail, /^https:\/\/cdn\.shopify\.com\//)
    if (item.localImage) assert.ok(existsSync(new URL('../src/public' + item.localImage, import.meta.url)))
  }
})
test('Assistant keeps budget and use constraints, respects missing specifications', () => {
  const result = suggest('A laptop under $1,000 for Java and AI projects', items)
  assert.ok(result.items.length > 0)
  assert.ok(
    result.items.every(
      (p) => p.group === 'Laptops' && p.price <= 100000 && parseInt(p.features.Memory) >= 16,
    ),
  )
  const cheap = suggest('cheaper alternatives under $550', items, [], result.intent)
  assert.ok(cheap.items.length && cheap.items.every((p) => p.group === 'Laptops' && p.price <= 55000))
  assert.equal(suggest('Local GPU needed', items, [], result.intent).items.length, 0)
  const rows = answerAboutItems('How much RAM does the first one have?', result.items)
  assert.deepEqual(rows.rows, [{ id: result.items[0].id, value: result.items[0].features.Memory }])
  assert.match(answerAboutItems('What is its battery life?', result.items).rows[0].value, /Not provided/)
})
test('Search respects retail models, storage, currency, unavailable products and unknown items', () => {
  assert.ok(suggest('Dell laptop', items).items.some((p) => p.brand === 'Dell' && p.group === 'Laptops'))
  assert.ok(suggest('Apple MacBooks under $1000', items).items.some((p) => p.group === 'Laptops'))
  assert.ok(!items.some((p) => /Extended warranty/i.test(p.full)))
  const galaxy = suggest('Samsung Galaxy Fold 5 512GB', items).items
  assert.ok(galaxy.length && galaxy.every((p) => p.title.includes('Fold 5 512GB')))
  for (const q of [
    'camera under $500',
    'iPhone 15',
    'phones under ₹400',
    'Lenovo laptop',
    'Samsung phone under $30',
  ])
    assert.equal(suggest(q, items).items.length, 0, q)
  assert.ok(
    suggest('headphones for noisy commutes under $100', items).items.every(
      (p) => p.price <= 10000 && p.available,
    ),
  )
  assert.ok(suggest('phone', items, [], {}, true).items.some((p) => !p.available))
  assert.ok(suggest('phone', items).items.every((p) => p.available))
})
test('A quote validates line items and uses the current price', () => {
  const bill = quote([{ ...line, price: 1 }], items)
  assert.equal(bill.total, p.price * 2)
  assert.equal(bill.savings, bill.subtotal - bill.total)
  for (const cart of [
    [],
    [line, line],
    [{ ...line, qty: -1 }],
    [{ ...line, qty: 1.5 }],
    [{ ...line, id: 'missing' }],
    [{ ...line, qty: p.limit + 1 }],
  ])
    assert.throws(() => quote(cart, items))
  assert.throws(() => newOrder([line], items, [], 1), /Prices/)
})
test('Order events enforce cancellation rules and release demo stock', () => {
  let o = newOrder([line], items, [], p.price * 2)
  assert.equal(inventory(p, [o]), p.limit - 2)
  assert.equal(inventory(p, [changeOrder(o, 'cancel')]), p.limit)
  while (o.events.length < stages.length) o = changeOrder(o, 'advance')
  assert.throws(() => changeOrder(o, 'cancel'))
  assert.throws(() => changeOrder(o, 'advance'))
})
async function start(router) {
  const app = express().use('/api', router)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return { server, url: 'http://127.0.0.1:' + server.address().port + '/api' }
}
test('Locked workspace also gates paid suggestions and shopping state', async () => {
  const store = await createStore()
  const token = randomUUID()
  const { server, url } = await start(createAPI(store, { ADMIN_TOKEN: token }))
  try {
    assert.equal((await fetch(url + '/shop/suggest', { method: 'POST' })).status, 401)
    assert.equal((await fetch(url + '/shop/state')).status, 401)
    assert.equal(
      (await fetch(url + '/shop/state', { headers: { Authorization: 'Bearer ' + token } })).status,
      200,
    )
  } finally {
    server.close()
    await store.close()
  }
})
async function exercise(uri) {
  const store = await createStore(uri)
  const { server, url } = await start(shopAPI(store, {}))
  try {
    const state = await fetch(url + '/state')
    const cookie = state.headers.get('set-cookie').split(';')[0]
    const send = (path, method, body) =>
      fetch(url + path, {
        method,
        headers: { cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    assert.equal((await send('/cart', 'PUT', { cart: [line], revision: 0 })).status, 200)
    assert.equal((await send('/orders', 'POST', { total: 2, revision: 1 })).status, 400)
    const purchase = () => send('/orders', 'POST', { total: p.price * 2, revision: 1 })
    const responses = await Promise.all([purchase(), purchase()])
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409])
    const order = (await responses.find((r) => r.ok).json()).orders[0]
    const own = await (await send('/state', 'GET')).json()
    assert.equal(own.cart.length, 0)
    assert.equal(own.orders.length, 1)
    assert.equal((await (await fetch(url + '/state')).json()).orders.length, 0)
    const changed = await send('/orders', 'PATCH', { revision: 2, id: order.id, action: 'cancel' })
    assert.equal((await changed.json()).orders[0].cancelled, true)
    if (uri) {
      const other = await createStore(uri)
      try {
        assert.equal((await other.state(cookie.split('=')[1])).orders[0].cancelled, true)
      } finally {
        await other.close()
      }
    }
  } finally {
    server.close()
    await store.close()
  }
}
test('Express cart, two simultaneous checkouts, cancellation and independent guest sessions', () =>
  exercise())
test(
  'MongoDB preserves the shopping session and prevents duplicate checkout',
  { skip: !process.env.TEST_MONGODB_URI },
  async () => {
    const url = new URL(process.env.TEST_MONGODB_URI)
    const dbName = 'shopping_test_' + randomUUID().replaceAll('-', '')
    url.pathname = '/' + dbName
    try {
      await exercise(url.href)
    } finally {
      const client = new MongoClient(url.href)
      try {
        await client.db(dbName).dropDatabase()
      } finally {
        await client.close()
      }
    }
  },
)
