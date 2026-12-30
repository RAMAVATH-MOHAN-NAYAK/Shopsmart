import React, { useEffect, useState } from 'react'
import {
  Sparkles,
  Search,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  Truck,
  ShieldCheck,
  Check,
  Plus,
  X,
  RefreshCw,
  Star,
  ShoppingBag,
  Package,
  ArrowUpRight,
  BookOpen,
  Heart,
  Headphones,
  Scale,
} from 'lucide-react'
import {
  path,
  go,
  imageFor,
  Photo,
  useShop,
  Cards,
  Heading,
  Empty,
  Add,
  Compare,
  Save,
  Counter,
  Price,
  Stock,
  Rating,
  local,
  persist,
} from './shop.jsx'
import { categories, money, inventory, retailer } from '../shared/market.js'
import { suggest, explain } from '../shared/assistant.js'
function Categories() {
  const { catalog } = useShop()
  const covers = categories.map(
    (c) =>
      catalog.find((p) => p.category === c && p.available && p.localImage) ||
      catalog.find((p) => p.category === c && p.available) ||
      catalog.find((p) => p.category === c),
  )
  return (
    <div className="categories">
      {categories.map((c, i) => (
        <a key={c} className={'cat c' + i} href={path('shop', c)}>
          <Photo p={covers[i]} />
          <span>{c}</span>
          <small>{catalog.filter((p) => p.category === c).length} products</small>
        </a>
      ))}
    </div>
  )
}
const benefits = [
  ['Basic', 'Free', 'Standard delivery options', 'Policy assistant', 'Order tracking'],
  ['Prime', 'Paid tier', 'Delivery benefits on eligible items', 'Priority support', 'Early access to offers'],
  ['Premium', 'Paid tier', 'Prime benefits', 'Dedicated support', 'Extended warranty offers'],
]
function Plans() {
  const { profile, setProfile, note } = useShop()
  return (
    <div className="plans">
      {benefits.map(([name, tier, ...items]) => (
        <article className={'panel plan ' + name} key={name}>
          <div className="between">
            <h3>{name}</h3>
            <span className="tag">{name === profile.tier ? 'Your plan' : tier}</span>
          </div>
          {items.map((s) => (
            <p key={s}>
              <Check size={16} />
              {s}
            </p>
          ))}
          <a href={path('knowledge', 'What are the ' + name + ' membership benefits?')} className="link">
            Check policy
          </a>
          <button
            className="plain"
            disabled={profile.tier === name}
            onClick={() => {
              setProfile({ ...profile, tier: name })
              note('Demo membership updated.')
            }}
          >
            {profile.tier === name ? 'Selected' : 'Try ' + name + ' in demo'}
          </button>
        </article>
      ))}
    </div>
  )
}
export function Home() {
  const { catalog, lookup, recent, saved, profile, orders } = useShop()
  const featured = ['Audio', 'Laptops', 'Shoes', 'Smartphones']
    .map(
      (group) =>
        catalog
          .filter((p) => p.group === group && inventory(p, orders))
          .sort(
            (a, b) => Number(!!b.localImage) - Number(!!a.localImage) || (b.rating || 0) - (a.rating || 0),
          )[0],
    )
    .filter(Boolean)
  for (const p of catalog) {
    if (featured.length === 4) break
    if (!featured.includes(p) && inventory(p, orders)) featured.push(p)
  }
  const groups = [...saved, ...recent].map((id) => lookup(id)?.group)
  const score = (p) =>
    (groups.includes(p.group) ? 8 : 0) + (profile.interests.includes(p.category) ? 4 : 0) + (p.rating || 2)
  const rec = catalog
    .filter((p) => inventory(p, orders) && !featured.includes(p) && !recent.includes(p.id))
    .sort((a, b) => score(b) - score(a))
  const preferred = [...new Set(rec.map((p) => p.group))]
    .slice(0, 4)
    .map((g) => rec.find((p) => p.group === g))
  const [question, setQuestion] = useState('')
  return (
    <div className="home">
      <section className="hero">
        <div className="heroArt">
          <img
            src="/hero.webp"
            fetchPriority="high"
            alt="Headphones, a white sneaker and a smartwatch floating around a violet shopping bag"
          />
        </div>
        <div className="heroText">
          <div className="eyebrow">
            <Sparkles size={16} /> AI shopping assistant
          </div>
          <h1>
            Find your <em>perfect match.</em>
          </h1>
          <p>
            Tell us what you need and your budget. Get picks from the catalog with clear reasons for each one.
          </p>
          <div className="row heroCta">
            <a href="#/assistant" className="primary">
              <Sparkles size={18} />
              Find my perfect product
            </a>
            <a href="#/shop" className="plain">
              Browse the shop
            </a>
          </div>
        </div>
      </section>
      <section>
        <Heading more="View all" to="categories">
          Shop by category
        </Heading>
        <Categories />
      </section>
      <section>
        <Heading more="View all products">Featured products</Heading>
        <Cards items={featured} />
      </section>
      <section className="promptBand">
        <div>
          <h2>
            <Sparkles />
            Ask the shopping assistant
          </h2>
          <p>Try “Headphones for travel under $100”</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            go('assistant', question.trim() || 'Headphones for travel under $100')
          }}
        >
          <input
            aria-label="Describe a product"
            placeholder="What are you looking for?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={400}
          />
          <button className="primary">Find matches</button>
        </form>
      </section>
      <section>
        <Heading more="Edit preferences" to="account">
          Recommended for you
        </Heading>
        <Cards items={preferred} picks />
      </section>
      <section>
        <Heading more="Compare benefits" to="membership">
          Membership benefits
        </Heading>
        <Plans />
      </section>
    </div>
  )
}
export function CategoryPage() {
  const { catalog } = useShop()
  return (
    <>
      <h1>Shop by category</h1>
      <Categories />
      <div className="plans">
        {categories.map((c) => (
          <div key={c} className="panel">
            <h3>{c}</h3>
            {[...new Set(catalog.filter((p) => p.category === c).map((p) => p.group))].map((g) => (
              <a className="lineLink" key={g} href={path('shop', g)}>
                {g}
                <ChevronRight size={16} />
              </a>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
export function Membership() {
  return (
    <>
      <h1>Membership benefits</h1>
      <p className="lede">
        Explore the three sample plans. Changes affect the demo only and carry no charge. Check the active
        policy for eligibility.
      </p>
      <Plans />
    </>
  )
}
export function Wishlist() {
  const { saved, lookup } = useShop()
  return (
    <>
      <h1>Wishlist</h1>
      {saved.length ? (
        <Cards items={saved.map(lookup).filter(Boolean)} />
      ) : (
        <Empty title="Nothing saved yet" text="Select the heart on a product to keep it here." />
      )}
    </>
  )
}
export function Catalog() {
  const { value, catalog, orders, compare } = useShop()
  const groups = [...new Set(catalog.map((p) => p.group))]
  const start = categories.find((c) => c === value) || groups.find((g) => g === value) || ''
  const [cat, setCat] = useState(start),
    [query, setQuery] = useState(start ? '' : value),
    [brands, setBrands] = useState([]),
    [min, setMin] = useState(''),
    [max, setMax] = useState(''),
    [stars, setStars] = useState(0),
    [stock, setStock] = useState(false),
    [sort, setSort] = useState('Recommended'),
    [page, setPage] = useState(1),
    [mobile, setMobile] = useState(false)
  const search = query ? suggest(query, catalog, orders, {}, true).items : catalog
  const subset = search.filter((p) => !cat || cat === p.category || cat === p.group)
  const result = subset.filter(
    (p) =>
      (!brands.length || brands.includes(p.brand)) &&
      (!min || p.price >= +min * 100) &&
      (!max || p.price <= +max * 100) &&
      (!stars || p.rating >= stars) &&
      (!stock || inventory(p, orders) > 0),
  )
  if (sort === 'Lowest price') result.sort((a, b) => a.price - b.price)
  if (sort === 'Highest price') result.sort((a, b) => b.price - a.price)
  if (sort === 'Top rated') result.sort((a, b) => b.rating - a.rating)
  if (sort === 'Recommended' && !query)
    result.sort(
      (a, b) => (inventory(b, orders) > 0) - (inventory(a, orders) > 0) || (b.rating || 0) - (a.rating || 0),
    )
  const size = 9,
    pages = Math.ceil(result.length / size)
  useEffect(() => {
    setPage(1)
  }, [query, cat, brands, min, max, stars, stock, sort])
  const change = (i) => {
    setPage(i)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function clear() {
    setCat('')
    setBrands([])
    setMin('')
    setMax('')
    setStars(0)
    setStock(false)
    setQuery('')
    history.replaceState(null, '', '#/shop')
  }
  const toggle = (b) => setBrands(brands.includes(b) ? brands.filter((x) => x !== b) : [...brands, b])
  const chips = [
    [cat, () => setCat('')],
    ...[...brands].map((b) => [b, () => toggle(b)]),
    [
      min || max ? (min ? '$' + min : '$0') + ' – ' + (max ? '$' + max : 'Any') : '',
      () => {
        setMin('')
        setMax('')
      },
    ],
    [stars ? stars + ' stars & up' : '', () => setStars(0)],
    [stock ? 'In stock' : '', () => setStock(false)],
    [query, () => setQuery('')],
  ].filter((x) => x[0])
  return (
    <div className="browse">
      <aside className={'filters panel ' + (mobile ? 'visible' : '')}>
        <div className="between">
          <h3>Filters</h3>
          <button className="link" onClick={clear}>
            Clear all
          </button>
        </div>
        <fieldset>
          <legend>Category</legend>
          {categories.map((c) => (
            <React.Fragment key={c}>
              <label>
                <input type="checkbox" checked={cat === c} onChange={() => setCat(cat === c ? '' : c)} />
                {c}
              </label>
              {(c === 'Electronics' ||
                cat === c ||
                catalog.some((p) => p.category === c && p.group === cat)) &&
                [...new Set(catalog.filter((p) => p.category === c).map((p) => p.group))].map((g) => (
                  <label className="sub" key={g}>
                    <input type="checkbox" checked={cat === g} onChange={() => setCat(cat === g ? '' : g)} />
                    {g}
                  </label>
                ))}
            </React.Fragment>
          ))}
        </fieldset>
        <fieldset>
          <legend>Brand</legend>
          <div className="brandfilter">
            {[...new Set(subset.map((p) => p.brand))].sort().map((b) => (
              <label key={b}>
                <input type="checkbox" checked={brands.includes(b)} onChange={() => toggle(b)} />
                {b}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Price range ($)</legend>
          <div className="row">
            <input
              type="number"
              min="0"
              value={min}
              aria-label="Minimum price"
              placeholder="Min"
              onChange={(e) => setMin(e.target.value)}
            />
            <input
              type="number"
              min="0"
              value={max}
              aria-label="Maximum price"
              placeholder="Max"
              onChange={(e) => setMax(e.target.value)}
            />
          </div>
        </fieldset>
        <fieldset>
          <legend>Minimum rating</legend>
          {[4, 3].map((n) => (
            <label key={n}>
              <input type="checkbox" checked={stars === n} onChange={() => setStars(stars === n ? 0 : n)} />
              {n} stars and up
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Availability</legend>
          <label>
            <input type="checkbox" checked={stock} onChange={() => setStock(!stock)} />
            In stock only
          </label>
        </fieldset>
        <button className="mobile primary" onClick={() => setMobile(false)}>
          Show {result.length} results
        </button>
      </aside>
      <div className="results">
        <div className="between">
          <div>
            <h1>{query ? '“' + query + '”' : cat || 'Shop all'}</h1>
            <small>
              {result.length
                ? 'Showing ' + ((page - 1) * size + 1) + '–' + Math.min(page * size, result.length) + ' of '
                : ''}
              {result.length} products
            </small>
          </div>
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
            {['Recommended', 'Lowest price', 'Highest price', 'Top rated'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="chips">
          <button className="mobile plain" onClick={() => setMobile(!mobile)}>
            <SlidersHorizontal size={16} />
            Filters
          </button>
          {chips.map(([k, remove], i) => (
            <button className="chip" key={i} onClick={remove}>
              {k}
              <X size={13} />
            </button>
          ))}
          {chips.length > 0 && (
            <button onClick={clear} className="link">
              Clear filters
            </button>
          )}
          <a href={path('assistant', query || cat)} className="chip">
            <Sparkles size={15} />
            Ask AI{query || cat ? ' about these' : ''}
          </a>
        </div>
        {result.length ? (
          <Cards items={result.slice((page - 1) * size, page * size)} />
        ) : (
          <Empty title="No products match" text="Try a different search or remove a filter.">
            <button className="primary" onClick={clear}>
              Clear all filters
            </button>
          </Empty>
        )}
        {pages > 1 && (
          <div className="pagination">
            <button className="plain" onClick={() => change(page - 1)} disabled={page === 1}>
              Previous
            </button>
            {Array.from({ length: pages }, (_, i) => i + 1)
              .filter((i) => Math.abs(i - page) <= 2)
              .map((i) => (
                <button key={i} className={page === i ? 'primary' : 'plain'} onClick={() => change(i)}>
                  {i}
                </button>
              ))}
            <button className="plain" disabled={page === pages} onClick={() => change(page + 1)}>
              Next
            </button>
          </div>
        )}
      </div>
      {compare.length > 0 && (
        <a href="#/compare" className="compareFloat">
          <Scale size={17} />
          Compare ({compare.length}/4)
        </a>
      )}
    </div>
  )
}
export function Details() {
  const { value, lookup, orders, cart, catalog, visit } = useShop()
  const p = lookup(value)
  const [selected, setSelected] = useState(0),
    [qty, setQty] = useState(1),
    [broken, setBroken] = useState([])
  useEffect(() => {
    if (p) visit(p)
  }, [value])
  if (!p) return <Empty title="Product not found" text="Choose another listing." />
  const photos = [...new Set([imageFor(p), p.thumbnail, ...p.images])].filter((s) => !broken.includes(s))
  const count = inventory(p, orders),
    remaining = count - (cart.find((l) => l.id === p.id)?.qty || 0)
  const subject = p.group === 'Laptops' ? 'laptop' : p.group === 'Smartphones' ? 'smartphone' : p.title
  return (
    <>
      <div className="crumb">
        <a href="#/home">Home</a> / <a href="#/shop">Shop</a> / <a href={path('shop', p.group)}>{p.group}</a>{' '}
        / {p.title}
      </div>
      <div className="detail">
        <div>
          <div className="mainPhoto">
            <img
              alt={p.full}
              src={photos[selected] || photos[0] || '/mark.svg'}
              onError={() => {
                if (photos.length) setBroken([...broken, photos[selected] || photos[0]])
                setSelected(0)
              }}
            />
          </div>
          <div className="thumbs">
            {photos.map((src, i) => (
              <button key={src} className={selected === i ? 'selected' : ''} onClick={() => setSelected(i)}>
                <img
                  src={src}
                  alt={'Photo ' + (i + 1)}
                  onError={() => {
                    if (i) setBroken((prev) => [...prev, src])
                  }}
                />
              </button>
            ))}
          </div>
        </div>
        <div className="summary">
          <small>
            {p.brand} · {p.group} · {p.sku}
          </small>
          <h1>{p.title}</h1>
          <div className="row">
            <Rating p={p} count />
            <Stock p={p} />
          </div>
          <Price p={p} />
          {p.full !== p.title && <p>{p.full}</p>}
          {p.description && (
            <details className="listingCopy">
              <summary>Retailer description</summary>
              <p>{p.description}</p>
            </details>
          )}
          <div className="specs">
            {Object.entries(p.features).map(([key, val]) => (
              <div key={key}>
                <small>{key}</small>
                {val}
              </div>
            ))}
          </div>
          <div className="shipping">
            <p>
              <Truck size={17} />
              Delivery estimate unavailable in demo
            </p>
            <p>
              <ShieldCheck size={17} />
              <a href={path('knowledge', 'What is the warranty period for this ' + subject + '?')}>
                Check warranty policy
              </a>
            </p>
          </div>
          <div className="row">
            <Counter name={p.title} value={qty} max={remaining} setValue={setQty} />
            <Add p={p} qty={qty} />
            <Save p={p} />
            <Compare p={p} />
          </div>
          <small>
            {count} simulated units · {p.live ? 'Price & availability refreshed' : 'Saved listing'} ·{' '}
            <a className="link" target="_blank" rel="noreferrer" href={p.url}>
              {retailer(p)} <ArrowUpRight size={13} />
            </a>
          </small>
        </div>
      </div>
      <div className="insight">
        <h3>
          <Sparkles size={18} />
          Is this right for you?
        </h3>
        <p>
          {explain(p, {})}.{' '}
          {p.group === 'Laptops'
            ? 'The catalog does not confirm RAM upgrades or a dedicated graphics card.'
            : p.features['Noise control']
              ? 'Noise cancellation is listed, making this a candidate for noisy commutes.'
              : 'Compare price, availability and listed features against similar options before deciding.'}
        </p>
        <div className="chips">
          <a className="chip" href={path('assistant', p.title)}>
            Find similar options
          </a>
          <a
            className="chip"
            href={path(
              'knowledge',
              subject === 'laptop' ? 'Can I return an opened laptop?' : 'Can I return ' + subject + '?',
            )}
          >
            Can I return this?
          </a>
          <a
            className="chip"
            href={path('knowledge', 'What is the warranty period for this ' + subject + '?')}
          >
            What is the warranty period?
          </a>
        </div>
      </div>
      <Heading more="Browse all" value={p.group}>
        You may also like
      </Heading>
      <Cards items={catalog.filter((q) => q.group === p.group && p.id !== q.id).slice(0, 4)} />
    </>
  )
}
export function ComparePage() {
  const { compare, setCompare, lookup, toggle, orders } = useShop()
  const ps = compare.map(lookup).filter(Boolean),
    [budget, setBudget] = useState(local('budget', 1000))
  const lowest = Math.min(...ps.map((p) => p.price)),
    best = Math.max(...ps.map((p) => p.rating || 0))
  const entries = [
    ['Price', (p) => money(p.price)],
    [
      'Budget fit',
      (p) => (budget === '' ? 'Set budget' : p.price <= budget * 100 ? 'Within budget' : 'Above budget'),
    ],
    ['Brand', (p) => p.brand],
    ['Category', (p) => p.group],
    ['Rating', (p) => p.rating?.toFixed(1)],
    ['Availability', (p) => (inventory(p, orders) ? 'In stock' : 'Out of stock')],
    ...[
      ...new Set(['Processor', 'Memory', 'Storage', 'Weight', ...ps.flatMap((p) => Object.keys(p.features))]),
    ].map((k) => [k, (p) => p.features[k]]),
    ['Warranty', (p) => 'Check policy'],
    ['Returns', (p) => 'Check policy'],
  ]
  return (
    <>
      <div className="between">
        <h1>Compare products</h1>
        <div className="row">
          {ps.length < 4 && (
            <a className="primary" href="#/shop">
              <Plus size={17} />
              Add product
            </a>
          )}
          {ps.length > 0 && (
            <button className="link" onClick={() => setCompare([])}>
              Clear comparison
            </button>
          )}
        </div>
      </div>
      {!ps.length ? (
        <Empty
          title="Choose up to four products"
          text="Use Compare on a product card to see the differences here."
        />
      ) : (
        <>
          <div className="between">
            <p>{ps.length} of 4 selected. Different values are highlighted.</p>
            <label>
              Budget ($){' '}
              <input
                className="budget"
                type="number"
                min="0"
                value={budget}
                onChange={(e) => {
                  setBudget(e.target.value)
                  persist('budget', e.target.value)
                }}
              />
            </label>
          </div>
          <div className="tableWrap">
            <table className="comparison">
              <thead>
                <tr>
                  <th>Product</th>
                  {ps.map((p) => (
                    <td key={p.id}>
                      <a href={path('product', p.id)}>
                        <Photo p={p} />
                        <strong>{p.title}</strong>
                      </a>
                      <div className="row">
                        <Add p={p} />
                        <Save p={p} />
                      </div>
                      <button className="link" onClick={() => toggle('compare', p.id)}>
                        Remove
                      </button>
                    </td>
                  ))}
                </tr>
              </thead>
              <tbody>
                {entries.map(([name, get]) => (
                  <tr key={name} className={new Set(ps.map(get)).size > 1 ? 'diff' : ''}>
                    <th>{name}</th>
                    {ps.map((p) => (
                      <td key={p.id}>
                        {get(p) === 'Check policy' ? (
                          <a
                            href={path('knowledge', 'What is the ' + name + ' policy for ' + p.group + '?')}
                            className="link"
                          >
                            Check policy
                          </a>
                        ) : (
                          get(p) || 'Not listed'
                        )}{' '}
                        {name === 'Price' && p.price === lowest && <span className="tag good">Lowest</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="insight">
            <h3>
              <Sparkles size={18} />
              Trade-offs
            </h3>
            {ps.map((p) => (
              <p key={p.id}>
                <b>{p.title}</b> ·{' '}
                {p.price === lowest ? 'Lowest price' : money(p.price - lowest) + ' above the cheapest option'}
                {best && p.rating === best ? ' · Highest listed rating' : ''}.{' '}
                {p.features.Memory && p.features.Memory + ' RAM.'}{' '}
                {p.rating ? '' : 'No customer rating provided.'}
              </p>
            ))}
            <a className="link" href="#/shop">
              Return to catalog
            </a>
          </div>
        </>
      )}
    </>
  )
}
export function Account() {
  const { profile, setProfile, docs, tickets, note, admin } = useShop()
  const [draft, set] = useState(profile)
  return (
    <>
      <h1>My account</h1>
      <div className="two">
        <form
          className="form panel"
          onSubmit={(e) => {
            e.preventDefault()
            setProfile(draft)
            note('Preferences saved on this device.')
          }}
        >
          <h3>Shopping preferences</h3>
          <label>
            Display name
            <input
              value={draft.name}
              maxLength={45}
              onChange={(e) => set({ ...draft, name: e.target.value })}
              placeholder="Your name"
            />
          </label>
          <p>Choose your favorite categories for recommendations.</p>
          <div className="chips">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                className={'chip ' + (draft.interests.includes(c) ? 'chosen' : '')}
                onClick={() =>
                  set({
                    ...draft,
                    interests: draft.interests.includes(c)
                      ? draft.interests.filter((k) => k !== c)
                      : [...draft.interests, c],
                  })
                }
              >
                {c}
              </button>
            ))}
          </div>
          <button className="primary">Save preferences</button>
        </form>
        <div className="panel">
          <h3>
            {profile.name || 'Shopper'} · {profile.tier}
          </h3>
          {[
            ['orders', 'My orders'],
            ['wishlist', 'Wishlist'],
            ['membership', 'Membership plans'],
            ['knowledge', 'Knowledge assistant'],
            ['library', 'Policy library'],
            ...(admin ? [['ops', 'Operations console']] : []),
          ].map(([url, title]) => (
            <a key={url} className="lineLink" href={path(url)}>
              {title}
              <ChevronRight size={15} />
            </a>
          ))}
          {docs.locked && (
            <button className="plain" onClick={() => location.reload()}>
              Sign out
            </button>
          )}
        </div>
      </div>
      <Heading>My support requests</Heading>
      {tickets.map((t) => (
        <div className="panel" key={t.id}>
          <b>
            {t.id} · {t.open ? 'Open' : 'Resolved'}
          </b>
          <p>{t.message}</p>
        </div>
      ))}
      {!tickets.length && <p>No support requests yet.</p>}
    </>
  )
}
