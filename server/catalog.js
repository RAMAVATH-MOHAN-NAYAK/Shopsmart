import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { randomUUID } from 'node:crypto'
import { feeds, fetchSource, productText } from './feeds.js'

// The bundle is only read on first import, never to answer a product query.
export const readSnapshot = () =>
  JSON.parse(gunzipSync(readFileSync(new URL('../data/catalog.json.gz', import.meta.url))).toString('utf8'))
const projection = { _id: 0, active: 0, batch: 0, embedding: 0, embeddingKey: 0, fingerprint: 0 }
const withoutInternals = (p) =>
  Object.fromEntries(Object.entries(p).filter(([k]) => !Object.hasOwn(projection, k)))
export function createCatalog(db) {
  const products = db?.collection('products'),
    meta = db?.collection('catalog_state')
  const memory = new Map()
  let report = {},
    running = null,
    initializing = null,
    embeddingTask = null
  const save = async (rows) => {
    if (!rows.length) return
    if (products)
      await products.bulkWrite(
        rows.map((p) => ({ updateOne: { filter: { id: p.id }, update: { $set: p }, upsert: true } })),
        { ordered: false },
      )
    else for (const row of rows) memory.set(row.id, { ...memory.get(row.id), ...row })
  }
  const setReport = async (data) => {
    report = data
    if (meta) await meta.updateOne({ _id: 'current' }, { $set: data }, { upsert: true })
  }
  const status = async () =>
    meta ? (await meta.findOne({ _id: 'current' }, { projection: { _id: 0 } })) || {} : report
  async function start() {
    if (products) {
      await products.createIndex({ id: 1 }, { unique: true })
      await products.createIndex({ active: 1, category: 1, group: 1, price: 1 })
      await products.createIndex({ source: 1, batch: 1 })
      await products.createIndex({ available: 1, brand: 1 })
    }
    if (products ? await products.findOne({ active: true }, { projection: { _id: 1 } }) : memory.size) return
    const { products: seed, at } = readSnapshot()
    await save(seed.map((row) => ({ ...row, active: true, checkedAt: at, batch: 'seed', stale: true })))
    await setReport({ seededAt: at, at: null, results: [] })
  }
  function init() {
    return (initializing ??= start().catch((e) => {
      initializing = null
      throw e
    }))
  }
  async function list({ vectors = false, ids } = {}) {
    await init()
    const rows = products
      ? await products
          .find(
            { active: true, ...(ids ? { id: { $in: ids } } : {}) },
            { projection: vectors ? { _id: 0 } : projection },
          )
          .toArray()
      : [...memory.values()].filter((p) => p.active && (!ids || ids.includes(p.id)))
    return rows.map((p) => ({
      ...(!products && !vectors ? withoutInternals(p) : p),
      live:
        p.batch !== 'seed' && !!p.checkedAt && !p.stale && Date.now() - Date.parse(p.checkedAt) < 86400000,
    }))
  }
  async function refresh({ sources = Object.keys(feeds), fetcher = fetch, pages = 1 } = {}) {
    await init()
    const batch = randomUUID(),
      at = new Date().toISOString(),
      queue = [...sources],
      results = []
    // Limit parallel requests, and never retire records based on an incomplete/failed response.
    async function worker() {
      while (queue.length) {
        const source = queue.shift()
        let rows
        try {
          rows = await fetchSource(source, { fetcher, pages })
        } catch (e) {
          if (products) await products.updateMany({ source, active: true }, { $set: { stale: true } })
          else for (const p of memory.values()) if (p.source === source) p.stale = true
          results.push({
            source,
            success: false,
            error: /^HTTP \d+$/.test(e.message) ? e.message : 'Feed unavailable or invalid',
          })
          continue
        }
        const stamped = rows.map((p) => ({ ...p, batch, active: true, checkedAt: at, stale: false }))
        await save(stamped)
        if (products)
          await products.updateMany(
            { source, batch: { $ne: batch }, active: true },
            { $set: { active: false, available: false } },
          )
        else
          for (const p of memory.values())
            if (p.source === source && p.batch !== batch) {
              p.active = false
              p.available = false
            }
        results.push({ source, success: true, count: rows.length })
      }
    }
    await Promise.all(Array.from({ length: 5 }, () => worker()))
    const outcome = { at, results: results.sort((a, b) => a.source.localeCompare(b.source)), pages }
    await setReport(outcome)
    return outcome
  }
  function sync(options = {}) {
    return (running ??= refresh(options).finally(() => {
      running = null
    }))
  }
  async function buildIndex(ai) {
    if (!ai) return 0
    const all = await list({ vectors: true })
    const todo = all.filter((p) => !p.embedding || p.embeddingKey !== ai.model + ':' + p.fingerprint)
    for (let pos = 0; pos < todo.length; pos += 32) {
      const batch = todo.slice(pos, pos + 32)
      const vectors = await ai.embed(batch.map(productText))
      const ops = batch.map((p, i) => ({
        updateOne: {
          filter: { id: p.id, fingerprint: p.fingerprint },
          update: { $set: { embedding: vectors[i], embeddingKey: ai.model + ':' + p.fingerprint } },
        },
      }))
      if (products) await products.bulkWrite(ops)
      else
        for (const { updateOne: op } of ops) {
          const target = memory.get(op.filter.id)
          if (target?.fingerprint === op.filter.fingerprint) Object.assign(target, op.update.$set)
        }
    }
    return todo.length
  }
  function index(ai) {
    return (embeddingTask ??= buildIndex(ai).finally(() => {
      embeddingTask = null
    }))
  }
  async function view() {
    const rows = await list(),
      last = await status()
    return {
      products: rows,
      at: last.at,
      seededAt: last.seededAt,
      results: last.results || [],
      syncing: !!running,
      indexing: !!embeddingTask,
      storage: db ? 'MongoDB' : 'Temporary memory',
    }
  }
  return {
    init,
    list,
    view,
    sync,
    status,
    index,
    get busy() {
      return !!running || !!embeddingTask
    },
  }
}
export const optionsFor = (env) => ({
  pages: Math.max(1, Math.min(10, parseInt(env.CATALOG_PAGES, 10) || 1)),
})
export function scheduleCatalog(catalog, env, ai) {
  const mins = env.CATALOG_SYNC_MINUTES === '0' ? 0 : Math.max(10, parseInt(env.CATALOG_SYNC_MINUTES) || 60)
  let indexed = false
  const check = async () => {
    if (catalog.busy) return
    const last = await catalog.status()
    if (mins && (!last.at || Date.now() - Date.parse(last.at) >= 60000 * mins)) {
      const outcome = await catalog.sync(optionsFor(env))
      console.log(
        'Retailer feeds refreshed:',
        outcome.results.filter((x) => x.success).length,
        'of',
        outcome.results.length,
      )
      indexed = false
    }
    if (ai && !indexed) {
      await catalog.index(ai)
      indexed = true
    }
  }
  const run = () =>
    check().catch((e) =>
      console.warn('Background sync or embedding failed. Last saved records remain available.', e.name),
    )
  run()
  const timer = mins ? setInterval(run, 60000 * Math.min(10, mins)) : null
  timer?.unref()
  return () => clearInterval(timer)
}
