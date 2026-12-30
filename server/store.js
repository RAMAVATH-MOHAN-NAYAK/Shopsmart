import { createCatalog } from './catalog.js'
import { MongoClient } from 'mongodb'
import { checkDuplicate, InputError, summary, today } from '../shared/documents.js'
import { samples } from '../shared/examples.js'

// Preserve a database named in the URI. Bare Atlas connection strings should
// use ShopSmart's own database without changing the authentication database.
export function applicationDatabase(uri) {
  return /^mongodb(?:\+srv)?:\/\/[^/?#]+\/[^/?#]+/i.test(uri) ? undefined : 'shopsmart'
}

export async function createStore(uri) {
  let db,
    client,
    memory = []
  if (uri) {
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 6000 })
    try {
      await client.connect()
      db = client.db(applicationDatabase(uri))
      const docs = db.collection('policies')
      await docs.createIndex({ id: 1 }, { unique: true })
      await docs.createIndex({ key: 1, scope: 1, version: 1 }, { unique: true })
      await docs.createIndex({ key: 1, scope: 1, effective: 1 }, { unique: true })
      await docs.createIndex({ status: 1, scope: 1, effective: -1 })
      await db.collection('audit').createIndex({ at: 1 }, { expireAfterSeconds: 30 * 86400 })
      await db.collection('shopping_sessions').createIndex({ changed: 1 }, { expireAfterSeconds: 30 * 86400 })
    } catch (err) {
      await client.close().catch(() => {})
      throw err
    }
  }
  const col = db?.collection('policies')
  const shoppers = db?.collection('shopping_sessions'),
    guests = new Map()
  return {
    persistent: !!db,
    catalog: createCatalog(db),
    async state(id) {
      const old = shoppers
        ? await shoppers.findOne({ _id: id }, { projection: { _id: 0, changed: 0 } })
        : guests.get(id)
      return structuredClone(old || { revision: 0, orders: [], cart: [] })
    },
    async commit(id, state) {
      const next = { ...state, revision: state.revision + 1 }
      if (!shoppers) {
        if ((guests.get(id)?.revision || 0) !== state.revision) return false
        guests.set(id, next)
        return true
      }
      try {
        const r = await shoppers.replaceOne(
          { _id: id, revision: state.revision },
          { _id: id, ...next, changed: new Date() },
          { upsert: state.revision === 0 },
        )
        return !!(r.modifiedCount || r.upsertedCount)
      } catch (e) {
        if (e.code === 11000) return false
        throw e
      }
    },
    async list() {
      return col ? col.find({}, { projection: { _id: 0, chunks: 0 } }).toArray() : memory.map(summary)
    },
    async relevant(region) {
      return col
        ? col
            .find(
              {
                status: 'approved',
                scope: { $in: ['global', region.toLowerCase()] },
                effective: { $lte: today() },
              },
              { projection: { _id: 0 } },
            )
            .toArray()
        : memory
    },
    async get(id) {
      return col ? col.findOne({ id }, { projection: { _id: 0 } }) : memory.find((d) => d.id === id)
    },
    async insert(d) {
      if (col) {
        try {
          await col.insertOne({ ...d })
        } catch (e) {
          if (e.code === 11000)
            throw new InputError(
              'This version or effective date already exists for that title and region.',
              409,
            )
          throw e
        }
      } else {
        checkDuplicate(d, memory)
        memory.push(d)
      }
    },
    async update(doc, previous) {
      if (col) {
        const r = await col.replaceOne({ id: doc.id, status: previous }, doc)
        if (!r.matchedCount) throw new InputError('Status changed. Refresh your library.', 409)
      } else {
        const i = memory.findIndex((d) => d.id === doc.id && d.status === previous)
        if (i < 0) throw new InputError('Status changed. Refresh your library.', 409)
        memory[i] = doc
      }
    },
    async audit(event) {
      if (db) await db.collection('audit').insertOne({ ...event, at: new Date() })
    },
    async close() {
      await client?.close()
    },
  }
}
// Opt in only for a locked demo. Never switch a running service between
// persistent and temporary data during a request.
export async function openWebStore(env) {
  try {
    return await createStore(env.MONGODB_URI)
  } catch {
    // Driver errors may contain hostnames or credentials. Never log the URI.
    if (env.ALLOW_DEMO_FALLBACK !== 'true' || (env.ADMIN_TOKEN || '').length < 20) {
      throw new Error('MongoDB startup failed. Check MONGODB_URI, Atlas network access and database permissions.')
    }
    console.warn('MongoDB unavailable at startup. Using temporary demo storage until the next restart.')
    return createStore()
  }
}

export { samples }
