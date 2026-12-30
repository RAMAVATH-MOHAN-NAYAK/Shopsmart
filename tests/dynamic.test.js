import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { MongoClient } from 'mongodb'
import express from 'express'
import { createCatalog, readSnapshot } from '../server/catalog.js'
import { normalize, fetchSource } from '../server/feeds.js'
import { createStore } from '../server/store.js'
import { createAPI } from '../server/app.js'
import { productAnswer, splitRequest } from '../server/product-rag.js'
import { makeAI } from '../server/gemini.js'

const fixture = (id = '837491', price = '42.05', available = true, text = 'Burr mill with six settings') => ({
  id,
  handle: 'test-burr-mill-' + id,
  title: 'Burr mill ' + id,
  product_type: 'Kitchen',
  body_html: '<p>' + text + '</p>',
  vendor: 'Fixture',
  images: [{ src: 'https://cdn.shopify.com/s/files/1/photo.jpeg' }],
  variants: [{ id: String(+id + 1), title: 'Default Title', price, available, sku: 'A' + id }],
})
const incoming = (...products) => ({ sources: ['instant'], fetcher: async () => Response.json({ products }) })

test('Starter import expands all six departments and does not duplicate a retail URL', () => {
  const { products } = readSnapshot()
  const before = {
    Books: 9,
    Electronics: 36,
    Groceries: 13,
    Healthcare: 11,
    'Home appliances': 5,
    Fashion: 11,
  }
  for (const [department, size] of Object.entries(before))
    assert.ok(products.filter((p) => p.category === department && p.available).length > size)
  assert.equal(new Set(products.map((p) => p.url.split('?')[0])).size, products.length)
})
test('Retailer input is normalized, rejects invalid prices, excludes service plans and untrusted image URLs', () => {
  const row = fixture()
  assert.equal(normalize('instant', row).price, 4205)
  assert.equal(normalize('instant', row).description, 'Burr mill with six settings')
  assert.equal(normalize('instant', { ...row, title: 'Extended Warranty - 4 years' }), null)
  assert.equal(normalize('instant', { ...row, images: [{ src: 'javascript:alert(1)' }] }), null)
  assert.equal(normalize('instant', fixture('123', '0')), null)
  assert.equal(normalize('instant', fixture('123', 'Infinity')), null)
})
test('Multiple feed pages deduplicate repeated product IDs', async () => {
  const first = Array.from({ length: 100 }, (_, i) => fixture(String(10000 + i)))
  const data = await fetchSource('instant', {
    pages: 2,
    fetcher: async (url) =>
      Response.json({ products: url.endsWith('page=2') ? [first[0], fixture()] : first }),
  })
  assert.equal(data.length, 101)
})
async function exerciseSync(store) {
  const list = async () => (await store.catalog.list()).filter((x) => x.source === 'instant')
  await store.catalog.sync(incoming(fixture()))
  let rows = await list()
  assert.equal(rows.length, 1)
  const id = rows[0].id
  await store.catalog.sync(incoming(fixture(undefined, '41.00', false), fixture('777')))
  rows = await list()
  assert.equal(rows.length, 2)
  const changed = rows.find((x) => x.id === id)
  assert.equal(changed.price, 4100)
  assert.equal(changed.available, false)
  const failed = await store.catalog.sync(incoming())
  assert.equal(failed.results[0].success, false)
  assert.ok((await list()).every((r) => !r.live))
  assert.equal((await list()).length, 2)
  await store.catalog.sync(incoming(fixture('777')))
  assert.deepEqual(
    (await list()).map((p) => p.retailerId),
    ['777'],
  )
  assert.ok((await store.catalog.list()).some((x) => x.category === 'Fashion'))
}
test('Sync inserts, updates, retires missing items and survives a failed feed', async () =>
  exerciseSync(await createStore()))
test(
  'MongoDB persists refreshed products after restart and preserves the last good feed',
  { skip: !process.env.TEST_MONGODB_URI },
  async () => {
    const uri = new URL(process.env.TEST_MONGODB_URI)
    const name = 'ss_catalog_test_' + randomUUID().replaceAll('-', '')
    uri.pathname = '/' + name
    const db = new MongoClient(uri.href)
    try {
      const store = await createStore(uri.href)
      try {
        await exerciseSync(store)
      } finally {
        await store.close()
      }
      const restarted = await createStore(uri.href)
      try {
        const items = await restarted.catalog.list()
        assert.deepEqual(
          items.filter((p) => p.source === 'instant').map((p) => p.retailerId),
          ['777'],
        )
        assert.ok(await db.db().collection('products').findOne({ source: 'instant', active: false }))
      } finally {
        await restarted.close()
      }
    } finally {
      await db.db().dropDatabase()
      await db.close()
    }
  },
)
test('Hybrid product RAG uses only current embeddings and hides vectors from the browser', async () => {
  const catalog = createCatalog()
  await catalog.sync(incoming(fixture()))
  const ai = {
    model: 'fixture-v1',
    embed: async (texts) => texts.map((t) => (/burr mill|bean crusher/i.test(t) ? [1, 0] : [0, 1])),
    products: async (q, items) => [{ id: items[0].id, reason: 'A burr mill with six settings.' }],
  }
  assert.ok((await catalog.index(ai)) > 0)
  assert.equal(await catalog.index(ai), 0)
  const res = await productAnswer({
    body: { query: 'bean crusher' },
    store: { catalog, audit: async () => {} },
    ai,
  })
  assert.equal(res.retrieval, 'hybrid')
  assert.equal(res.mode, 'generated')
  assert.match(res.sources[0].title, /Burr mill/)
  assert.ok((await catalog.view()).products.every((p) => !p.embedding && !p.embeddingKey))
  await catalog.sync(incoming(fixture(undefined, '52.99')))
  assert.equal(await catalog.index(ai), 0)
  await catalog.sync(incoming(fixture(undefined, '52.99', true, 'Burr mill with eight settings')))
  assert.equal(await catalog.index(ai), 1)
})
test('Product generation filters invented IDs, prices and duplicate citations', async () => {
  const mock = async () =>
    Response.json({
      candidates: [
        {
          finishReason: 'STOP',
          content: {
            parts: [
              {
                text: JSON.stringify({
                  choices: [
                    { id: 'missing', reason: 'Nonexistent product' },
                    { id: 'one', reason: 'Has 99999 settings' },
                    { id: 'one', reason: 'An instant appliance' },
                    { id: 'one', reason: 'Duplicate' },
                  ],
                }),
              },
            ],
          },
        },
      ],
    })
  const ai = makeAI({ GEMINI_API_KEY: 'fixture' }, mock)
  const p = { ...normalize('instant', fixture()), id: 'one' }
  assert.deepEqual(await ai.products('appliance', [p]), [{ id: 'one', reason: 'An instant appliance' }])
})
test('Both assistants use a new upload only after approval, never mixing it with sample policies', async () => {
  const store = await createStore()
  const token = randomUUID(),
    reader = randomUUID()
  const app = express().use('/api', createAPI(store, { ADMIN_TOKEN: token, READER_TOKEN: reader }))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/api'
  async function call(route, body, method = 'POST', admin = false, expected = 200) {
    const headers = { Authorization: 'Bearer ' + (admin ? token : reader) }
    if (!(body instanceof FormData) && body) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(body)
    }
    const response = await fetch(url + route, { method, headers, body })
    assert.equal(response.status, expected)
    return response.json()
  }
  try {
    const paged = await call('/shop/products?category=Books&limit=3&available=true', undefined, 'GET')
    assert.equal(paged.products.length, 3)
    assert.ok(paged.products.every((x) => x.category === 'Books' && x.available))
    await call('/shop/catalog/sync', {}, 'POST', false, 403)
    const file = new FormData()
    file.set(
      'file',
      new Blob([
        '# Opened devices\nCustomers may return an opened laptop within 17 days of delivery with the original charger.',
      ]),
      'conditions.md',
    )
    for (const [k, v] of Object.entries({
      title: 'Laptop return policy',
      version: '1.0',
      category: 'Returns',
      effective: '2025-01-01',
      region: 'Global',
    }))
      file.set(k, v)
    const draft = await call('/documents', file, 'POST', true, 201)
    const query =
      'Find a laptop under $1,000 with 16GB RAM and explain the return policy for an opened laptop'
    assert.ok(splitRequest(query).product.includes('1,000'))
    const both = () => call('/shop/ask', { query, collection: 'own' })
    assert.equal((await both()).policy.sources.length, 0)
    await call('/documents/' + draft.id, { status: 'approved' }, 'PATCH', true)
    const response = await both()
    assert.ok(response.sources.length)
    assert.ok(
      response.sources.every(
        (s) =>
          s.price <= 100000 && parseInt(s.features.Memory) >= 16 && s.available && s.url.startsWith('https:'),
      ),
    )
    assert.match(response.policy.answer, /17 days/)
    assert.equal(response.policy.sources[0].id, draft.id)
    const policy = await call('/ask', { question: 'Can I return an opened laptop?', collection: 'own' })
    assert.equal(policy.sources[0].id, draft.id)
    await call('/documents/' + draft.id, { status: 'archived' }, 'PATCH', true)
    assert.equal((await both()).policy.followUpRequired, true)
  } finally {
    server.close()
    await store.close()
  }
})
