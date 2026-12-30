import { readSnapshot } from './catalog.js'
import { feedURL, feeds } from './feeds.js'
const { at, products } = readSnapshot()
console.log('Starter catalog from', at)
console.table(
  Object.entries(Object.groupBy(products, (p) => p.category)).map(([category, list]) => ({
    category,
    total: list.length,
    available: list.filter((p) => p.available).length,
  })),
)
console.table(
  Object.keys(feeds).map((source) => ({
    source,
    endpoint: feedURL(source),
    listings: products.filter((p) => p.source === source).length,
  })),
)
