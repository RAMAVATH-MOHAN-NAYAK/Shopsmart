import express from 'express'
import compression from 'compression'
import { scheduleCatalog } from './catalog.js'
import { makeAI } from './gemini.js'
import { fileURLToPath } from 'node:url'
import { createAPI } from './app.js'
import { createStore } from './store.js'

const dev = process.argv.includes('--dev')
const env = process.env
const port = Number(env.PORT || 5000)
const host = env.HOST || (env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1')
if (!['127.0.0.1', 'localhost', '::1'].includes(host) && (dev || !env.ADMIN_TOKEN))
  throw Error('External hosting requires a production build and ADMIN_TOKEN.')
const store = await createStore(env.MONGODB_URI)
const app = express()
app.disable('x-powered-by')
if (env.RENDER === 'true') app.set('trust proxy', 1)
app.use(compression())
const ai = makeAI(env)
app.use('/api', createAPI(store, env, ai))
await store.catalog.init()
const stop = scheduleCatalog(store.catalog, env, ai)
if (dev) {
  const { createServer } = await import('vite')
  const vite = await createServer({
    server: { middlewareMode: true, hmr: { host: '127.0.0.1' } },
    appType: 'spa',
  })
  app.use(vite.middlewares)
} else {
  app.use(express.static(fileURLToPath(new URL('../dist', import.meta.url))))
}
const server = app.listen(port, host, () => {
  console.log('ShopSmart AI running at http://' + host + ':' + port)
  console.log(
    store.persistent
      ? 'MongoDB connected.'
      : 'Demo mode. Uploaded documents are held in memory until restart.',
  )
})
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    stop()
    server.close(async () => {
      await store.close()
      process.exit(0)
    })
  })
