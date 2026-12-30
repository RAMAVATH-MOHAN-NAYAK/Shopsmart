import { readFileSync } from 'node:fs'
import { decode } from 'he'
import { createHash } from 'node:crypto'

// Server configuration only. Each source is a USD storefront or collection.
export const feeds = {
  lpm: ['www.plug.tech/collections/macbooks', 'Electronics', 'Laptops'],
  plug: ['www.plug.tech', 'Electronics', 'Accessories'],
  head: ['www.jlab.com', 'Electronics', 'Audio'],
  sound: ['headphones.com', 'Electronics', 'Audio'],
  keyboard: ['www.keychron.com', 'Electronics', 'Accessories'],
  allbirds: ['www.allbirds.com', 'Fashion', 'Shoes'],
  fit: ['www.manduka.com', 'Healthcare', 'Fitness'],
  exercise: ['www.therabody.com', 'Healthcare', 'Wellness'],
  wellness: ['www.gaiam.com', 'Healthcare', 'Fitness'],
  appliance: ['fellowproducts.com', 'Home appliances', 'Kitchen'],
  instant: ['instantpot.com', 'Home appliances', 'Kitchen'],
  blender: ['www.blendtec.com', 'Home appliances', 'Kitchen'],
  dash: ['bydash.com', 'Home appliances', 'Kitchen'],
  press: ['www.versobooks.com', 'Books', 'Reading'],
  book: ['www.chroniclebooks.com', 'Books', 'Reading'],
  olive: ['www.graza.co', 'Groceries', 'Pantry'],
  coffee: ['www.stumptowncoffee.com', 'Groceries', 'Coffee & tea'],
  snacks: ['www.hippeas.com', 'Groceries', 'Snacks'],
}
const extras = JSON.parse(readFileSync(new URL('../data/metadata.json', import.meta.url)))
export function feedURL(source, page = 1) {
  return 'https://' + feeds[source][0] + '/products.json?limit=100' + (page > 1 ? '&page=' + page : '')
}
const clean = (s, n = 180) =>
  decode(
    String(s || '')
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n)
const cents = (v) => (/^\d{1,7}(\.\d{1,2})?$/.test(String(v)) ? Math.round(Number(v) * 100) : 0)
function classify(source, title, kind) {
  let [, category, group] = feeds[source]
  if (
    /gift card|subscription|test product|do not (?:use|buy)|samples?|extended warranty|warranty plan|shipping protection/i.test(
      title + ' ' + kind,
    )
  )
    return null
  if (source === 'plug')
    group =
      {
        Phone: 'Smartphones',
        Tablet: 'Tablets',
        Wearable: 'Watches',
        Computer: 'Laptops',
        Hearable: 'Audio',
      }[kind] || 'Accessories'
  if (source === 'sound' && /^(?:accessories|dac|amplifier)/i.test(kind)) group = 'Accessories'
  if (source === 'head' && /keyboard|mouse|webcam|case|adapter|cable/i.test(title)) group = 'Accessories'
  if (source === 'allbirds' && kind !== 'Shoes') group = 'Clothing'
  if (source === 'exercise' && /replacement|charger|adapter|cable|charging stand/i.test(title)) return null
  if (source === 'fit' && /apparel|clothing/i.test(kind)) return ['Fashion', 'Clothing']
  if (source === 'press' && kind !== 'Books') return null
  if (
    source === 'book' &&
    /puzzle|stationery|stickers|playing cards|calendar|postcards|notecards|jigsaw|party game|tarot deck/i.test(
      title,
    )
  )
    return null
  if (source === 'appliance' && /^(coffee|tea)$/i.test(kind)) return ['Groceries', 'Coffee & tea']
  if (source === 'coffee' && !/coffee|blend|cold brew|decaf|espresso|roast/i.test(kind + ' ' + title))
    return null
  if (source === 'coffee' && /gear|filter|merch|mug|brewer|dripper/i.test(kind + ' ' + title)) return null
  if (source === 'olive' && /merch|tote|t-shirt|hat|sweatshirt|apron|keychain/i.test(kind + ' ' + title))
    return null
  if (source === 'olive' && /chips|snack/i.test(title)) group = 'Snacks'
  if (source === 'dash' && /parts|replacement/i.test(kind + ' ' + title)) return null
  if (
    source === 'blender' &&
    !/blender|designer|classic|professional|stealth|connoisseur/i.test(kind + ' ' + title)
  )
    return null
  return [category, group]
}
function specs(source, group, name, choice) {
  const result = {}
  if (choice && choice !== 'Default Title')
    result[group === 'Shoes' ? 'Size' : group === 'Reading' ? 'Format' : 'Variant'] = choice
  if (['plug', 'lpm'].includes(source)) result.Condition = 'Refurbished'
  if (['Laptops', 'Tablets', 'Smartphones'].includes(group)) {
    const patterns = {
      Memory: /(\d+\s*GB)\s*(?:unified )?(?:RAM|memory)/i,
      Storage: /(\d+\s*(?:TB|GB)(?: SSD)?)\b(?!\s*(?:RAM|memory|unified))/i,
      Processor: /\b(M[1-9](?: Pro| Max| Ultra)?|Intel (?:Core )?i[3579])\b/i,
      GPU: /(\d+-Core GPU)/i,
      Display: /(\d+\.?\d*[- ]?(?:inch|"))/i,
    }
    for (const [field, re] of Object.entries(patterns)) {
      const value = name.match(re)?.[1]
      if (value) result[field] = value
    }
  }
  if (group === 'Kitchen') {
    const size = name.match(/\b(\d+(\.\d+)?[ -]?(?:QT|Quart|oz|Liters?|L|Cup))\b/i)
    if (size) result.Capacity = size[1]
  }
  if (group === 'Audio' && /\banc\b|active noise cancel/i.test(name))
    result['Noise control'] = 'Active noise cancellation'
  return result
}
export function productText(p) {
  return [
    p.full,
    p.brand,
    p.category,
    p.group,
    ...Object.entries(p.features).map(([k, v]) => k + ' ' + v),
    p.description,
  ]
    .filter(Boolean)
    .join(' | ')
}
export function normalize(source, raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.variants) || !Array.isArray(raw.images))
    return null
  const full = clean(raw.title),
    kind = clean(raw.product_type, 80)
  const handle = raw.handle
  if (!full || !/^[-a-zA-Z0-9_%]{1,240}$/.test(handle || '') || !/^\d+$/.test(raw.id)) return null
  const categoryPair = classify(source, full, kind)
  if (!categoryPair) return null
  const [category, group] = categoryPair
  const variants = raw.variants.filter(
    (v) => v && /^\d+$/.test(v.id) && typeof v.available === 'boolean' && cents(v.price) > 0,
  )
  const v = variants.find((x) => x.available) || variants[0]
  if (!v) return null
  const photos = raw.images.filter(
    (x) => x && /^https:\/\/cdn\.shopify\.com\/[^ \n]+$/.test(x.src) && x.src.length < 2000,
  )
  const first =
    photos.find((i) => i.id === v.featured_image?.id && i.id) ||
    photos.find((i) => i.variant_ids?.includes(v.id)) ||
    photos[0]
  if (!first) return null
  const origin = new URL(feedURL(source)).origin
  const variant = String(v.id),
    choice = clean(v.title, 100)
  const features = specs(source, group, full, choice)
  const extra = extras[variant] || {}
  const item = {
    id:
      origin
        .split('://')[1]
        .replace(/^www\./, '')
        .replaceAll('.', '-') +
      '-' +
      variant,
    retailerId: String(raw.id),
    full,
    title: full.length > 90 ? full.slice(0, 87).trimEnd() + '…' : full,
    brand: clean(raw.vendor, 65) || new URL(origin).hostname,
    category,
    group,
    price: cents(v.price),
    listPrice: cents(v.compare_at_price),
    sku: clean(v.sku, 100) || variant,
    source,
    variant,
    handle,
    url: origin + '/products/' + handle + '?variant=' + variant,
    features,
    description: clean(raw.body_html, 750),
    available: v.available,
    limit: 5,
    rating: extra.rating ?? null,
    reviews: extra.reviews ?? null,
    thumbnail: first.src,
    localImage: extra.cachedImage || null,
    images: photos
      .filter((x) => x.src !== first.src)
      .slice(0, 3)
      .map((x) => x.src),
  }
  item.fingerprint = createHash('sha256').update(productText(item)).digest('hex')
  return item
}

export async function fetchSource(source, { fetcher = fetch, pages = 1 } = {}) {
  const rows = new Map()
  for (let page = 1; page <= Math.min(10, Math.max(1, pages)); page++) {
    const response = await fetcher(feedURL(source, page), {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(18000),
    })
    if (!response.ok) throw Error('HTTP ' + response.status)
    const data = await response.json()
    if (!Array.isArray(data?.products)) throw Error('Invalid feed')
    const before = rows.size
    for (const raw of data.products) {
      const p = normalize(source, raw)
      if (p) rows.set(p.retailerId, p)
    }
    if (data.products.length < 100 || before === rows.size) break
  }
  if (!rows.size) throw Error('Empty or invalid feed')
  return [...rows.values()]
}
