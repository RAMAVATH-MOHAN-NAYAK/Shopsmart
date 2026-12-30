import { splitRequest } from '../shared/routing.js'
export { splitRequest } from '../shared/routing.js'
import { suggest, parseIntent, explain } from '../shared/assistant.js'
import { money, retailer } from '../shared/market.js'
import { answerQuestion, unknown } from '../shared/search.js'
import { samples } from '../shared/examples.js'
import { field } from '../shared/documents.js'
import { productText } from './feeds.js'

function cosine(a, b) {
  if (!a?.length || b?.length !== a.length) return 0
  let x = 0,
    y = 0,
    d = 0
  for (let i = 0; i < a.length; i++) {
    x += a[i] * a[i]
    y += b[i] * b[i]
    d += a[i] * b[i]
  }
  return d / (Math.sqrt(x * y) || 1)
}
const tokens = (str) =>
  str
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)
    ?.filter(
      (w) =>
        w.length > 2 &&
        !/^(the|and|how|from|your|for|its|can|which|what|show|with|best|would|this|find|you|are|these|under|than|less|suggest|please|recommend|give|need|want|price|products?|about|one|some|any)$/.test(
          w,
        ),
    ) || []
// Retrieval uses exact term frequencies and IDF, then optionally adds dense-vector similarity.
function lexical(query, rows) {
  const words = [...new Set(tokens(query))]
  const fields = rows.map((p) => tokens(productText(p)))
  const df = new Map(words.map((w) => [w, fields.filter((f) => f.includes(w)).length]))
  return rows.map((p, i) => {
    const wordsHere = fields[i]
    return words.reduce((n, w) => {
      const tf = wordsHere.filter((t) => t === w).length
      return (
        n +
        (Math.log(1 + (rows.length - df.get(w) + 0.5) / (df.get(w) + 0.5)) * tf * 2.2) /
          (tf + 1.2 * (0.25 + (0.75 * wordsHere.length) / 70))
      )
    }, 0)
  })
}
function policyQuery(q, type) {
  const subject =
    {
      Laptops: 'laptop',
      Smartphones: 'smartphone',
      Tablets: 'tablet',
      Shoes: 'shoes',
      Kitchen: 'appliance',
      Audio: 'headphones',
      Reading: 'book',
      Watches: 'watch',
    }[type] || 'product'
  const detail = /\b(opened|unboxed|unsealed)\b/i.test(q)
    ? 'opened '
    : /\bunopened\b/i.test(q)
      ? 'unopened '
      : ''
  const describe = (adj = '') => {
    const name = adj + subject
    if (subject === 'shoes' || subject === 'headphones') return name
    return (/^[aeiou]/.test(name) ? 'an ' : 'a ') + name
  }
  if (/\bwarrant(?:y|ies)\b/i.test(q)) return 'What is the warranty period for ' + describe() + '?'
  if (/\brefund/i.test(q)) return 'What is the refund timeline for ' + describe() + '?'
  if (/\b(ship|delivery)/i.test(q)) return 'What is the shipping policy for ' + describe() + '?'
  if (/\bmember/i.test(q)) return 'What are the membership benefits?'
  if (/\bcancel/i.test(q))
    return 'Can I cancel an order' + (/after shipment|after shipping/i.test(q) ? ' after shipment' : '') + '?'
  if (/\breturns?\b/i.test(q)) return 'Can I return ' + describe(detail) + '?'
  return q
}
export async function productAnswer({ body, store, orders = [], ai }) {
  const question = field(body?.query, 'query', 500)
  const { product, policy } = splitRequest(question)
  const policyOnly = !!policy && !product
  const rows = policyOnly ? [] : await store.catalog.list({ vectors: !!ai })
  const history = Array.isArray(body.history)
    ? body.history.filter((q) => typeof q === 'string' && q.length <= 500).slice(-4)
    : []
  let previous = {}
  for (const old of history) previous = parseIntent(splitRequest(old).product, rows, previous)
  const ranks = lexical(product, rows)
  const ids = new Map(),
    denseScores = new Map()
  let vector = null
  if (ai && rows.some((p) => p.embedding && p.embeddingKey === ai.model + ':' + p.fingerprint)) {
    try {
      vector = (await ai.embed([product]))[0]
    } catch {}
  }
  for (const [i, p] of rows.entries()) {
    const dense =
      vector && p.embeddingKey === ai.model + ':' + p.fingerprint ? cosine(vector, p.embedding) : 0
    denseScores.set(p.id, dense)
    const lexicalWeight = Math.min(0.55, ranks[i] / 12)
    ids.set(p.id, Math.max(dense, 0) + lexicalWeight)
  }
  const { items, intent } = suggest(product, rows, orders, previous, false, ids)
  // Avoid presenting unrelated books and products just because their category matched.
  const topics = product.match(
    /\b(?:books?|novels?)\s+(?:about|on|covering)\s+(.+?)(?:\s+(?:under|below|up to)\b|$)/i,
  )
  const topicTokens = topics ? tokens(topics[1]) : []
  const unique = new Set()
  const shortlist = items
    .filter((p) => {
      if (
        topicTokens.length &&
        !topicTokens.every((t) => productText(p).toLowerCase().includes(t)) &&
        (denseScores.get(p.id) || 0) < 0.65
      )
        return false
      const name = p.full.toLowerCase()
      if (unique.has(name)) return false
      unique.add(name)
      return true
    })
    .slice(0, 10)
  const limit = /compare two/i.test(product) ? 2 : 3
  let generated = null
  // Do not treat a standalone policy lookup as a recommendation request.
  const shopping = !policyOnly
  if (ai && shopping && shortlist.length) {
    try {
      generated = await ai.products(product, shortlist, intent)
    } catch {}
  }
  const choices = generated?.length
    ? generated.slice(0, limit)
    : (shopping ? shortlist : []).slice(0, limit).map((p) => ({ id: p.id, reason: explain(p, intent) }))
  const sources = choices.map((c) => {
    const p = shortlist.find((row) => row.id === c.id)
    return {
      id: p.id,
      title: p.title,
      merchant: retailer(p),
      url: p.url,
      price: p.price,
      variant: p.variant,
      checkedAt: p.checkedAt,
      available: p.available,
      excerpt: p.description.slice(0, 240) || p.full,
      features: p.features,
    }
  })
  const answer =
    sources.map((p, i) => p.title + ' — ' + money(p.price) + '. ' + choices[i].reason).join('\n') ||
    'No available match could be verified.'
  const mode = generated?.length ? 'generated' : 'extractive'
  const result = {
    answer,
    choices,
    intent,
    sources,
    mode,
    provider: generated?.length ? 'Gemini' : 'Local',
    retrieval: vector ? 'hybrid' : 'lexical',
  }
  if (policy) {
    const region = field(body.region || 'Global', 'region', 40)
    const sample = !store.persistent && body.collection === 'demo'
    const query = policyOnly ? policy : policyQuery(policy, intent.type || items[0]?.group)
    result.policyQuestion = query
    result.policyCollection = sample ? 'Sample policies' : 'My documents'
    try {
      result.policy = await answerQuestion(
        { question: query, region, docId: body.docId },
        sample ? samples : await store.relevant(region),
      )
    } catch {
      result.policy = unknown(
        'The policy lookup is unavailable. Check your documents in Knowledge Assistant.',
      )
    }
  }
  if (policyOnly) {
    result.answer = result.policy.answer
    result.mode = result.policy.mode
  }
  await store.audit({
    action: policyOnly ? 'ask' : 'product-rag',
    mode: result.mode,
    productIds: choices.map((c) => c.id),
    retrieval: result.retrieval,
    policySources: result.policy?.sources.map((s) => s.id) || [],
  })
  return result
}
