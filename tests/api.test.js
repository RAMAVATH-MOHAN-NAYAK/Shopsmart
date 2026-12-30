import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { MongoClient } from 'mongodb'
import express from 'express'
import { createAPI } from '../server/app.js'
import { applicationDatabase, createStore, openWebStore } from '../server/store.js'
import { readFile } from 'node:fs/promises'

test('Cluster-only URIs use shopsmart and named databases are preserved', () => {
  for (const uri of [
    'mongodb+srv://cluster.example.net/',
    'mongodb+srv://cluster.example.net/?retryWrites=true&w=majority',
    'mongodb+srv://cluster.example.net?authSource=admin',
    'mongodb://127.0.0.1:27017',
  ]) assert.equal(applicationDatabase(uri), 'shopsmart')
  for (const uri of [
    'mongodb+srv://cluster.example.net/project?authSource=admin',
    'mongodb://localhost:27017,localhost:27018/custom?replicaSet=rs0',
    'mongodb://localhost:27017/test',
  ]) assert.equal(applicationDatabase(uri), undefined)
})

test('Failed database setup only falls back for explicitly enabled, locked demos', async (t) => {
  const invalid = { MONGODB_URI: 'invalid-uri' }
  const token = randomUUID()
  await assert.rejects(openWebStore({ ...invalid, ADMIN_TOKEN: token }), /MongoDB startup failed/)
  await assert.rejects(openWebStore({ ...invalid, ALLOW_DEMO_FALLBACK: 'true' }), /MongoDB startup failed/)
  const env = { ...invalid, ALLOW_DEMO_FALLBACK: 'true', ADMIN_TOKEN: token }
  const store = await openWebStore(env)
  const app = express().use('/api', createAPI(store, env))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => { server.close(); await store.close() })
  const root = 'http://127.0.0.1:' + server.address().port + '/api'
  const response = await fetch(root + '/health')
  assert.deepEqual(await response.json(), { ok: true, locked: true, demo: true })
  assert.equal((await fetch(root + '/library')).status, 401)
  assert.ok((await store.catalog.list()).length > 1000)
})

async function exercise(t, uri) {
  const admin = randomUUID(),
    reader = randomUUID()
  const store = await createStore(uri)
  const app = express()
  app.use('/api', createAPI(store, { ADMIN_TOKEN: admin, READER_TOKEN: reader }))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.close()
    await store.close()
  })
  async function call(path, method = 'GET', body, token = reader, status = 200) {
    const headers = { Authorization: 'Bearer ' + token }
    if (body && !(body instanceof FormData)) {
      body = JSON.stringify(body)
      headers['Content-Type'] = 'application/json'
    }
    const r = await fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
      method,
      body,
      headers,
    })
    const data = await r.json()
    assert.equal(r.status, status, path + ' ' + JSON.stringify(data))
    return data
  }
  const upload = async (version = '1', effective = '2025-01-01') => {
    const form = new FormData()
    for (const [k, v] of Object.entries({
      version,
      effective,
      title: 'Northwind guide',
      region: 'Global',
      category: 'Company',
    }))
      form.append(k, v)
    form.append('file', new Blob([await readFile('samples/company-guide.md')]), 'guide.md')
    return form
  }
  const query = { question: 'How many days of annual leave do employees get?' }
  await call('/library', 'GET', null, 'wrong', 401)
  await call('/documents', 'POST', await upload(), reader, 403)
  const row = await call('/documents', 'POST', await upload(), admin, 201)
  assert.equal(row.status, 'pending')
  await call('/documents', 'POST', await upload(), admin, 409)
  const path = '/documents/' + row.id
  await call(path, 'GET', null, reader, 404)
  assert.equal((await call('/ask', 'POST', query)).sources.length, 0)
  await call(path, 'PATCH', { status: 'approved' }, reader, 403)
  await call(path, 'PATCH', { status: 'approved' }, admin)
  assert.match((await call('/ask', 'POST', query)).answer, /18 days/)
  assert.match((await call('/ask', 'POST', { question: 'What does the company do?' })).answer, /bicycle/)
  assert.equal(
    (await call('/ask', 'POST', { question: 'Can I return an opened laptop?' })).followUpRequired,
    true,
  )
  const demo = await call('/ask', 'POST', {
    question: 'Can I return an opened laptop?',
    collection: 'demo',
  })
  assert.equal(demo.followUpRequired, !!uri)
  const v2 = await call('/documents', 'POST', await upload('2', '2026-01-01'), admin, 201)
  await call('/documents/' + v2.id, 'PATCH', { status: 'approved' }, admin)
  assert.equal((await call('/ask', 'POST', query)).sources[0].version, '2')
  await call(path, 'GET', null, reader, 404)
  assert.equal((await call('/library')).docs.filter((d) => !d.demo).length, 1)
  const retrieved = await call('/documents/' + v2.id)
  assert.ok(!('embedding' in retrieved.chunks[0]))
  if (uri) {
    const reopened = await createStore(uri)
    try {
      assert.equal((await reopened.get(v2.id)).version, '2')
    } finally {
      await reopened.close()
    }
  }
  await call('/documents/' + v2.id, 'PATCH', { status: 'archived' }, admin)
  assert.equal((await call('/ask', 'POST', query)).sources[0].version, '1')
  await call(path, 'PATCH', { status: 'archived' }, admin)
  assert.equal((await call('/ask', 'POST', query)).followUpRequired, true)
  await call('/ask', 'POST', { question: '' }, reader, 400)
}
test('Express approval, readers, scope, revisions and archiving', (t) => exercise(t))
test(
  'MongoDB persistence, indexes and access control',
  { skip: !process.env.TEST_MONGODB_URI },
  async (t) => {
    const url = new URL(process.env.TEST_MONGODB_URI)
    const dbName = 'policy_test_' + randomUUID().replaceAll('-', '')
    url.pathname = '/' + dbName
    try {
      await exercise(t, url.href)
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
