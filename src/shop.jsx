import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import {
  Search,
  ShoppingCart,
  Heart,
  Plus,
  Minus,
  Check,
  Star,
  Scale,
  ArrowLeft,
  Sparkles,
  ChevronRight,
  ChevronDown,
  Menu,
  X,
  UserRound,
  Package,
  Truck,
  Store,
  ShoppingBag,
  Languages,
  Headphones,
  BookOpen,
  LayoutDashboard,
} from 'lucide-react'
import { categories, money, inventory, retailer } from '../shared/market.js'
import { suggest } from '../shared/assistant.js'
export const Context = createContext(null)
export const useShop = () => useContext(Context)
export const local = (key, initial) => {
  try {
    return JSON.parse(localStorage.getItem('shop2-' + key)) ?? initial
  } catch {
    return initial
  }
}
export function persist(key, data) {
  try {
    localStorage.setItem('shop2-' + key, JSON.stringify(data))
  } catch {}
}
export function useStored(key, init) {
  const [value, set] = useState(() => local(key, init))
  useEffect(() => {
    persist(key, value)
  }, [value, key])
  return [value, set]
}
export const path = (page, value = '') => '#/' + page + (value ? '/' + encodeURIComponent(value) : '')
export const go = (page, value) => {
  const next = path(page, value)
  if (location.hash === next) window.scrollTo({ top: 0, behavior: 'smooth' })
  else location.hash = next
}
export function imageFor(p) {
  if (p?.localImage) return p.localImage
  if (!p?.thumbnail) return '/mark.svg'
  const url = new URL(p.thumbnail)
  url.searchParams.set('width', '480')
  return url.href
}
export function Photo({ p, alt = '', ...props }) {
  return (
    <img
      loading="lazy"
      referrerPolicy="no-referrer"
      {...props}
      alt={alt}
      src={imageFor(p)}
      onError={(e) => {
        const img = e.currentTarget
        if (p?.thumbnail && img.src !== p.thumbnail && !img.src.endsWith('/mark.svg')) img.src = p.thumbnail
        else if (!img.src.endsWith('/mark.svg')) img.src = '/mark.svg'
      }}
    />
  )
}
export const Logo = () => (
  <a className="brand" href="#/home">
    <img src="/mark.svg" alt="" />
    <span>
      ShopSmart <b>AI</b>
    </span>
  </a>
)
export const Count = ({ n }) => (n > 0 ? <span className="count">{n}</span> : null)
export function Heading({ children, more, to = 'shop', value, onClick }) {
  return (
    <div className="heading">
      <h2>{children}</h2>
      {more && (
        <button className="link" onClick={onClick || (() => go(to, value))}>
          {more}
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  )
}
export function Empty({ title, text, action = 'Browse products', to = 'shop', children }) {
  return (
    <div className="empty panel">
      <ShoppingBag size={38} />
      <h2>{title}</h2>
      <p>{text}</p>
      {children || (
        <button className="primary" onClick={() => go(to)}>
          {action}
        </button>
      )}
    </div>
  )
}
export function Stock({ p }) {
  const { orders } = useShop(),
    n = inventory(p, orders)
  return (
    <span className={'stock ' + (n === 0 ? 'sold' : n < 5 ? 'few' : '')}>
      {n === 0 ? 'Out of stock' : n < 5 ? 'Low stock · ' + n + ' left' : 'In stock'}
    </span>
  )
}
export function Rating({ p, count = false }) {
  return p.rating ? (
    <span className="rating">
      <Star size={15} fill="#f6a21a" stroke="#f6a21a" />
      {p.rating.toFixed(1)}
      {count && <small>({p.reviews.toLocaleString()} reviews)</small>}
    </span>
  ) : count ? (
    <small>No rating supplied</small>
  ) : null
}
export function Price({ p }) {
  return (
    <div className="price">
      {money(p.price)}
      {p.listPrice > p.price && <del>{money(p.listPrice)}</del>}
    </div>
  )
}
export function Counter({ value, max, setValue, name }) {
  return (
    <div className="counter">
      <button aria-label={'Decrease ' + name} disabled={value <= 1} onClick={() => setValue(value - 1)}>
        <Minus size={15} />
      </button>
      <strong>{value}</strong>
      <button aria-label={'Increase ' + name} disabled={value >= max} onClick={() => setValue(value + 1)}>
        <Plus size={15} />
      </button>
    </div>
  )
}
export function Save({ p, icon = false }) {
  const { saved, toggle } = useShop(),
    yes = saved.includes(p.id)
  return (
    <button
      title={yes ? 'Remove from wishlist' : 'Save to wishlist'}
      aria-label={(yes ? 'Unsave ' : 'Save ') + p.title}
      aria-pressed={yes}
      className={(icon ? 'save' : 'plain') + (yes ? ' liked' : '')}
      onClick={() => toggle('saved', p.id)}
    >
      <Heart size={18} fill={yes ? 'currentColor' : 'none'} />
      {!icon && (yes ? 'Saved' : 'Wishlist')}
    </button>
  )
}
export function Compare({ p }) {
  const { compare, toggle } = useShop()
  const yes = compare.includes(p.id)
  return (
    <button
      aria-pressed={yes}
      className={'compare ' + (yes ? 'chosen' : '')}
      onClick={() => toggle('compare', p.id)}
    >
      {yes ? <Check size={16} /> : <Scale size={16} />}
      {yes ? 'Selected' : 'Compare'}
    </button>
  )
}
export function Add({ p, qty = 1 }) {
  const { cart, orders, add, busy } = useShop()
  const count = cart.find((x) => x.id === p.id)?.qty || 0,
    n = inventory(p, orders)
  return (
    <button className="primary add" disabled={busy || n < count + qty} onClick={() => add(p, qty)}>
      <ShoppingCart size={17} />
      {n === 0 ? 'Sold out' : n <= count ? 'Cart full' : 'Add to cart'}
    </button>
  )
}
export function Card({ p, pick = false }) {
  const { visit } = useShop(),
    href = path('product', p.id)
  return (
    <article className="product">
      <div className="photo">
        <a href={href} onClick={() => visit(p)} aria-label={'View ' + p.title}>
          <Photo p={p} alt={p.full} />
        </a>
        <Save p={p} icon />
        {pick ? (
          <span className="badge">
            <Sparkles size={13} />
            Top pick
          </span>
        ) : (
          p.listPrice > p.price && (
            <span className="off">{Math.round(100 - (p.price * 100) / p.listPrice)}% off</span>
          )
        )}
      </div>
      <div className="info">
        <div className="between">
          <span className="brandName">{p.brand}</span>
          <Rating p={p} />
        </div>
        <a href={href} onClick={() => visit(p)} className="title">
          {p.title}
        </a>
        <div className="between">
          <Price p={p} />
          <Stock p={p} />
        </div>
        <div className="actions">
          <Add p={p} />
          <a className="plain" href={href} onClick={() => visit(p)}>
            Details
          </a>
        </div>
        <div className="between">
          <Compare p={p} />
          <small>{p.live ? 'Refreshed' : 'Cached'}</small>
        </div>
      </div>
    </article>
  )
}
export function Cards({ items, picks = false }) {
  return (
    <div className="cards">
      {items.map((p) => (
        <Card key={p.id} p={p} pick={picks} />
      ))}
    </div>
  )
}
const nav = [
  ['home', 'Home'],
  ['shop', 'Shop'],
  ['categories', 'Categories'],
  ['assistant', 'AI Shopping'],
  ['compare', 'Compare'],
  ['orders', 'My Orders'],
  ['knowledge', 'Knowledge Assistant'],
]
export function Header() {
  const { page, value, cart, saved, compare, profile, catalog, orders, admin, docs, showSupport } = useShop()
  const [input, set] = useState(''),
    [menu, setMenu] = useState(false),
    [focus, setFocus] = useState(false)
  const root = useRef()
  useEffect(() => {
    set(page === 'shop' ? value : '')
    setFocus(false)
    setMenu(false)
  }, [page, value])
  useEffect(() => {
    const outside = (e) => {
      if (root.current && !root.current.contains(e.target)) setFocus(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [])
  const query = input.trim(),
    matches = query && focus ? suggest(query, catalog, orders, {}, true).items.slice(0, 4) : []
  return (
    <>
      <div className="utility">
        <div className="wrap between">
          <span>
            <Truck size={15} /> {docs?.demo ? 'Demo · Data resets on restart' : 'Shopping demo · No payment required'}
          </span>
          <div>
            <a href="#/knowledge/What%20is%20the%20return%20policy%3F">Delivery &amp; returns</a>
            <a href="#/membership">Membership</a>
            <button onClick={showSupport}>Support</button>
            {admin && <a href="#/ops">Operations</a>}
          </div>
        </div>
      </div>
      <div className="sticky">
        <div className="wrap top">
          <button className="mobile ico" aria-label="Toggle menu" onClick={() => setMenu(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
          <Logo />
          <form
            ref={root}
            className="globalSearch"
            onSubmit={(e) => {
              e.preventDefault()
              go('shop', query)
              setFocus(false)
              document.activeElement?.blur()
            }}
          >
            <Search size={20} />
            <input
              aria-label="Search products"
              maxLength={200}
              autoComplete="off"
              value={input}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setFocus(false)
              }}
              onFocus={() => setFocus(true)}
              onChange={(e) => {
                set(e.target.value)
                setFocus(true)
              }}
              placeholder="Search products, brands and categories"
            />
            {input && (
              <button type="button" aria-label="Clear search" onClick={() => set('')}>
                <X size={16} />
              </button>
            )}
            <button type="submit" className="find" aria-label="Search">
              Search
            </button>
            {query && focus && (
              <div className="dropdown">
                {matches.map((p) => (
                  <a href={path('product', p.id)} key={p.id} onClick={() => setFocus(false)}>
                    <Photo p={p} />
                    <span>{p.title}</span>
                    <b>{money(p.price)}</b>
                  </a>
                ))}
                {!matches.length && <p>No matching product in the catalog.</p>}
                <button
                  type="button"
                  onClick={() => {
                    go('assistant', query)
                    setFocus(false)
                  }}
                >
                  <Sparkles size={18} />
                  Ask the shopping assistant
                </button>
              </div>
            )}
          </form>
          <a className="aiHeader" href={path('assistant', query)}>
            <Sparkles size={17} />
            Ask AI
          </a>
          <div className="tools">
            <a className="ico" title="Wishlist" aria-label="Wishlist" href="#/wishlist">
              <Heart />
              <Count n={saved.length} />
            </a>
            <a className="ico" aria-label="Cart" title="Cart" href="#/cart">
              <ShoppingCart />
              <Count n={cart.reduce((s, x) => s + x.qty, 0)} />
            </a>
            <a href="#/account" className="profile" aria-label="Account">
              <span>{profile.name ? profile.name[0].toUpperCase() : <UserRound size={19} />}</span>
              <span>{profile.name?.split(' ')[0] || 'Account'}</span>
              <ChevronDown size={15} />
            </a>
          </div>
        </div>
        <div className={'navBar ' + (menu ? 'shown' : '')}>
          <nav className="wrap">
            {nav.map(([k, label]) => (
              <a
                href={path(k)}
                key={k}
                className={page === k ? 'selected' : ''}
                onClick={() => setMenu(false)}
              >
                {k === 'assistant' && <Sparkles size={15} />}
                {label}
                {k === 'compare' && compare.length > 0 && <b>{compare.length}</b>}
              </a>
            ))}
            <a className="rightNav" href="#/library">
              <BookOpen size={16} />
              Policy library
            </a>
            <a className="mobile" href="#/account">
              Account
            </a>
            {admin && (
              <a className="mobile" href="#/ops">
                Operations
              </a>
            )}
          </nav>
        </div>
      </div>
    </>
  )
}
export function Footer() {
  const { admin, showSupport, lastUpdate, catalog } = useShop()
  const n = catalog.filter((p) => p.live).length
  return (
    <footer>
      <div className="wrap">
        <div className="between">
          <Logo />
          <div className="links">
            <button onClick={showSupport}>Customer support</button>
            <a href={path('knowledge', 'How long does shipping take?')}>Shipping</a>
            <a href="#/library">Company policies</a>
            <a href="#/membership">Membership</a>
            <a href={path('knowledge', 'What must sellers include in a listing?')}>Seller information</a>
            {admin && <a href="#/ops">Operations</a>}
          </div>
        </div>
        <div className="fine between">
          <span>
            {catalog.length.toLocaleString()} listings · {n.toLocaleString()} refreshed ·{' '}
            {lastUpdate ? new Date(lastUpdate).toLocaleString() : 'No refresh recorded'}
          </span>
          <span>USD · Stock counts and orders are simulated.</span>
        </div>
      </div>
    </footer>
  )
}
