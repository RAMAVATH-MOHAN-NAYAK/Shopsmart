import express from 'express'
import { shopAPI } from './shop.js'
import multer from 'multer'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { rateLimit } from 'express-rate-limit'
import { samples } from './store.js'
import { answerQuestion } from '../shared/search.js'
import {
  currentDocuments,
  field,
  ingest,
  InputError,
  maxBytes,
  metadata,
  publicDoc,
  summary,
  today,
} from '../shared/documents.js'
import { makeAI } from './gemini.js'
import { readPDF } from './pdf.js'

function equal(a, b) {
  const x = Buffer.from(a),
    y = Buffer.from(b || '')
  return !!y.length && x.length === y.length && timingSafeEqual(x, y)
}
export function createAPI(store, env = process.env, ai = makeAI(env)) {
  const router = express.Router()
  const demo = !store.persistent
  const locked = !demo || !!ai || !!env.ADMIN_TOKEN
  if (
    locked &&
    ((env.ADMIN_TOKEN || '').length < 20 ||
      (env.READER_TOKEN && (env.READER_TOKEN.length < 20 || env.ADMIN_TOKEN === env.READER_TOKEN)))
  )
    throw Error(
      'Choose distinct access tokens at least 20 characters long. ADMIN_TOKEN is required when using MongoDB or Gemini.',
    )
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 7, fieldSize: 1024 },
  })
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.headers['sec-fetch-site'] === 'cross-site')
      return res.status(403).json({ error: 'Use the application directly.' })
    next()
  })
  router.get('/health', (req, res) => res.json({ ok: true, locked, demo }))
  router.use(
    rateLimit({
      windowMs: 60000,
      limit: 160,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many requests. Wait a minute and try again.' },
    }),
  )
  router.use((req, res, next) => {
    const token = req.get('Authorization')?.match(/^Bearer (.+)$/)?.[1] || ''
    req.admin = !locked || equal(token, env.ADMIN_TOKEN)
    if (!req.admin && !equal(token, env.READER_TOKEN))
      throw new InputError('Enter a valid workspace access token.', 401)
    next()
  })
  router.use('/shop', shopAPI(store, env, ai))
  router.use(express.json({ limit: '12kb' }))
  const admin = (req, res, next) => {
    if (!req.admin) throw new InputError('Administrator access is required.', 403)
    next()
  }
  const lookup = async (id) => {
    const d = await store.get(id)
    if (!d) throw new InputError('Document not found.', 404)
    return d
  }
  router.get('/library', async (req, res) => {
    const docs = await store.list()
    const activeIds = new Set(
      [...new Set(['Global', ...docs.map((d) => d.region)])].flatMap((r) =>
        currentDocuments(docs, r).map((d) => d.id),
      ),
    )
    res.json({
      name: env.COMPANY_NAME || 'My company',
      admin: req.admin,
      locked,
      demo,
      productModel: ai?.generationModel || null,
      policyMode: 'local',
      docs: [...(demo ? samples.map(summary) : []), ...docs.filter((d) => req.admin || activeIds.has(d.id))],
    })
  })
  router.get('/documents/:id', async (req, res) => {
    const d = (demo && samples.find((s) => s.id === req.params.id)) || (await lookup(req.params.id))
    if (
      !req.admin &&
      !d.demo &&
      !currentDocuments(await store.list(), d.region).some((doc) => doc.id === d.id)
    )
      throw new InputError('Document not found.', 404)
    res.json(publicDoc(d))
  })
  router.post('/documents', admin, upload.single('file'), async (req, res) => {
    if (!req.file) throw new InputError('Attach a document.')
    const meta = metadata(req.body),
      chunks = await ingest(req.file.originalname, req.file.buffer, readPDF)
    const doc = {
      ...meta,
      id: randomUUID(),
      filename: req.file.originalname.slice(0, 180),
      status: 'pending',
      demo: false,
      uploadedAt: new Date().toISOString(),
      count: chunks.length,
      chunks,
    }
    await store.insert(doc)
    await store.audit({ action: 'upload', id: doc.id, role: 'admin' })
    res.status(201).json(summary(doc))
  })
  router.patch('/documents/:id', admin, async (req, res) => {
    const d = await lookup(req.params.id),
      status = req.body?.status
    if (!['approved', 'archived'].includes(status) || d.status === 'archived' || d.status === status)
      throw new InputError('Invalid document status change.', 409)
    const updated = { ...d, status, changedAt: new Date().toISOString() }
    await store.update(updated, d.status)
    await store.audit({ action: status, id: d.id, role: 'admin' })
    res.json(summary(updated))
  })
  router.post(
    '/ask',
    rateLimit({
      windowMs: 60000,
      limit: 30,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Please wait a minute before asking more questions.' },
    }),
    async (req, res) => {
      const region = field(req.body?.region || 'Global', 'region', 40)
      const useSamples = demo && req.body?.collection === 'demo'
      const result = await answerQuestion(req.body, useSamples ? samples : await store.relevant(region))
      await store.audit({
        action: 'ask',
        role: req.admin ? 'admin' : 'reader',
        region,
        mode: result.mode,
        confidence: result.confidence,
        sources: result.sources.map(({ id, index, version }) => ({ id, index, version })),
      })
      res.json(result)
    },
  )
  router.use((req, res) => res.status(404).json({ error: 'Unknown API route.' }))
  router.use((err, req, res, next) => {
    if (err instanceof multer.MulterError)
      return res.status(400).json({ error: 'Upload one file up to 5 MB.' })
    if (err instanceof InputError) return res.status(err.status).json({ error: err.message })
    if (err.status === 400 || err.status === 413)
      return res.status(err.status).json({ error: 'Invalid or oversized request.' })
    console.error('Request failed', err.name, err.code || '')
    res.status(500).json({ error: 'Something went wrong while processing the request. Please try again.' })
  })
  return router
}
