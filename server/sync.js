import { createStore } from './store.js'
import { optionsFor } from './catalog.js'
import { makeAI } from './gemini.js'
if (!process.env.MONGODB_URI) throw Error('Configure MONGODB_URI in .env for a persistent catalog.')
const store = await createStore(process.env.MONGODB_URI)
try {
  const result = await store.catalog.sync(optionsFor(process.env))
  console.table(result.results)
  if (!result.results.some((r) => r.success)) process.exitCode = 1
  const rows = await store.catalog.list()
  console.table(
    Object.entries(Object.groupBy(rows, (p) => p.category)).map(([category, a]) => ({
      category,
      count: a.length,
      available: a.filter((p) => p.available).length,
    })),
  )
  const ai = makeAI()
  if (ai) console.log('New product embeddings:', await store.catalog.index(ai))
} finally {
  await store.close()
}
