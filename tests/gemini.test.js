import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import express from 'express'
import { createAPI } from '../server/app.js'
import { createStore } from '../server/store.js'
import { makeAI } from '../server/gemini.js'
import { productAnswer, splitRequest } from '../server/product-rag.js'

test('Only public product candidates and structured criteria reach the Gemini endpoint', async () => {
  const store = await createStore()
  const requests = []
  const key = randomUUID()
  const ai = makeAI({ GEMINI_API_KEY: key }, async (url, init) => {
    const request = JSON.parse(init.body)
    const value = JSON.parse(request.contents[0].parts[0].text)
    requests.push({ url, init, request, value })
    const choices = [
      { id: value.products[0].id, reason: 'This model matches your requested laptop specifications.' },
    ]
    return Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ choices }) }] } }],
    })
  })
  const token = randomUUID()
  const server = express()
    .use('/api', createAPI(store, { ADMIN_TOKEN: token }, ai))
    .listen(0, '127.0.0.1')
  await once(server, 'listening')
  async function send(route, body, method = 'POST') {
    const headers = { Authorization: 'Bearer ' + token }
    if (!(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(body)
    }
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + route, {
      method,
      headers,
      body,
    })
    assert.ok(response.ok, route + ' failed with ' + response.status)
    return response.json()
  }
  try {
    const form = new FormData()
    form.set(
      'file',
      new Blob([
        '# Opened devices\nCustomers can return an opened laptop within 17 days of delivery. Internal code POLICY_CANARY.',
      ]),
      'private.md',
    )
    for (const [k, v] of Object.entries({
      title: 'Laptop returns',
      category: 'Returns',
      region: 'Global',
      version: '1',
      effective: '2024-01-01',
    }))
      form.set(k, v)
    const doc = await send('documents', form)
    await send('documents/' + doc.id, { status: 'approved' }, 'PATCH')
    const local = await send('ask', { question: 'Can I return an opened laptop?' })
    assert.equal(local.sources[0].id, doc.id)
    assert.match(local.answer, /POLICY_CANARY/)
    const redirected = await send('shop/ask', { query: 'What is the return policy for opened laptops?' })
    assert.equal(redirected.policy.sources[0].id, doc.id)
    assert.equal(redirected.provider, 'Local')
    assert.ok((await store.catalog.index(ai)) > 0)
    assert.equal(requests.length, 0)
    const mixed = await send('shop/ask', {
      query:
        'Find a laptop under $1,000 with 16GB RAM for CHAT_CANARY and explain the return policy for an opened laptop QUESTION_CANARY',
      history: ['HISTORY_CANARY'],
    })
    assert.equal(mixed.provider, 'Gemini')
    assert.equal(mixed.retrieval, 'hybrid')
    assert.equal(mixed.policy.sources[0].id, doc.id)
    assert.match(mixed.policy.answer, /17 days/)
    assert.equal(requests.length, 1)
    const { url, init, value, request } = requests[0]
    assert.equal(
      url,
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent',
    )
    assert.equal(init.headers['x-goog-api-key'], key)
    assert.equal(request.generationConfig.responseMimeType, 'application/json')
    assert.doesNotMatch(init.body, /CANARY|private\.md/)
    for (const secret of [key, token, doc.id]) assert.equal(init.body.includes(secret), false)
    assert.deepEqual(Object.keys(value).sort(), ['criteria', 'products'])
    assert.equal(value.criteria.minMemoryGB, 16)
    assert.equal(value.criteria.maxPriceUSD, 1000)
    assert.ok(value.products.length <= 8 && value.products.every((p) => p.priceUSD <= 1000))
    assert.equal(mixed.sources[0].id, value.products[0].id)
  } finally {
    server.close()
    await store.close()
  }
})

test('Missing key, invalid model, network error or rate limit keep product facts available', async () => {
  assert.equal(makeAI({}), null)
  assert.throws(() => makeAI({ GEMINI_API_KEY: 'fixture', GEMINI_MODEL: 'bad/path' }))
  const store = await createStore()
  const body = { query: 'Find a laptop under $1,000' }
  let count = 0
  const limited = makeAI({ GEMINI_API_KEY: 'fixture' }, async () => {
    count++
    return new Response(null, { status: 429 })
  })
  const timeout = makeAI({ GEMINI_API_KEY: 'fixture' }, async () => {
    throw Error('timeout')
  })
  const malformed = makeAI({ GEMINI_API_KEY: 'fixture' }, async () => Response.json({ candidates: [] }))
  for (const ai of [null, timeout, malformed, limited, limited]) {
    const response = await productAnswer({ store, body, ai })
    assert.equal(response.provider, 'Local')
    assert.ok(response.sources.length > 0)
    assert.ok(response.sources.every((p) => p.available && p.price <= 100000))
  }
  assert.equal(count, 1)
  await store.close()
})
test('Standalone policy questions bypass shopping and mixed questions retain price constraints', () => {
  for (const q of [
    'Can I return headphones?',
    'Compare the return policies for laptops',
    'Compare warranties for phones',
    'How much annual leave do employees get?',
    'Show me the policy for purchases under $300',
    'How do I get a refund for orders under $100?',
    'What is the company policy on laptops and phones?',
  ]) {
    assert.equal(splitRequest(q).product, '')
  }
  assert.equal(splitRequest('A laptop under $900 and its return policy').product, 'A laptop under $900')
  assert.equal(splitRequest('Explain returns and recommend headphones').product, 'recommend headphones')
})
