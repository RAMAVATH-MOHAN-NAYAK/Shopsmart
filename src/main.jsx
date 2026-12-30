import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Check, LoaderCircle, X } from 'lucide-react'
import '@fontsource-variable/manrope/index.css'
import '@fontsource-variable/inter/index.css'
import './style.css'
import { api, useToken, authHeaders } from './api.js'
import { inventory } from '../shared/market.js'
import { Context, Header, Footer, go, path, useStored, local, persist } from './shop.jsx'
import {
  Home,
  Catalog,
  Details,
  ComparePage,
  Wishlist,
  Membership,
  CategoryPage,
  Account,
} from './storefront.jsx'
import { Cart, Orders } from './orders.jsx'
import { Shopping, Knowledge } from './assistants.jsx'
import { Operations } from './operations.jsx'
import { Signin, Modal } from './components.jsx'
async function request(url, method = 'GET', body) {
  const r = await fetch('/api/shop/' + url, {
    method,
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!r.headers.get('content-type')?.includes('json')) throw Error('Store service not connected.')
  const result = await r.json()
  if (!r.ok) throw Error(result.error || 'The store could not complete your request.')
  return result
}
function route() {
  const [, page = 'home', value = ''] = location.hash.split('/')
  try {
    return { page: page || 'home', value: decodeURIComponent(value) }
  } catch {
    return { page: 'home', value: '' }
  }
}
function App() {
  const [{ page, value }, setRoute] = useState(route)
  const [state, setState] = useState({ cart: [], orders: [], revision: 0 })
  const { cart, orders } = state
  const [feed, setFeed] = useState({}),
    [busy, setBusy] = useState(true),
    [support, setSupport] = useState(false),
    [msg, notify] = useState(null)
  const [saved, setSaved] = useStored('wishlist', []),
    [compare, setCompare] = useStored('compare', []),
    [recent, setRecent] = useStored('recent', [])
  const [profile, setProfile] = useStored('profile', { name: '', tier: 'Basic', interests: [] }),
    [audit, setAudit] = useStored('audit', []),
    [tickets, setTickets] = useStored('tickets', [])
  const [docs, setDocs] = useState(null),
    [locked, setLocked] = useState(false),
    [error, setError] = useState(''),
    [signing, setSigning] = useState(false)
  const toastTimer = useRef(),
    guard = useRef(false)
  const catalog = feed.products || []
  const byId = React.useMemo(() => new Map(catalog.map((p) => [p.id, p])), [feed.products])
  const lookup = (id) => byId.get(id)
  const refresh = async () => {
    const data = await api('/library')
    setDocs(data)
    return data
  }
  const login = async (token) => {
    setSigning(true)
    setError('')
    try {
      if (!token && (await api('/health')).locked) {
        setLocked(true)
        return
      }
      useToken(token || '')
      await refresh()
      const [feedData, shopper] = await Promise.all([request('catalog'), request('state')])
      setFeed(feedData)
      setState(shopper)
      setBusy(false)
      setLocked(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setSigning(false)
    }
  }
  const updateFeed = async () => {
    try {
      setFeed(await request('catalog'))
    } catch (e) {
      note(e.message)
    }
  }
  useEffect(() => {
    if (!feed.products) return
    const timer = setTimeout(updateFeed, feed.syncing || feed.indexing ? 7000 : 300000)
    return () => clearTimeout(timer)
  }, [feed])
  useEffect(() => {
    login()
    const hash = () => {
      setRoute(route())
      notify(null)
      setSupport(false)
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', hash)
    return () => window.removeEventListener('hashchange', hash)
  }, [])
  function note(text, link) {
    clearTimeout(toastTimer.current)
    notify({ text, link })
    toastTimer.current = setTimeout(() => notify(null), 3400)
  }
  function log(type, reference, detail, status = 'Completed') {
    setAudit((old) =>
      [
        {
          id: 'AUD-' + crypto.randomUUID().slice(0, 6).toUpperCase(),
          time: Date.now(),
          type,
          reference,
          detail,
          status,
        },
        ...old,
      ].slice(0, 100),
    )
  }
  function visit(p) {
    setRecent((old) => [p.id, ...old.filter((id) => id !== p.id)].slice(0, 12))
  }
  function toggle(kind, id) {
    const [a, set] = kind === 'compare' ? [compare, setCompare] : [saved, setSaved]
    if (a.includes(id)) {
      set(a.filter((k) => k !== id))
      note(kind === 'compare' ? 'Removed from comparison' : 'Removed from wishlist')
      return
    }
    if (kind === 'compare' && a.length >= 4) return note('You can compare up to four products.', 'compare')
    set([...a, id])
    note(
      kind === 'compare' ? 'Added to comparison' : 'Saved to wishlist',
      kind === 'compare' ? 'compare' : 'wishlist',
    )
  }
  async function transact(kind, payload) {
    if (guard.current || busy) return null
    guard.current = true
    setBusy(true)
    try {
      const next = await request(
        kind === 'cart' ? 'cart' : 'orders',
        kind === 'cart' ? 'PUT' : kind === 'place' ? 'POST' : 'PATCH',
        { ...payload, revision: state.revision },
      )
      setState(next)
      return next
    } catch (e) {
      note(e.message)
      {
        request('state')
          .then(setState)
          .catch(() => {})
        updateFeed()
      }
      return null
    } finally {
      guard.current = false
      setBusy(false)
    }
  }
  async function quantity(p, qty) {
    if (qty > inventory(p, orders) || qty < 0) return note('That quantity is unavailable.')
    const next = cart.filter((x) => x.id !== p.id)
    if (qty)
      next.splice(cart.some((x) => x.id === p.id) ? cart.findIndex((x) => x.id === p.id) : next.length, 0, {
        id: p.id,
        qty,
      })
    return transact('cart', { cart: next })
  }
  async function add(p, qty = 1) {
    const result = await quantity(p, qty + (cart.find((x) => x.id === p.id)?.qty || 0))
    if (result) note('Added ' + p.title + ' to your cart.', 'cart')
  }
  function showSupport() {
    setSupport(true)
  }
  const ctx = {
    page,
    value,
    catalog,
    lastUpdate: feed.at || feed.seededAt,
    feed,
    updateFeed,
    request,
    cart,
    orders,
    quantity,
    add,
    busy,
    transact,
    saved,
    compare,
    setCompare,
    setSaved,
    toggle,
    lookup,
    profile,
    setProfile,
    audit,
    log,
    docs,
    refresh,
    admin: docs?.admin,
    visit,
    recent,
    note,
    showSupport,
    tickets,
    setTickets,
  }
  if (locked) return <Signin busy={signing} error={error} onSubmit={login} />
  if (!docs || !feed.products)
    return (
      <div className="login">
        {error ? <button onClick={() => login()}>{error} · Retry</button> : <LoaderCircle className="spin" />}
      </div>
    )
  const Page =
    {
      home: Home,
      shop: Catalog,
      product: Details,
      compare: ComparePage,
      wishlist: Wishlist,
      cart: Cart,
      orders: Orders,
      knowledge: Knowledge,
      library: Knowledge,
      assistant: Shopping,
      categories: CategoryPage,
      account: Account,
      membership: Membership,
      ops: docs.admin ? Operations : Home,
    }[page] || Home
  const ops = Page === Operations
  return (
    <Context.Provider value={ctx}>
      {!ops && <Header />}
      <main key={page + value} className={ops ? '' : 'wrap content'}>
        <Page />
      </main>
      {!ops && <Footer />}
      {msg && (
        <div className="toast" role="status">
          <Check size={17} />
          <span>{msg.text}</span>
          {msg.link && (
            <a onClick={() => notify(null)} href={path(msg.link)}>
              {msg.link === 'cart' ? 'View cart' : msg.link === 'wishlist' ? 'View wishlist' : 'Compare'}
            </a>
          )}
          <button aria-label="Dismiss" onClick={() => notify(null)}>
            <X size={16} />
          </button>
        </div>
      )}
      {support && (
        <Modal title="Customer support" onClose={() => setSupport(false)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              const message = e.target.elements.issue.value.trim()
              if (!message) return
              const ticket = {
                id: 'SUP-' + crypto.randomUUID().slice(0, 6),
                message,
                time: Date.now(),
                open: true,
              }
              setTickets((old) => [ticket, ...old])
              setSupport(false)
              note('Demo ticket created. View it under Account.')
            }}
          >
            <p>Record a support request for the demo console. No message is sent externally.</p>
            <label>
              Your question
              <textarea name="issue" required maxLength="600" />
            </label>
            <button className="primary">Create demo ticket</button>
          </form>
        </Modal>
      )}
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
