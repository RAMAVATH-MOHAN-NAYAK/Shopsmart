import { createStore } from './store.js'
import { localProductIndex } from './gemini.js'
if (!process.env.MONGODB_URI) throw Error('Set MONGODB_URI in .env first.')
const store = await createStore(process.env.MONGODB_URI)
try {
  console.log('Local product vectors updated:', await store.catalog.index(localProductIndex))
} finally {
  await store.close()
}
