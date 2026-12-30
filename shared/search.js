import { currentDocuments, field } from './documents.js'

const skip = new Set(
  'a an and are am any as at be been by can could did do does for from get give going has have help how i if in include includes into is it its know long many may me more much my of on or our please policy policies rules show should so some take takes tell than that the their there these they this to us want was we what when which who why will with would you your about find explain describe receive need happen happens afters companys day days time duration information detail details allowed able available'.split(
    ' ',
  ),
)
const groups = {
  return: ['returns', 'returned', 'returning', 'sendback'],
  refund: ['refunds', 'refunded', 'reimbursement', 'reimburse', 'moneyback'],
  laptop: ['laptops', 'notebook', 'notebooks'],
  open: ['opening', 'opened', 'unboxed', 'unbox', 'unsealed'],
  phone: ['phones', 'smartphone', 'smartphones', 'mobile', 'mobiles'],
  ship: ['shipped', 'shipment', 'shipments', 'shipping', 'dispatch', 'dispatched'],
  deliver: ['delivery', 'deliveries', 'delivered'],
  cancel: ['cancellation', 'cancellations', 'cancelling', 'canceled', 'cancelled'],
  member: ['members', 'memberships', 'membership'],
  warranty: ['warranties', 'guarantee'],
  company: ['shopsmart', 'businessprofile', 'overview', 'organisation', 'organization', 'marketplace'],
  track: ['tracking', 'locate'],
  product: ['products', 'item', 'items', 'sells', 'sell', 'categories', 'category', 'selling'],
  order: ['orders', 'ordered'],
  late: ['delayed', 'delay'],
  benefit: ['benefits', 'perks'],
  seller: ['sellers', 'merchant', 'merchants'],
  damaged: ['damage', 'damages', 'broken'],
  timeline: ['timeframe', 'timelines', 'period', 'window'],
  service: ['services', 'features'],
  cost: ['fees', 'fee', 'costs', 'charge', 'charges'],
  employee: ['employees', 'staff'],
  vacation: ['leave', 'leaves', 'holidays', 'holiday', 'pto'],
  work: ['working', 'works'],
  paid: ['pay', 'payment'],
}
const synonyms = new Map(Object.entries(groups).flatMap(([term, alts]) => alts.map((t) => [t, term])))
export function terms(input) {
  const words =
    input
      .normalize('NFKC')
      .toLowerCase()
      .replace(/shop\s+smart/g, 'shopsmart')
      .replace(/money back/g, 'moneyback')
      .replace(/send (?:it |my |a |the )?back/g, 'sendback')
      .replace(/['’]s\b/g, '')
      .match(/[\p{L}\p{N}]+/gu) || []
  return words.filter((w) => !skip.has(w)).map((w) => synonyms.get(w) || w)
}
export const chunkText = (doc, c) => [doc.title, c.section, c.text].join('\n')
const vector = (words, weights) => {
  const v = new Map()
  for (const w of words) v.set(w, Math.min(3, (v.get(w) || 0) + 1))
  let norm = 0
  for (const [w, n] of v) {
    const a = (1 + Math.log(n)) * (weights.get(w) || 1)
    v.set(w, a)
    norm += a * a
  }
  for (const [w, n] of v) v.set(w, n / (Math.sqrt(norm) || 1))
  return v
}
export function rank(docs, question) {
  const rows = [],
    counts = new Map()
  for (const doc of docs)
    for (const c of doc.chunks) {
      const heading = terms(doc.title + ' ' + c.section)
      if (
        /^(about\b|who we are|our story|company profile)/i.test(c.section) ||
        /^(about\b|company overview)/i.test(doc.title)
      )
        heading.push('company')
      if (
        /\b(is|are) (an? )?[^.]{0,70}\b(company|organization|organisation|startup|manufacturer)\b/i.test(
          c.text,
        )
      )
        heading.push('company')
      const words = [...heading, ...terms(c.text)]
      for (const w of new Set(words)) counts.set(w, 1 + (counts.get(w) || 0))
      rows.push({ doc, c, words, heading })
    }
  const weights = new Map([...counts].map(([w, n]) => [w, 1 + Math.log((1 + rows.length) / (1 + n))]))
  let q = [...new Set(terms(question))]
  if (
    q.length > 1 &&
    q.includes('company') &&
    !q.every((w) =>
      [
        'company',
        'product',
        'service',
        'offer',
        'provide',
        'operations',
        'type',
        'sell',
        'main',
        'kind',
        'name',
        'business',
      ].includes(w),
    )
  )
    q = q.filter((w) => w !== 'company')
  if (q.includes('member'))
    q = q.filter((w) => !['tier', 'tiers', 'level', 'levels', 'types', 'plans'].includes(w))
  if (
    q.includes('company') &&
    q.every((w) => ['company', 'name', 'type', 'kind', 'offer', 'provide', 'business', 'main'].includes(w))
  )
    q = ['company']
  if (!q.length) return []
  const v = vector(q, weights)
  for (const row of rows) {
    const wv = vector(row.words, weights)
    const hit = q.filter((w) => wv.has(w))
    const overlap = hit.length / (q.length || 1)
    const dot = hit.reduce((s, w) => s + wv.get(w) * v.get(w), 0)
    const title = hit.filter((w) => row.heading.includes(w)).length / (q.length || 1)
    row.cover = overlap
    row.score = 0.52 * overlap + 0.28 * dot + 0.2 * title
    if (q.length === 1 && q[0] === 'company' && terms(row.c.section).includes('company')) row.score += 0.17
    // For general questions prefer the first section of a document named for that topic.
    if (q.length === 1 && row.c.index === 0 && terms(row.doc.title).includes(q[0])) row.score += 0.22
    if (
      q.length === 1 &&
      q[0] === 'product' &&
      row.words.includes('company') &&
      /sell|categor|offer/i.test(row.c.text)
    )
      row.score += 0.34
    if (
      q.includes('member') &&
      row.words.includes('basic') &&
      row.words.includes('premium') &&
      !q.includes('prime')
    )
      row.score += 0.24
    if (q.includes('ship') && row.heading.includes('deliver') && !q.includes('cancel')) row.score += 0.1
    if (
      /\b(how long|when|timeline|how many days|time frame|time period|how soon)\b/i.test(question) &&
      /\d/.test(row.c.text)
    )
      row.score += 0.17
    row.valid = overlap >= 0.6 && (hit.length >= 2 || q.length === 1)
    // A product, condition or date absent from all sources should not be silently assumed.
    if (
      q.some(
        (w) =>
          !counts.has(w) &&
          ![
            'timeline',
            'benefit',
            'offer',
            'provide',
            'process',
            'request',
            'apply',
            'start',
            'main',
            'work',
            'kind',
            'type',
            'name',
            'business',
            'rule',
            'possible',
            'eligible',
            'eligibility',
            'limit',
            'maximum',
            'minimum',
            'allow',
            'back',
            'still',
            'sell',
            'available',
            'like',
            'generally',
            'usually',
            'normal',
            'conditions',
            'options',
            'new',
            'need',
            'store',
            'shop',
            'purchase',
            'bought',
            'buy',
            'find',
            'per',
            'year',
            'limit',
            'without',
            'steps',
            'using',
            'procedure',
            'based',
            'takes',
            'please',
            'give',
            'read',
            'summary',
            'products',
            'learn',
            'during',
            'full',
            'latest',
            'required',
            'support',
            'offered',
            'general',
          ].includes(w),
      )
    )
      row.valid = false
    if (
      q.some(
        (w) =>
          [
            'laptop',
            'phone',
            'after',
            'before',
            'prime',
            'premium',
            'basic',
            'free',
            'cancel',
            'warranty',
            'refund',
            'seller',
            'vacation',
            'track',
            'return',
          ].includes(w) && !hit.includes(w),
      )
    )
      row.valid = false
    if (
      q.some((w) => ['ship', 'open', 'damaged', 'deliver', 'before', 'after'].includes(w) && !hit.includes(w))
    )
      row.valid = false
    if (
      q.includes('company') &&
      q.length === 1 &&
      !row.heading.includes('company') &&
      !/\b(company|organization|organisation|business|startup|manufacturer)\b/i.test(row.c.text)
    )
      row.valid = false
  }
  return rows.sort((a, b) => b.score - a.score)
}
export function unknown(message) {
  return {
    answer:
      message ||
      'I couldn’t verify that in the current policies. Try naming a product or policy, or ask an administrator to add the relevant document.',
    confidence: 'LOW',
    sources: [],
    followUpRequired: true,
    mode: 'unanswered',
  }
}
function source({ doc, c }) {
  return {
    id: doc.id,
    document: doc.title,
    version: doc.version,
    region: doc.region,
    effective: doc.effective,
    section: c.section,
    index: c.index,
    excerpt: c.text,
    demo: !!doc.demo,
  }
}
function sentenceExcerpt(text, q) {
  if (text.length < 460) return text
  const sentences = text.match(/[^.!?]+(?:[.!?]+|$)/g) || [text]
  const score = (s) => terms(s).filter((w) => q.includes(w)).length
  const best = sentences.reduce((a, s, i) => (score(s) > score(sentences[a]) ? i : a), 0)
  return sentences
    .slice(Math.max(0, best - 1), best + 2)
    .join('')
    .trim()
}
export async function answerQuestion(request, all) {
  const question = field(request?.question?.replace?.(/\s+/g, ' ') ?? '', 'question', 600)
  const region = field(request.region || 'Global', 'region', 40)
  let docs = currentDocuments(all, region)
  if (request.docId) docs = docs.filter((d) => d.id === request.docId)
  if (!docs.length)
    return unknown(
      'No approved document is active for this selection. Check the region and effective date in the library.',
    )
  if (
    !request.docId &&
    /\b(policies|documents|company policy|policy library)\b/i.test(question) &&
    terms(question).every((w) =>
      [
        'company',
        'all',
        'list',
        'access',
        'view',
        'read',
        'available',
        'see',
        'browse',
        'where',
        'locate',
        'different',
        'types',
        'kinds',
      ].includes(w),
    )
  ) {
    const shown = docs.slice(0, 8)
    return {
      answer:
        'There ' +
        (docs.length === 1 ? 'is 1 active document' : 'are ' + docs.length + ' active documents') +
        ' for ' +
        region +
        '. Open a source below to read it' +
        (docs.length > 8 ? ', or browse the full policy library.' : '.'),
      sources: shown.map((doc) => source({ doc, c: doc.chunks[0] })),
      confidence: 'HIGH',
      followUpRequired: false,
      mode: 'catalog',
    }
  }
  const ranked = rank(docs, question)
  const matches = ranked.filter((x) => x.valid)
  if (!matches.length) return unknown()
  const first = matches[0],
    other = matches.find((m) => m.doc.id !== first.doc.id && m.score >= first.score - 0.065)
  if (other)
    return {
      ...unknown('I found more than one relevant policy. Select a document below or narrow your question.'),
      sources: [source(first), source(other)],
    }
  return {
    answer: sentenceExcerpt(first.c.text, terms(question)),
    confidence: first.cover === 1 && first.score >= 0.64 ? 'HIGH' : 'MEDIUM',
    sources: [source(first)],
    followUpRequired: false,
    mode: 'excerpt',
  }
}
