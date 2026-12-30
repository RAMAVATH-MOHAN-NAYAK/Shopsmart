import React, { useState } from 'react'
import {
  Boxes,
  LayoutDashboard,
  Truck,
  Tags,
  Bot,
  Files,
  ClipboardList,
  Headphones,
  Activity,
  Store,
  Check,
  RefreshCw,
  Bell,
  Search,
  ChevronRight,
} from 'lucide-react'
import { useShop, useStored, path, go, Photo, Logo, Heading } from './shop.jsx'
import { status, when } from './orders.jsx'
import { Knowledge } from './assistants.jsx'
import { inventory, money, stages } from '../shared/market.js'
const tabs = [
  ['dashboard', 'Operations dashboard', LayoutDashboard],
  ['inventory', 'Inventory & warehouses', Boxes],
  ['fulfillment', 'Fulfillment', Truck],
  ['offers', 'Promotions & pricing', Tags],
  ['agents', 'AI agent center', Bot],
  ['documents', 'Knowledge documents', Files],
  ['audit', 'AI decision audit', ClipboardList],
  ['support', 'Customer support', Headphones],
  ['health', 'System health', Activity],
]
const agents = [
  'Shopping intent',
  'Product recommendation',
  'Knowledge retrieval',
  'Order tracking',
  'Inventory monitoring',
  'Fulfillment coordination',
  'Customer support',
]
const warehouses = ['WH-01 North', 'WH-02 West', 'WH-03 South']
function Metrics({ values }) {
  return (
    <div className="metrics">
      {Object.entries(values).map(([name, n]) => (
        <div key={name} className="panel">
          <small>{name}</small>
          <strong>{n}</strong>
        </div>
      ))}
    </div>
  )
}
function Record({ title, rows }) {
  return (
    <div className="panel record">
      <h3>{title}</h3>
      {Object.entries(rows).map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <span>{typeof v === 'object' ? JSON.stringify(v) : String(v ?? 'Not supplied')}</span>
        </div>
      ))}
    </div>
  )
}
function Warehouse({ stock }) {
  const [selected, choose] = useState(null),
    [q, search] = useState(''),
    [wh, setWh] = useState('All warehouses'),
    [low, only] = useState(false)
  const pick = stock.find((p) => p.id === selected) || stock.find((p) => p.n > 0 && p.n <= 4) || stock[0]
  const setPick = (p) => choose(p.id)
  const shown = stock.filter(
    (p) =>
      (!low || p.n <= 4) &&
      (wh === 'All warehouses' || p.wh === wh) &&
      (p.full + ' ' + p.sku + ' ' + p.id).toLowerCase().includes(q.toLowerCase()),
  )
  const { orders } = useShop()
  if (!pick) return <p>No inventory yet.</p>
  return (
    <>
      <Metrics
        values={{
          'In stock': stock.filter((p) => p.n > 4).length,
          'Low stock': stock.filter((p) => p.n > 0 && p.n <= 4).length,
          'Out of stock': stock.filter((p) => !p.n).length,
          Warehouses: 3,
        }}
      />
      <div className="workgrid">
        <div className="panel">
          <div className="row filtersInline">
            <input
              type="search"
              aria-label="Search inventory"
              placeholder="Product or SKU"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <select value={wh} onChange={(e) => setWh(e.target.value)}>
              {['All warehouses', ...warehouses].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <label>
              <input type="checkbox" checked={low} onChange={() => only(!low)} /> Low stock
            </label>
          </div>
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  {['Product', 'Warehouse', 'Available', 'Reorder at', 'Status'].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} className={p.id === pick.id ? 'diff' : ''}>
                    <td>
                      <button className="link" onClick={() => setPick(p)}>
                        {p.title}
                      </button>
                      <small>{p.sku}</small>
                    </td>
                    <td>{p.wh}</td>
                    <td>{p.n}</td>
                    <td>4</td>
                    <td>
                      <span className={'tag ' + (p.n > 4 ? 'good' : 'warm')}>
                        {p.n > 4 ? 'In stock' : p.n ? 'Low' : 'Out'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && <p>No matching inventory.</p>}
          </div>
        </div>
        <div>
          <Record
            title={pick.title}
            rows={{
              SKU: pick.sku,
              ...Object.fromEntries(warehouses.map((w) => [w, w === pick.wh ? pick.n : 0])),
              History:
                orders
                  .filter((o) => o.items.some((i) => i.id === pick.id))
                  .map((o) => o.id + ' · ' + status(o))
                  .join(', ') || 'Initial demo allocation',
              Risk: pick.n <= 4 ? 'High' : pick.n <= 8 ? 'Medium' : 'Low',
            }}
          />
          <div className="panel">
            <h3>Shortage risk</h3>
            <p>Simulated from available units and reorder thresholds.</p>
            {stock
              .filter((p) => p.n < 5)
              .slice(0, 4)
              .map((p) => (
                <button className="lineLink" key={p.id} onClick={() => setPick(p)}>
                  {p.title}
                  <b>{p.n}</b>
                </button>
              ))}
          </div>
        </div>
      </div>
    </>
  )
}
function Audit() {
  const { audit } = useShop(),
    [selected, pick] = useState(null)
  const entry = audit.find((x) => x.id === selected) || audit[0]
  return (
    <div className="workgrid">
      <div className="panel">
        <h3>Read-only activity</h3>
        <p>Recent decisions and actions from this browser.</p>
        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                {['Audit ID', 'Time', 'Decision', 'Reference', 'Status'].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {audit.map((a) => (
                <tr key={a.id}>
                  <td>
                    <button onClick={() => pick(a.id)} className="link">
                      {a.id}
                    </button>
                  </td>
                  <td>{when(a.time)}</td>
                  <td>{a.type}</td>
                  <td>{a.reference}</td>
                  <td>{a.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!entry && <p>Ask a question or review a task to create an audit record.</p>}
      </div>
      {entry && (
        <Record
          title={entry.id}
          rows={{ Decision: entry.type, Reference: entry.reference, ...entry.detail, Status: entry.status }}
        />
      )}
    </div>
  )
}
function Agents({ states, save, low }) {
  const { log, orders, audit } = useShop()
  const [which, pick] = useState(4)
  const task = (i) => ({
    id: 'TASK-' + (5520 + i),
    name: agents[i],
    ref: [
      ...[
        'Search query',
        'Catalog',
        'Approved policies',
        orders[0]?.id || 'No active order',
        low[0]?.title,
        orders[0]?.id || 'Demo shipment',
        'Support queue',
      ],
    ][i],
    state: states[i] || ([4, 5].includes(i) ? 'Needs approval' : 'Ready'),
  })
  const t = task(which)
  function decide(state) {
    save({ ...states, [which]: state })
    log(
      'Agent review',
      t.id,
      { agent: t.name, reference: t.ref, action: state, scope: 'Simulation only' },
      state,
    )
  }
  return (
    <>
      <div className="notice">
        Simulated workflows. An approval records a decision only. It cannot place an order, change a
        retailer’s price or modify stock.
      </div>
      <div className="chips">
        {agents.map((s, i) => (
          <button key={s} onClick={() => pick(i)} className={'chip ' + (i === which ? 'chosen' : '')}>
            {s}
          </button>
        ))}
      </div>
      <div className="workgrid">
        <div className="panel">
          <h3>Execution history</h3>
          {agents.map((a, i) => (
            <button onClick={() => pick(i)} className="lineLink" key={a}>
              <div>
                <b>{task(i).id}</b> · {a}
                <small>{task(i).ref}</small>
              </div>
              <span className="tag">{task(i).state}</span>
            </button>
          ))}
        </div>
        <div className="panel">
          <h3>{t.id}</h3>
          <p>
            {t.name} · {t.state}
          </p>
          {[
            'Trigger · ' + t.ref,
            'Review · ' +
              [
                'Read shopping request',
                'Rank eligible products',
                'Check approved sources',
                'Read tracking events',
                'Check demo inventory',
                'Check shipment status',
                'Read support tickets',
              ][which],
            'Decision · ' +
              [
                'Extract shopping preferences',
                'Present catalog matches',
                'Show citations',
                'Show the latest status',
                'Suggest restocking this product',
                'Propose a logistics review',
                'Flag a support request',
              ][which],
          ].map((s) => (
            <div key={s} className="event">
              <Check size={17} />
              {s}
            </div>
          ))}
          {t.state === 'Needs approval' ? (
            <div className="row">
              <button className="primary" onClick={() => decide('Approved')}>
                Approve
              </button>
              <button className="plain" onClick={() => decide('Rejected')}>
                Reject
              </button>
            </div>
          ) : t.state === 'Ready' ? (
            <button className="plain" onClick={() => decide('Completed')}>
              Run simulation
            </button>
          ) : (
            <p>Decision recorded.</p>
          )}
          <a href="#/ops/audit" className="lineLink">
            View audit records
            <ChevronRight size={16} />
          </a>
        </div>
      </div>
    </>
  )
}
export function Operations() {
  const {
    value,
    catalog,
    orders,
    tickets,
    setTickets,
    audit,
    log,
    docs,
    updateFeed,
    lastUpdate,
    feed,
    request,
    note,
  } = useShop()
  const [states, save] = useStored('tasks', {}),
    [days, period] = useState(7)
  const stock = catalog.map((p, i) => ({ ...p, n: inventory(p, orders), wh: warehouses[i % 3] })),
    low = stock.filter((p) => p.n <= 4)
  const key = tabs.find((x) => x[0] === value) || tabs[0]
  const pending = orders.filter((o) => !o.cancelled && o.events.length < 6)
  const active = orders.filter((o) => o.created > Date.now() - days * 86400000 && !o.cancelled)
  const discounts = catalog.filter((p) => p.available && p.listPrice > p.price)
  const [refreshing, setRefreshing] = useState(false)
  async function syncCatalog() {
    setRefreshing(true)
    try {
      const stats = await request('catalog/sync', 'POST', {})
      await updateFeed()
      const ok = stats.results.filter((r) => r.success).length
      log('Retailer sync', 'Catalog', { refreshed: ok, feeds: stats.results.length })
      note(ok + ' of ' + stats.results.length + ' feeds refreshed. Other feeds kept their previous data.')
    } catch (e) {
      note(e.message)
    } finally {
      setRefreshing(false)
    }
  }
  const live = catalog.filter((p) => p.live).length
  return (
    <div className="operations">
      <aside className="opnav">
        <Logo />
        <small>Operations console</small>
        {tabs.map(([k, s, I]) => (
          <a key={k} href={path('ops', k)} className={key[0] === k ? 'selected' : ''}>
            <I size={18} />
            {s}
          </a>
        ))}
        <a href="#/home">
          <Store size={17} />
          Back to storefront
        </a>
      </aside>
      <div className="opbody">
        <div className="between">
          <h1>{key[1]}</h1>
          <div className="row">
            <span className="tag warm">Demo operations</span>
            <a href="#/ops/inventory" aria-label="Inventory alerts">
              <Bell size={20} />
            </a>
            <b>Admin</b>
          </div>
        </div>
        {key[0] === 'dashboard' && (
          <>
            <div className="row">
              <select value={days} onChange={(e) => period(+e.target.value)}>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </select>
              <small>Charts show this shopper’s simulated orders and inventory.</small>
            </div>
            <Metrics
              values={{
                'Catalog products': stock.length,
                'Low stock': low.length,
                'Pending orders': pending.length,
                'At-risk shipments': pending.filter(
                  (o) => o.events.length === 4 && Date.now() - o.events.at(-1) > 86400000,
                ).length,
                'Open inquiries': tickets.filter((t) => t.open).length,
              }}
            />
            <div className="dashgrid">
              <div className="panel">
                <h3>Orders by stage</h3>
                {stages.map((s) => {
                  const n = active.filter((o) => status(o) === s).length
                  return (
                    <div className="bar" key={s}>
                      <div className="between">
                        {s}
                        <b>{n}</b>
                      </div>
                      <div>
                        <span style={{ width: (100 * n) / Math.max(1, active.length) + '%' }} />
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="panel">
                <h3>Warehouse inventory</h3>
                {warehouses.map((w) => {
                  const n = stock.filter((p) => p.wh === w).reduce((s, p) => s + p.n, 0)
                  return (
                    <div key={w} className="bar">
                      <div className="between">
                        {w}
                        <b>{n} units</b>
                      </div>
                      <div>
                        <span style={{ width: Math.min(100, n / 4) + '%' }} />
                      </div>
                    </div>
                  )
                })}
                <a href="#/ops/inventory" className="link">
                  Explore inventory
                </a>
              </div>
              <div className="panel">
                <h3>Alerts</h3>
                {low.slice(0, 4).map((p) => (
                  <a className="lineLink" href="#/ops/inventory" key={p.id}>
                    {p.title}
                    <b>{p.n} left</b>
                  </a>
                ))}
              </div>
              <div className="panel">
                <h3>AI agent tasks</h3>
                <p>{[4, 5].filter((i) => !states[i]).length} awaiting approval</p>
                <a href="#/ops/agents" className="link">
                  Review tasks
                </a>
              </div>
              <div className="panel">
                <h3>Promotions & pricing</h3>
                <p>{discounts.length} listed reductions</p>
                <a href="#/ops/offers" className="link">
                  Check pricing
                </a>
              </div>
              <div className="panel">
                <h3>Decision audit</h3>
                <p>{audit.length} local records</p>
                <a href="#/ops/audit" className="link">
                  Review activity
                </a>
              </div>
            </div>
          </>
        )}
        {value === 'inventory' && <Warehouse stock={stock} />}
        {value === 'documents' && <Knowledge asLibrary />}
        {value === 'agents' && <Agents {...{ states, save, low }} />}
        {value === 'audit' && <Audit />}
        {value === 'fulfillment' && (
          <div className="panel">
            <h3>Fulfillment queue</h3>
            {orders.map((o) => (
              <a key={o.id} className="lineLink" href={path('orders', o.id)}>
                {o.id} · {when(o.created)}
                <b>{status(o)}</b>
              </a>
            ))}
            {!orders.length && <p>No simulated orders to fulfill.</p>}
          </div>
        )}
        {value === 'offers' && (
          <div className="panel">
            <h3>Retailer price reductions</h3>
            {discounts.map((p) => (
              <a key={p.id} className="mini" href={path('product', p.id)}>
                <Photo p={p} />
                <span>{p.title}</span>
                <del>{money(p.listPrice)}</del>
                <b>{money(p.price)}</b>
              </a>
            ))}
          </div>
        )}
        {value === 'support' && (
          <div className="panel">
            <h3>Support requests</h3>
            {!tickets.length && <p>No requests in this browser.</p>}
            {tickets.map((t) => (
              <div key={t.id} className="lineLink">
                <div>
                  {t.id}
                  <p>{t.message}</p>
                </div>
                <button
                  className="plain"
                  disabled={!t.open}
                  onClick={() => {
                    setTickets(tickets.map((r) => (r === t ? { ...r, open: false } : r)))
                    log('Customer support', t.id, { state: 'Resolved' })
                  }}
                >
                  {t.open ? 'Resolve' : 'Resolved'}
                </button>
              </div>
            ))}
          </div>
        )}
        {value === 'health' && (
          <>
            <Record
              title="Service status"
              rows={{
                'Product store': feed.storage,
                'Total products': catalog.length,
                'Product retrieval': feed.indexing
                  ? 'Updating product vectors'
                  : docs.productModel
                    ? 'Hybrid search enabled'
                    : 'Local description and specification search',
                'Retailer updates': live + ' refreshed, ' + (stock.length - live) + ' cached',
                'Last check': lastUpdate ? when(lastUpdate) : 'Snapshot only',
                'Policy index': docs.docs.length + ' documents',
                'Product assistant': docs.productModel || 'Catalog facts only',
                'Policy engine': 'Local document search',
                'Order processing': 'Simulated',
                'Payment service': 'Disabled',
              }}
            />
            <button
              className="primary"
              disabled={refreshing || feed.syncing || feed.indexing}
              onClick={syncCatalog}
            >
              <RefreshCw size={16} />
              {refreshing || feed.syncing
                ? 'Syncing retailers…'
                : feed.indexing
                  ? 'Updating index…'
                  : 'Sync retailer catalog'}
            </button>
            <div className="panel">
              <h3>Retailer feeds</h3>
              {!feed.results.length && <p>Starter catalog loaded. Run a sync to verify current listings.</p>}
              {feed.results.map((r) => (
                <div className="lineLink" key={r.source}>
                  <span>
                    {catalog.find((p) => p.source === r.source)?.url.split('/')[2] || r.source} · {r.source}
                  </span>
                  <span className={'tag ' + (r.success ? 'good' : 'warm')}>
                    {r.success ? r.count + ' products' : r.error + ' · cached'}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
