import { money, inventory } from './market.js'
const tokenize = (q) => q.toLowerCase().match(/[a-z0-9]+/g) || []
const types = {
  Laptops: /\b(laptops?|macbooks?|notebooks?|coding|programming|developer|development)\b/i,
  Smartphones: /\b(phones?|smartphones?|iphone\w*|mobiles?|galaxy|fold|flip)\b/i,
  Watches: /\b(watches|watch|smartwatch\w*|wearable\w*)\b/i,
  Tablets: /\b(ipad|tablets?)\b/i,
  Audio: /\b(music|headphones?|headsets?|airpods?|earphones?|earbuds?|speaker\w*|audio|anc|buds)\b/i,
  Shoes: /\b(sneakers?|shoes?|trainers?|runners?|running|footwear|slip.on)\b/i,
  Clothing: /\b(apparel|sweatshirts?|hoodies?|shirts?|tees?|clothing)\b/i,
  Kitchen:
    /\b(appliances?|kitchen|kettles?|blenders?|toasters?|air[ -]?fryers?|pressure cookers?|waffle makers?|rice cookers?|multi[ -]?cookers?|espresso|coffee (?:makers?|machines?)|brewers?)\b/i,
  Reading: /\b(books?|reading|novels?)\b/i,
  Fitness: /\b(fitness|mats?|yoga|balance ball)\b/i,
  Wellness: /\b(massag\w*|theragun|recovery)\b/i,
  Snacks: /\b(chips|snacks?)\b/i,
  Pantry: /\b(mayo|aioli|oil|dressing)\b/i,
  'Coffee & tea': /\b(coffee|chai|tea|decaf)\b/i,
  Accessories: /\b(keyboard|mouse|keycaps?|accessories)\b/i,
}
const narrow = [
  [/\bheadphones?\b/i, /headphone|jb[au]ds lux/i],
  [/earbuds?|earphones?/i, /earbud|in-ear/i],
  [/speaker/i, /speaker/i],
  [/kettle/i, /kettle/i],
  [/air[ -]?fryer/i, /air[ -]?fryer/i],
  [/blender/i, /blender|blendtec/i],
  [/waffle/i, /waffle/i],
  [/airpods?/i, /airpods?/i],
  [/keyboard/i, /keyboard/i],
  [/\bmouse\b/i, /mouse|mice/i],
  [/toaster/i, /toaster/i],
  [/rice cooker/i, /rice|grain/i],
  [/espresso/i, /espresso/i],
  [/\byoga mats?\b/i, /\bmat(s)?\b/i],
  [/coffee maker/i, /coffee maker/i],
  [/iphone/i, /iphone/i],
  [/ipad/i, /ipad/i],
  [/macbook/i, /macbook/i],
  [/\b(yoga|shirt|hoodie|wireless)\b/i, null],
]
const look = (p) =>
  [p.title, p.full, p.brand, p.group, p.category, p.sku, ...Object.values(p.features)].join(' ').toLowerCase()
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export function parseIntent(input, products, prior = {}) {
  const q = input
    .toLowerCase()
    .replace(/,(?=\d{3})/g, '')
    .replace(/\b(\d+(?:\.\d+)?)k\b/g, (_, n) => String(Number(n) * 1000))
  const match = Object.keys(types).find((t) => types[t].test(q))
  const cat = [...new Set(products.map((p) => p.category))].find((c) =>
    new RegExp('\\b' + esc(c) + '\\b', 'i').test(q),
  )
  const brand = [...new Set(products.map((p) => p.brand))].find((b) =>
    new RegExp('\\b' + esc(b) + '\\b', 'i').test(q),
  )
  const bound =
    q.match(
      /(?:under|below|up to|less than|max(?:imum)?|within|budget(?: of)?|cheaper than|at most|for)\s*\$?\s*(\d+(?:\.\d+)?)(?![\d.]*\s*(?:gb|tb|inch|stars?))/i,
    ) || q.match(/\$\s*(\d+(?:\.\d+)?)/)
  const range = q.match(/between\s*\$?([\d.]+)\s*(?:and|-)\s*\$?([\d.]+)/)
  const follow =
    !match &&
    !cat &&
    !!prior.type &&
    (/under|cheaper|less|budget|instead|more|alternatives|cloud|gpu|^only|lower|^these|^compare|^same|^what about|ram|ssd|\$/i.test(
      q,
    ) ||
      !!brand)
  const use = /java|coding|develop|programming|machine learning|\bai\b|local model/.test(q)
    ? 'Development'
    : /commut|noise|flight|travel|quiet/.test(q)
      ? 'Travel'
      : /gift/.test(q)
        ? 'Gift'
        : /running|workout|exercise/.test(q)
          ? 'Fitness'
          : follow
            ? prior.use
            : ''
  const type = match || (follow ? prior.type : '')
  const memory = Number(
    q.match(/(\d+)\s*gb(?:\s+(?:of )?(?:ram|memory)|(?=\s+(?:laptop|macbook)))/)?.[1] ||
      (type === 'Laptops' && use === 'Development' ? 16 : follow ? prior.memory : 0),
  )
  const max = range
    ? Math.round(+range[2] * 100)
    : bound
      ? Math.round(+bound[1] * 100)
      : follow
        ? prior.max
        : null
  const min = range ? Math.round(+range[1] * 100) : 0
  const constraints = narrow.flatMap(([re, test]) => (re.test(q) ? [test?.source || q.match(re)[1]] : []))
  const model = q.match(/\b(fold|flip|iphone|ipad|m|s)\s*(\d{1,2})\b/)
  if (model && ['Smartphones', 'Laptops', 'Tablets'].includes(type))
    constraints.push('\\b' + model[1] + '\\s*' + model[2] + '\\b')
  const capacity = q.match(/\b(64|128|256|512|1024)\s*gb\b|\b([1248])\s*tb\b/)
  if (capacity)
    constraints.push('\\b' + (capacity[1] || capacity[2]) + '\\s*' + (capacity[1] ? 'gb' : 'tb') + '\\b')
  if (/dedicated gpu|local gpu|nvidia/.test(q)) constraints.push('dedicated gpu|nvidia')
  if (/\bssd\b/.test(q)) constraints.push('ssd')
  if (/\banc\b|noise cancel/.test(q)) constraints.push('anc|noise cancellation')
  const rating = Number(q.match(/(\d(?:\.\d+)?)\s*\+?\s*stars?/)?.[1] || 0)
  return {
    type,
    cat: cat || '',
    brand: brand || (follow ? prior.brand : ''),
    memory,
    max,
    min,
    use,
    rating,
    query: input,
    constraints: constraints.length
      ? constraints
      : follow
        ? (prior.constraints || []).filter((c) => !c.includes('dedicated'))
        : [],
    cheap: /cheap|lowest|least expensive|low price|affordable|less expensive/.test(q),
  }
}
export function suggest(input, catalog, orders = [], prior = {}, includeSold = false, similarities = null) {
  const intent = parseIntent(input, catalog, prior)
  const { type, brand, cat, memory, max, min, use, rating, constraints } = intent
  const tokens = tokenize(input).filter(
    (w) =>
      w.length >= 2 &&
      ![
        'for',
        'best',
        'me',
        'under',
        'show',
        'need',
        'can',
        'you',
        'the',
        'buy',
        'my',
        'help',
        'please',
        'does',
        'with',
        'and',
        'price',
        'compare',
        'search',
        'which',
        'good',
        'find',
        'get',
        'are',
        'recommend',
        'suggest',
        'would',
        'than',
        'into',
        'from',
        'this',
        'is',
      ].includes(w),
  )
  const meaningful = tokens.filter(
    (t) =>
      !/^\d/.test(t) &&
      ![
        'budget',
        'cheaper',
        'alternatives',
        'available',
        'anything',
        'something',
        'options',
        'maximum',
        'between',
        'below',
        'just',
        'more',
        'only',
        'out',
        'least',
        'less',
        'lower',
        'upto',
        'up',
        'to',
        'at',
        'cost',
        'max',
        'products',
        'product',
        'items',
        'item',
        'by',
        'stars',
        'star',
        'usd',
        'dollars',
        'prices',
        'rated',
        'top',
        'cheap',
        'cheapest',
        'highest',
        'of',
      ].includes(t),
  )
  const hasFilter = !!(
    type ||
    brand ||
    cat ||
    use === 'Gift' ||
    (!meaningful.length && (max !== null || rating || intent.cheap))
  )
  const unsupported =
    /₹|\b(inr|rupees?|cameras?|televisions?|tvs?|refrigerators?|drones?|bikes?|sofas?|monitors?|printers?|consoles?|playstations?|xbox|microwaves?)\b/i.test(
      input,
    )
  const brandMissing =
    !brand && /\b(dell|lenovo|asus|acer|sony|nike|adidas|hp|pixel phone|bose|jbl|dyson)\b/i.test(input)
  let pool = catalog.filter((p) => {
    if (
      unsupported ||
      brandMissing ||
      (!includeSold && !inventory(p, orders)) ||
      (brand && p.brand !== brand) ||
      (cat && p.category !== cat) ||
      (type && p.group !== type)
    )
      return false
    if (
      (max != null && p.price > max) ||
      p.price < min ||
      (memory && !(parseInt(p.features.Memory) >= memory)) ||
      (rating && (p.rating || 0) < rating)
    )
      return false
    const s = look(p)
    if (
      /\byoga mats?\b/i.test(input) &&
      /wash|clean(er|ing)|carry|strap|towel|spray|bag|holder|sling|rack/i.test(p.full)
    )
      return false
    if (
      /\bheadphones?\b/i.test(input) &&
      /strap for|ear pad|earpad|cable for|adapter for|case for/i.test(p.full)
    )
      return false
    return constraints.every((r) => new RegExp(r, 'i').test(s))
  })
  const texts = new Map(pool.map((p) => [p.id, look(p)]))
  const count = new Map(meaningful.map((t) => [t, pool.filter((p) => texts.get(p.id).includes(t)).length]))
  const scored = pool
    .map((p) => {
      const s = texts.get(p.id)
      const hits = meaningful.filter((t) => s.includes(t))
      let fit = hits.reduce((a, t) => a + Math.log(1 + pool.length / count.get(t)), 0)
      if (use === 'Development') fit += (parseInt(p.features.Memory) || 0) / 8 + (/ssd/i.test(s) ? 1 : 0)
      if (use === 'Travel' && /anc|noise cancellation/i.test(s)) fit += 4
      if (use === 'Gift' && ['Audio', 'Books', 'Reading', 'Kitchen'].includes(p.group)) fit += 2
      const semantic = similarities?.get(p.id) ?? 0
      return { p, score: fit + (p.rating || 3) / 6 + 12 * semantic, semantic, found: hits.length }
    })
    .filter((x) => hasFilter || x.found > 0 || x.semantic >= 0.38 || !input.trim())
  scored.sort((a, b) => (intent.cheap ? a.p.price - b.p.price : b.score - a.score || a.p.price - b.p.price))
  return { intent, items: scored.map((s) => s.p) }
}
export function explain(p, intent) {
  const parts = []
  if (p.features.Condition) parts.push(p.features.Condition)
  if (intent.max != null) parts.push(money(intent.max - p.price) + ' below your budget')
  if (p.features.Memory) parts.push(p.features.Memory + ' RAM')
  if (p.features.Storage) parts.push(p.features.Storage + ' storage')
  if (p.features.Processor) parts.push(p.features.Processor + ' processor')
  if (p.features['Noise control']) parts.push('active noise cancellation')
  if (!parts.length || (parts.length === 1 && intent.max != null)) parts.push(p.full)
  return parts.join(' · ')
}

// Resolve follow-up questions only against the most recent recommended products.
export function answerAboutItems(input, items, orders = []) {
  if (
    !items.length ||
    !/\b(it|its|has|this|one|them|these|they|those|first|second|third|which|their|do any|does)\b/i.test(input)
  )
    return null
  if (/\b(under|alternative|between|instead|show me|find)\b/i.test(input)) return null
  const evidence = [
    [/\b(warranty|return|shipping)\b/i, null],
    [/\b(price|cost|cheapest|expensive|how much is)\b/i, 'Price'],
    [/\b(stock|availability|available)\b/i, 'Availability'],
    [/\b(gpu|graphics)\b/i, 'GPU'],
    [/\b(ram|memory)\b/i, 'Memory'],
    [/\b(storage|ssd|disk)\b/i, 'Storage'],
    [/\b(screen|display)\b/i, 'Display'],
    [/\b(processor|cpu|chip)\b/i, 'Processor'],
    [/\b(condition|refurbished|used|new)\b/i, 'Condition'],
    [/\b(anc|noise)\b/i, 'Noise control'],
    [/\b(battery|charge)\b/i, 'Battery'],
    [/\b(ratings?|reviews?)\b/i, 'Rating'],
    [/\b(weight|weigh|heavy)\b/i, 'Weight'],
    [/\b(sizes?|sizing)\b/i, 'Size'],
    [/\b(specs|specifications|features|details)\b/i, 'Details'],
  ]
  const key = evidence.find(([re]) => re.test(input))?.[1]
  if (!key) return null
  const index = /\bthird\b/i.test(input)
    ? 2
    : /\bsecond\b/i.test(input)
      ? 1
      : /\b(first|it|its|this one)\b/i.test(input)
        ? 0
        : null
  const chosen = index === null ? items : items.slice(index, index + 1)
  if (!chosen.length) return null
  const value = (p) =>
    ({
      Price: money(p.price),
      Availability: inventory(p, orders) ? 'In stock' : 'Out of stock',
      Rating: p.rating ? p.rating + ' / 5 from ' + p.reviews + ' reviews' : null,
      Details: [p.full, ...Object.entries(p.features).map(([k, v]) => k + ' · ' + v)].join(' · '),
    })[key] ||
    p.features[key] ||
    'Not provided by the retailer'
  const sorted = key === 'Price' ? [...chosen].sort((a, b) => a.price - b.price) : chosen
  return { key, rows: sorted.map((p) => ({ id: p.id, value: value(p) })) }
}
