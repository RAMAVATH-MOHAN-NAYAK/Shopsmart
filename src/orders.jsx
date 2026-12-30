import React, { useState } from 'react'
import { Trash2, Check, Truck, Package, ShieldCheck, Heart, Info, ChevronRight } from 'lucide-react'
import { useShop, Counter, Stock, Empty, path, go, Photo, Heading } from './shop.jsx'
import { money, inventory, displayPrice, stages } from '../shared/market.js'
import { Modal } from './components.jsx'
export const status = (o) => (o.cancelled ? 'Cancelled' : stages[o.events.length - 1])
export const when = (date) =>
  new Date(date).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
export function Cart() {
  const { cart, lookup, quantity, orders, transact, busy, profile, setSaved, log } = useShop()
  const [confirm, setConfirm] = useState(null)
  const rows = cart.map((it) => ({
    ...it,
    p: lookup(it.id) || {
      id: it.id,
      title: 'Listing no longer available',
      price: 0,
      listPrice: 0,
      available: false,
      brand: 'Removed from the feed',
    },
  }))
  const subtotal = rows.reduce((a, x) => a + displayPrice(x.p) * x.qty, 0)
  const total = rows.reduce((a, x) => a + x.p.price * x.qty, 0)
  const invalid = rows.some(({ qty, p }) => inventory(p, orders) < qty)
  const n = rows.reduce((a, x) => a + x.qty, 0)
  async function place() {
    const state = await transact('place', { total })
    setConfirm(null)
    if (state) {
      const order = state.orders[0]
      log('Order placed', order.id, {
        items: order.items.map((x) => x.title + ' × ' + x.qty),
        total: money(total),
        kind: 'Simulated',
      })
      go('orders', order.id)
    }
  }
  return (
    <>
      <h1>Shopping cart {n > 0 && <small>({n})</small>}</h1>
      {!rows.length ? (
        <Empty
          title="Your cart is empty"
          text="Browse the catalog or ask the assistant to help you choose."
        />
      ) : (
        <div className="splitPage">
          <div>
            {rows.map(({ qty, p }) => (
              <div className={'cartLine panel ' + (qty > inventory(p, orders) ? 'warning' : '')} key={p.id}>
                <a href={path('product', p.id)}>
                  <Photo p={p} alt={p.title} />
                </a>
                <div className="cartInfo">
                  <a className="title" href={path('product', p.id)}>
                    {p.title}
                  </a>
                  <small>
                    {p.brand} · {money(p.price)} each
                  </small>
                  <Stock p={p} />
                  {qty > inventory(p, orders) && (
                    <p className="error">This quantity is unavailable. Adjust it or remove the product.</p>
                  )}
                  <div className="row">
                    <button
                      className="link"
                      disabled={busy}
                      onClick={async () => {
                        if (await quantity(p, 0)) setSaved((s) => [...new Set([...s, p.id])])
                      }}
                    >
                      <Heart size={14} />
                      Save for later
                    </button>
                    <button disabled={busy} className="subtle" onClick={() => quantity(p, 0)}>
                      <Trash2 size={14} />
                      Remove
                    </button>
                  </div>
                </div>
                <Counter
                  value={qty}
                  max={inventory(p, orders)}
                  name={p.title}
                  setValue={(q) => quantity(p, q)}
                />
                <strong>{money(p.price * qty)}</strong>
              </div>
            ))}
            <a className="link" href="#/shop">
              Continue shopping
            </a>
          </div>
          <div className="panel bill">
            <h2>Order summary</h2>
            <div className="between">
              <span>
                Subtotal ({n} {n === 1 ? 'item' : 'items'})
              </span>
              {money(subtotal)}
            </div>
            <div className="between good">
              <span>Retailer savings</span>
              {subtotal > total ? '−' : ''}
              {money(subtotal - total)}
            </div>
            <div className="between">
              <span>{profile.tier} benefits</span>
              <a href={path('knowledge', 'What are the membership benefits?')} className="link">
                Check policy
              </a>
            </div>
            <div className="between">
              <span>Shipping</span>Not estimated
            </div>
            <div className="between total">
              <span>Estimated total</span>
              {money(total)}
            </div>
            <button className="primary" disabled={invalid || busy} onClick={() => setConfirm(total)}>
              Place simulated order
            </button>
            <small>
              No payment or real shipment. Shipping and taxes are excluded. Quantities use demo inventory.
            </small>
          </div>
        </div>
      )}
      {confirm !== null && (
        <Modal title="Review your order" onClose={() => setConfirm(null)}>
          <div className="form">
            {rows.map(({ p, qty }) => (
              <div className="between" key={p.id}>
                <span>
                  {p.title} × {qty}
                </span>
                <b>{money(p.price * qty)}</b>
              </div>
            ))}
            <p>
              Confirm this simulated order for {money(total)}. No money will be charged and no retailer will
              receive it.
            </p>
            {confirm !== total && (
              <p className="error">The price changed. Go back to the cart to review the new total.</p>
            )}
            <div className="buttons">
              <button onClick={() => setConfirm(null)}>Back to cart</button>
              <button disabled={busy || invalid} className="primary" onClick={place}>
                Confirm demo order
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
export function Orders() {
  const { value, orders, transact, log, lookup, busy, showSupport } = useShop()
  const [cancel, setCancel] = useState(false)
  const order = orders.find((o) => o.id === value) || orders[0]
  if (!order)
    return (
      <>
        <h1>My orders</h1>
        <Empty title="No orders yet" text="Place a simulated order to explore the delivery timeline." />
      </>
    )
  const step = order.events.length
  async function change(action) {
    if (await transact('change', { action, id: order.id }))
      log('Order tracking', order.id, {
        previous: status(order),
        status: action === 'cancel' ? 'Cancelled' : stages[step],
        source: 'Demo event',
      })
    setCancel(false)
  }
  return (
    <>
      <div className="between">
        <h1>Order tracking</h1>
        <span className="tag warm">Simulated delivery</span>
      </div>
      <div className="panel timeline">
        <div className="between">
          <div>
            <h3>
              {order.id} · {money(order.total)}
            </h3>
            <p>Placed {when(order.created)} · No delivery estimate</p>
          </div>
          <b className="tag">{status(order)}</b>
        </div>
        <div className="steps">
          {stages.map((s, i) => (
            <div key={s} className={i < step ? 'reached' : ''}>
              <span>{i < step ? <Check size={15} /> : i + 1}</span>
              {s}
            </div>
          ))}
        </div>
        {!order.cancelled && step < 6 && (
          <button className="plain" disabled={busy} onClick={() => change('advance')}>
            <Truck size={17} />
            Simulate next stage
          </button>
        )}
      </div>
      <div className="two">
        <div className="panel">
          <h3>Delivery events</h3>
          {order.events.map((date, i) => (
            <div className="event" key={i}>
              <Check size={17} />
              <div>
                <strong>{stages[i]}</strong>
                <small>
                  {when(date)} ·{' '}
                  {
                    [
                      'Order recorded',
                      'Demo inventory reserved',
                      'Picking and packing',
                      'Handed to the simulated carrier',
                      'Loaded for delivery',
                      'Delivery complete',
                    ][i]
                  }
                </small>
              </div>
            </div>
          ))}
          {order.cancelled && <p>Cancelled · {when(order.cancelledAt)}</p>}
          <h3>Order items</h3>
          {order.items.map((it) => (
            <a key={it.id} href={path('product', it.id)} className="mini">
              <Photo p={it} />
              <span>
                {it.title} × {it.qty}
              </span>
              <strong>{money(it.price * it.qty)}</strong>
            </a>
          ))}
        </div>
        <div>
          <div className="panel">
            <h3>Cancellation</h3>
            <p>
              {order.cancelled
                ? 'Your demo order has been cancelled.'
                : step < 4
                  ? 'This simulated order has not shipped yet.'
                  : 'The order has shipped. Check the current return policy or contact support.'}
            </p>
            <div className="row">
              {!order.cancelled && step < 4 && (
                <button className="plain" onClick={() => setCancel(true)}>
                  Cancel order
                </button>
              )}
              <a href={path('knowledge', 'Can I cancel an order after shipment?')} className="link">
                Check policy
              </a>
              <button className="link" onClick={showSupport}>
                Contact support
              </button>
            </div>
          </div>
          <div className="panel">
            <h3>My orders</h3>
            {orders.map((o) => (
              <a key={o.id} href={path('orders', o.id)} className="lineLink">
                <div>
                  {o.id}
                  <small>
                    {when(o.created)} · {o.items.length} {o.items.length === 1 ? 'product' : 'products'}
                  </small>
                </div>
                <span>{status(o)}</span>
              </a>
            ))}
          </div>
        </div>
      </div>
      {cancel && (
        <Modal title="Cancel this simulated order?" onClose={() => setCancel(false)}>
          <div className="form">
            <p>The reserved demo units will become available again.</p>
            <div className="buttons">
              <button onClick={() => setCancel(false)}>Keep order</button>
              <button className="primary" onClick={() => change('cancel')}>
                Confirm cancellation
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
