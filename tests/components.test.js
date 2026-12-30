import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createCatalog } from '../server/catalog.js'
import { newOrder } from '../shared/market.js'
import { samples } from '../shared/examples.js'
import { summary } from '../shared/documents.js'

test('React views render from a dynamic API payload, including retired cart lines', async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  try {
    const load = (name) => vite.ssrLoadModule('/' + name + '.jsx')
    const { Context, Header, Footer } = await load('shop')
    const store = await load('storefront'),
      { Cart, Orders } = await load('orders'),
      { Shopping, Knowledge } = await load('assistants'),
      { Operations } = await load('operations')
    const feed = await createCatalog().view(),
      catalog = feed.products
    const p = catalog.find((p) => p.available),
      cart = [{ id: p.id, qty: 1 }]
    const ctx = {
      feed,
      catalog,
      lookup: (id) => catalog.find((r) => r.id === id),
      orders: [],
      cart,
      saved: [p.id],
      compare: catalog.slice(0, 2).map((r) => r.id),
      profile: { name: '', tier: 'Basic', interests: [] },
      recent: [],
      tickets: [],
      audit: [],
      docs: { admin: true, demo: true, docs: samples.map(summary) },
      value: '',
      page: 'home',
      admin: true,
      lastUpdate: feed.seededAt,
    }
    const render = (Component, fields = {}) =>
      renderToStaticMarkup(
        React.createElement(
          Context.Provider,
          { value: { ...ctx, ...fields } },
          React.createElement(Component),
        ),
      )
    assert.match(render(Header), /Data resets on restart/)
    assert.doesNotMatch(render(Header, { docs: { demo: false } }), /Data resets on restart/)
    for (const Page of [
      Header,
      Footer,
      store.Home,
      store.Catalog,
      store.CategoryPage,
      store.Wishlist,
      store.ComparePage,
      store.Account,
      Shopping,
      Knowledge,
      Cart,
    ]) {
      assert.ok(render(Page).length > 100, Page.name)
    }
    assert.match(render(store.Details, { value: p.id }), /Retailer description|Price|Saved listing/)
    assert.match(render(Cart, { cart: [{ id: 'obsolete', qty: 1 }] }), /no longer available/)
    assert.match(render(Orders, { orders: [newOrder(cart, catalog, [], p.price)] }), /Order tracking/)
    for (const value of ['dashboard', 'health', 'documents', 'agents', 'inventory', 'offers'])
      assert.ok(render(Operations, { value, page: 'ops' }).length > 100)
  } finally {
    await vite.close()
  }
})
