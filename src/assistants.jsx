import { splitRequest } from '../shared/routing.js'
import React, { useState, useEffect, useRef } from 'react'
import {
  Sparkles,
  Send,
  MessageSquare,
  Trash2,
  Plus,
  FileText,
  BookOpen,
  ShieldCheck,
  Check,
  ThumbsUp,
  ThumbsDown,
  LoaderCircle,
  RefreshCw,
  Info,
  FilePlus2,
  CircleHelp,
  Scale,
  Search,
} from 'lucide-react'
import {
  useShop,
  Heading,
  path,
  go,
  Photo,
  Stock,
  Price,
  Add,
  Save,
  Compare,
  Rating,
  local,
  persist,
} from './shop.jsx'
import { money, inventory } from '../shared/market.js'
import { explain, answerAboutItems } from '../shared/assistant.js'
import { api } from './api.js'
import { currentDocuments } from '../shared/documents.js'
import { Upload, Reader, Library, Help } from './components.jsx'
const sampleQueries = [
  'Can I return an opened laptop?',
  'What is the refund timeline?',
  'Does Prime include free delivery?',
  'Can I cancel an order after shipment?',
  'What is the smartphone warranty period?',
  'What does ShopSmart do?',
]
const shopPrompts = [
  'A laptop under $1,000 for Java and AI projects',
  'A laptop under $900 and its return policy',
  'Best phone under $450',
  'Headphones for noisy commutes under $100',
  'Gift ideas under $50',
  'Compare two laptops',
]
const sessions = { shop: [], knowledge: [] }
function useChat(kind) {
  const [rooms, setRooms] = useState(sessions[kind]),
    [active, setActive] = useState(null),
    [q, set] = useState(''),
    [pending, busy] = useState(false)
  const turns = rooms.find((r) => r.id === active)?.turns || []
  const input = useRef(),
    scroll = useRef()
  useEffect(() => {
    sessions[kind] = rooms
  }, [rooms])
  useEffect(() => {
    if (scroll.current)
      scroll.current.scrollTo({
        top: Math.max(0, (scroll.current.lastElementChild?.offsetTop || 0) - 18),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
  }, [turns.length, active, pending])
  function fresh() {
    setActive(null)
    set('')
    input.current?.focus()
  }
  function add(answer) {
    const id = active || crypto.randomUUID()
    setRooms((old) => [{ id, turns: [...turns, answer] }, ...old.filter((r) => r.id !== id)].slice(0, 20))
    setActive(id)
    set('')
  }
  function clear() {
    setRooms((old) => old.filter((r) => r.id !== active))
    fresh()
  }
  return {
    rooms,
    setRooms,
    active,
    setActive,
    q,
    set,
    pending,
    busy,
    turns,
    add,
    input,
    scroll,
    clear,
    fresh,
  }
}
function Conversation({ c, title, ideas, send, children, side, tools, footer, policy = false }) {
  const { rooms, active, turns, pending } = c
  return (
    <div className="chatLayout">
      <aside className="history panel">
        <button className="primary" disabled={pending} onClick={c.fresh}>
          <Plus size={17} />
          New chat
        </button>
        <h4>History</h4>
        {rooms.map((r) => (
          <button
            className={'historyRow ' + (r.id === active ? 'selected' : '')}
            key={r.id}
            disabled={pending}
            onClick={() => c.setActive(r.id)}
          >
            <MessageSquare size={15} />
            <span>{r.turns[0].q}</span>
          </button>
        ))}
        {!rooms.length && <small>Your chats will appear here.</small>}
        {active && (
          <button className="subtle" disabled={pending} onClick={c.clear}>
            <Trash2 size={15} />
            Clear conversation
          </button>
        )}
        {tools}
      </aside>
      <section className="chatPanel panel">
        <div className="chatTurns" ref={c.scroll} aria-live="polite">
          {!turns.length && !pending ? (
            <div className="chatIntro">
              <span>{policy ? <BookOpen /> : <Sparkles />}</span>
              <h2>{title}</h2>
              <p>
                {policy
                  ? 'Ask about the company or its policies. Open a citation to check the exact wording.'
                  : 'Describe a product, your budget and how you plan to use it. I’ll compare available listings.'}
              </p>
              <div className="ideas">
                {ideas.slice(0, 4).map((s) => (
                  <button key={s} onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            children
          )}
          {pending && (
            <div className="row waiting">
              <LoaderCircle className="spin" size={18} />
              Checking {policy ? 'approved documents' : 'the catalog'}…
            </div>
          )}
        </div>
        <div className="chatInput">
          {footer}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              send(c.q)
            }}
          >
            <input
              value={c.q}
              onChange={(e) => c.set(e.target.value)}
              ref={c.input}
              maxLength={500}
              placeholder={policy ? 'Ask about a policy or your company…' : 'Ask for a recommendation…'}
              aria-label={policy ? 'Ask a policy question' : 'Ask about products'}
            />
            <button className="primary" disabled={pending || !c.q.trim()} aria-label="Send question">
              <Send size={18} />
            </button>
          </form>
          <div className="mobile">
            <button className="link" onClick={c.fresh} disabled={pending}>
              New chat
            </button>
            {active && (
              <button className="subtle" onClick={c.clear}>
                Clear chat
              </button>
            )}
          </div>
        </div>
      </section>
      <aside className="rightRail">
        {side}
        {!!turns.length && (
          <div className="panel">
            <h3>Suggested questions</h3>
            <div className="ideas">
              {ideas.map((s) => (
                <button key={s} disabled={pending} onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  )
}
function AutoSend({ query, send }) {
  const ran = useRef(false)
  useEffect(() => {
    if (!ran.current && query) {
      ran.current = true
      send(query)
    }
  }, [query])
  return null
}
export function Shopping() {
  const { catalog, orders, lookup, value, request, log, setCompare, showSupport, docs, note, updateFeed } =
    useShop()
  const own = docs.docs.filter((d) => !d.demo)
  const [region, setRegion] = useState(own.find((d) => d.status === 'approved')?.region || 'Global')
  const [source, setSource] = useState(null)
  const collection = docs.demo && !own.length ? 'demo' : 'own'
  const c = useChat('shop')
  const last = c.turns.at(-1),
    intent = last?.intent
  async function send(input) {
    const q = input.trim()
    if (!q || c.pending) return
    const { product, policy: mentionsPolicy } = splitRequest(q)
    if (mentionsPolicy && !product) {
      go('knowledge', q)
      return
    }
    c.busy(true)
    const detail =
      !mentionsPolicy && answerAboutItems(q, (last?.ids || []).map(lookup).filter(Boolean), orders)
    if (detail) {
      c.add({ ...last, q, detail, policy: null })
      c.busy(false)
      return
    }
    try {
      const history = c.turns
        .filter((t) => !t.detail)
        .slice(-4)
        .map((t) => t.q)
      const result = await request('ask', 'POST', { query: q, history, region, collection })
      const ids = result.choices.map((x) => x.id)
      if (ids.some((id) => !lookup(id))) await updateFeed()
      const criteria = result.intent.max != null ? 'Up to ' + money(result.intent.max) : 'No price limit'
      log('Product recommendation', ids.join(', ') || 'No match', {
        products: ids,
        criteria,
        mode: result.mode,
        retrieval: result.retrieval,
        policySources: result.policy?.sources.map((s) => s.document) || [],
      })
      c.add({ ...result, q, ids, model: result.mode === 'generated' ? result.choices : null, criteria })
    } catch (e) {
      note(e.message)
    } finally {
      c.busy(false)
    }
  }
  function compare(ids, budget) {
    setCompare(ids)
    if (budget != null) persist('budget', budget / 100)
    go('compare')
  }
  return (
    <>
      <div className="between">
        <h1>AI Shopping Assistant</h1>
        <span className="tag">
          <Sparkles size={14} />
          {docs.productModel ? 'Gemini shopping · Local policies' : 'Catalog search · Local policies'}
        </span>
      </div>
      <AutoSend query={value} send={send} />
      <Conversation
        c={c}
        title="What are you looking for?"
        ideas={shopPrompts}
        footer={
          <div className="sourcePick">
            <small>{collection === 'demo' ? 'Sample policies' : 'My documents'}</small>
            <select
              aria-label="Region for policy answers"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
            >
              {[...new Set(['Global', ...own.map((d) => d.region)])].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
        }
        send={send}
        side={
          <div className="panel requirements">
            <h3>Extracted requirements</h3>
            {intent ? (
              Object.entries({
                Product: intent.type || intent.cat || 'Any category',
                Budget: last.criteria,
                Brand: intent.brand || 'Any brand',
                Use: intent.use || 'Not specified',
                Memory: intent.memory ? intent.memory + 'GB or more' : 'Not specified',
                Availability: 'In stock',
                Retrieval: last.retrieval === 'hybrid' ? 'Keywords + vectors' : 'Catalog text',
                Answer: last.model ? 'Gemini' : 'Catalog facts',
              }).map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <strong>{v}</strong>
                </div>
              ))
            ) : (
              <p>Budget, brand, specifications and availability will appear here.</p>
            )}
          </div>
        }
      >
        {c.turns.map(
          (
            {
              q,
              ids,
              intent: i,
              model,
              criteria,
              detail,
              policy,
              policyQuestion,
              policyCollection,
              sources,
              choices,
            },
            index,
          ) => (
            <article className="turn" key={index}>
              <div className="question">{q}</div>
              <h3>
                <Sparkles size={17} />
                Shopping assistant
              </h3>
              {policy && (
                <div className="policyEvidence">
                  <h3>
                    <BookOpen size={16} />
                    {policyCollection}
                  </h3>
                  <p>{policyQuestion}</p>
                  <PolicyAnswer
                    answer={policy}
                    read={(row, index) => setSource({ row, index })}
                    log={log}
                    showSupport={showSupport}
                    rephrase={() => go('knowledge', policyQuestion)}
                  />
                </div>
              )}
              {detail ? (
                <>
                  <h4>{detail.key}</h4>
                  {detail.rows.map((r) => (
                    <a className="lineLink" key={r.id} href={path('product', r.id)}>
                      <span>
                        <b>{lookup(r.id)?.title || r.id}</b>
                        <p>{r.value}</p>
                      </span>
                    </a>
                  ))}
                  <small>Based on the previous recommendations.</small>
                </>
              ) : /₹|\b(inr|rupees?)\b/i.test(q) ? (
                <p>This catalog uses US dollars. Enter a budget in USD to compare prices.</p>
              ) : !ids.length ? (
                <>
                  <p>
                    I couldn’t verify an available match for that request. Try another product, a different
                    brand or a higher budget.
                  </p>
                  <a className="link" href="#/shop">
                    Browse the catalog
                  </a>
                </>
              ) : (
                <>
                  <p>
                    {ids.length === 1 ? 'Here’s one match' : 'Here are ' + ids.length + ' matches'}
                    {i.max != null ? ' up to ' + money(i.max) : ''}
                    {i.use ? ' for ' + i.use.toLowerCase() : ''}.{' '}
                    {i.memory && !/\d+\s*gb/i.test(q) ? 'I used 16GB RAM as a suggested minimum.' : ''}
                  </p>
                  {ids.map((id) => {
                    const p = lookup(id)
                    const citation = sources.find((s) => s.id === id)
                    if (!p)
                      return (
                        <p key={id}>
                          {citation?.title || 'This product'} is no longer in the current catalog.
                        </p>
                      )
                    return (
                      <div className="recommendation" key={id}>
                        <a href={path('product', id)}>
                          <Photo p={p} alt={p.title} />
                        </a>
                        <div>
                          <div className="between">
                            <a href={path('product', id)} className="title">
                              {p.title}
                            </a>
                            <strong>{money(p.price)}</strong>
                          </div>
                          <p>{choices?.find((r) => r.id === id)?.reason || explain(p, i)}</p>
                          {citation && (
                            <details className="listingCopy">
                              <summary>Source · {citation.merchant}</summary>
                              <p>{citation.excerpt}</p>
                              <small>
                                Checked {new Date(citation.checkedAt).toLocaleString()} ·{' '}
                                {money(citation.price)}
                              </small>
                              <a className="link" href={citation.url} target="_blank" rel="noreferrer">
                                Open retailer listing ↗
                              </a>
                            </details>
                          )}
                          <div className="row">
                            <Stock p={p} />
                            <Rating p={p} />
                          </div>
                          <div className="row">
                            <Add p={p} />
                            <Save p={p} />
                            <Compare p={p} />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  <div className="why">
                    <b>Why these results</b>
                    <p>
                      {criteria} · In stock{i.memory ? ' · At least ' + i.memory + 'GB listed RAM' : ''}.{' '}
                      {model
                        ? 'Gemini ranked the matching retailer listings.'
                        : 'Matched against product names, features, price and available ratings.'}
                    </p>
                  </div>
                  <div className="chips">
                    {ids.length > 1 && (
                      <button className="chip" onClick={() => compare(ids, i.max)}>
                        Compare {ids.length} products
                      </button>
                    )}
                    <button
                      className="chip"
                      onClick={() =>
                        send(
                          'Cheaper alternatives under $' +
                            Math.max(1, Math.floor((i.max || lookup(ids[0])?.price || 0) * 0.008)),
                        )
                      }
                    >
                      Show lower prices
                    </button>
                  </div>
                  {i.use === 'Development' && !/cloud is fine/i.test(q) && (
                    <div className="notice">
                      A dedicated GPU is not confirmed. Do you need one for local training?
                      <div className="chips">
                        <button className="chip" onClick={() => send('Local GPU needed')}>
                          Local GPU needed
                        </button>
                        <button className="chip" onClick={() => send('Cloud is fine')}>
                          Cloud is fine
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </article>
          ),
        )}
      </Conversation>
      {source && (
        <Reader
          {...source}
          onClose={() => setSource(null)}
          onAsk={() => go('knowledge')}
          current={false}
          admin={false}
        />
      )}
    </>
  )
}
function PolicyAnswer({ answer: a, read, rephrase, showSupport, log }) {
  const [vote, setVote] = useState('')
  return (
    <>
      <div className="row">
        <span className={'tag ' + (a.followUpRequired ? 'warm' : 'good')}>
          {a.followUpRequired ? 'Follow-up required' : 'Source matched'}
        </span>
        <small>
          {a.confidence.toLowerCase()} confidence ·{' '}
          {a.mode === 'catalog' ? 'Library' : 'Local document search'}
        </small>
      </div>
      <p className="answerText">{a.answer}</p>
      {a.sources.map((s) => (
        <button key={s.id + s.index} className="source" onClick={() => read(s, s.index)}>
          <FileText size={20} />
          <span>
            <strong>{s.document}</strong>
            <small>
              {s.section} · v{s.version} · {s.effective} · {s.region}
            </small>
          </span>
          <BookOpen size={16} />
        </button>
      ))}
      {a.followUpRequired ? (
        <div className="row">
          <button className="link" onClick={rephrase}>
            Rephrase question
          </button>
          <button className="plain" onClick={showSupport}>
            Contact support
          </button>
        </div>
      ) : (
        <div className="row feedback">
          {vote ? 'Feedback saved' : 'Was this helpful?'}
          {!vote &&
            ['Yes', 'No'].map((t) => (
              <button
                className="link"
                onClick={() => {
                  setVote(t)
                  log('Policy feedback', a.sources[0]?.document, { helpful: t })
                }}
                key={t}
              >
                {t === 'Yes' ? <ThumbsUp size={14} /> : <ThumbsDown size={14} />}
                {t}
              </button>
            ))}
        </div>
      )}
    </>
  )
}
let requestedDocument
export function Knowledge({ asLibrary = false }) {
  const { docs: data, admin, page, value, refresh, showSupport, note, log } = useShop()
  const c = useChat('knowledge')
  const own = data.docs.filter((d) => !d.demo)
  const [target] = useState(() => (page === 'knowledge' ? requestedDocument : null))
  useEffect(() => {
    requestedDocument = null
  }, [])
  const [demo, sample] = useState(target?.demo ?? (data.demo && !own.length))
  const [region, scope] = useState(
    () => target?.region || own.find((d) => d.status === 'approved')?.region || 'Global',
  )
  const [id, select] = useState(target?.id || ''),
    [modal, open] = useState(null)
  const library = asLibrary || page === 'library',
    docs = data.docs.filter((d) => !!d.demo === demo)
  const active = currentDocuments(docs, region),
    regions = [...new Set(['Global', ...docs.map((d) => d.region)])]
  const choices = demo
    ? sampleQueries
    : [
        'What does the company do?',
        'What policies are available?',
        ...active.slice(0, 4).map((d) => 'What is the ' + d.title + ' policy?'),
      ]
  const read = (row, index) => open({ type: 'read', row, index })
  const close = () => open(null),
    add = () => open({ type: 'upload' })
  function reset() {
    c.fresh()
    select('')
    c.setRooms([])
  }
  async function send(input) {
    const q = input.trim()
    if (!q || c.pending) return
    c.busy(true)
    try {
      const answer = await api('/ask', 'POST', {
        question: q,
        region,
        collection: demo ? 'demo' : 'own',
        docId: id,
      })
      c.add({ q, answer })
      log('Knowledge retrieval', answer.sources[0]?.document || 'No matching source', {
        region,
        confidence: answer.confidence,
        section: answer.sources[0]?.section || 'None',
        version: answer.sources[0]?.version || 'None',
        followUp: answer.followUpRequired,
        collection: demo ? 'Samples' : 'Uploaded documents',
      })
    } catch (e) {
      note(e.message)
    } finally {
      c.busy(false)
    }
  }
  async function added(row) {
    await refresh()
    reset()
    sample(false)
    scope(row.region)
    read(row)
    log('Document ingestion', row.title, { version: row.version, passages: row.count }, 'Pending approval')
  }
  async function changed(row) {
    const fresh = await refresh()
    reset()
    close()
    sample(false)
    scope(row.region)
    const ready = currentDocuments(
      fresh.docs.filter((d) => !d.demo),
      row.region,
    ).some((d) => d.id === row.id)
    log('Document ' + row.status, row.title, { version: row.version, ready })
    if (ready) {
      if (library) {
        requestedDocument = { id: row.id, demo: false, region: row.region }
        go('knowledge')
      } else note('Approved. Ask a question about your document.')
    } else
      note(
        row.status === 'archived' ? 'Document archived.' : 'Approved. Check the effective date and region.',
      )
  }
  return (
    <>
      <div className="between">
        {!library && (
          <div>
            <h1>Knowledge Assistant</h1>
            {!demo && <small>{data.name} · Approved documents only</small>}
          </div>
        )}
        <div className="row policyControls">
          {data.demo && (
            <select
              aria-label="Policy collection"
              onChange={(e) => {
                sample(e.target.value === 'sample')
                scope('Global')
                reset()
              }}
              value={demo ? 'sample' : 'own'}
            >
              <option value="sample">Sample policies</option>
              <option value="own">My documents</option>
            </select>
          )}
          <select
            aria-label="Region"
            value={region}
            onChange={(e) => {
              scope(e.target.value)
              reset()
            }}
          >
            {regions.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          {admin && !library && (
            <button className="primary" onClick={add}>
              <FilePlus2 size={16} />
              Add document
            </button>
          )}
          {library && (
            <a className="link" href="#/knowledge">
              Ask a question
            </a>
          )}
        </div>
      </div>
      {library ? (
        <>
          <Library {...{ docs, active, admin, open: read, add, demo, region }} />
          {asLibrary && (
            <div className="panel">
              <h3>Processing lifecycle</h3>
              <p>Upload · Validate · Extract · Split into passages · Review · Index · Ready</p>
              <p>
                Policy text is searched locally. Only approved, effective versions can answer questions.
                Failed uploads can be retried from the import form.
              </p>
            </div>
          )}
        </>
      ) : (
        <>
          <AutoSend query={value} send={send} />
          <Conversation
            c={c}
            policy
            title="Ask about your company"
            ideas={choices}
            send={send}
            tools={
              <a href="#/library" className="link">
                <BookOpen size={16} />
                Policy library
              </a>
            }
            footer={
              <div className="sourcePick">
                <select value={id} onChange={(e) => select(e.target.value)} aria-label="Search a document">
                  <option value="">All active documents ({active.length})</option>
                  {active.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
                <button aria-label="How policy search works" onClick={() => open({ type: 'help' })}>
                  <CircleHelp size={17} />
                </button>
              </div>
            }
            side={
              <div className="panel">
                <h3>
                  <ShieldCheck size={17} />
                  Approved sources
                </h3>
                <p>
                  {demo
                    ? 'Sample policies illustrate the hackathon scenario. Add your company documents to switch collections.'
                    : active.length
                      ? 'Answers use only effective, approved uploads. Check the cited passage for details.'
                      : 'No active upload. Add and approve a document to begin.'}
                </p>
                {active.slice(0, 3).map((d) => (
                  <button className="lineLink" key={d.id} onClick={() => read(d)}>
                    <FileText size={16} />
                    {d.title}
                  </button>
                ))}
                <a href="#/library" className="link">
                  View library
                </a>
              </div>
            }
          >
            {c.turns.map(({ q, answer }, i) => (
              <article key={i + q} className="turn">
                <div className="question">{q}</div>
                <h3>
                  <BookOpen size={17} />
                  Knowledge Assistant
                </h3>
                <PolicyAnswer
                  {...{
                    answer,
                    read,
                    log,
                    showSupport,
                    rephrase: () => {
                      c.set(q)
                      c.input.current?.focus()
                    },
                  }}
                />
              </article>
            ))}
          </Conversation>
        </>
      )}
      {modal?.type === 'upload' && <Upload onClose={close} onAdded={added} temporary={data.demo} />}
      {modal?.type === 'help' && <Help close={close} temporary={data.demo} />}
      {modal?.type === 'read' && (
        <Reader
          {...modal}
          onClose={close}
          onChange={changed}
          onAsk={(docId) => {
            close()
            c.fresh()
            if (library) {
              requestedDocument = { id: docId, demo, region }
              go('knowledge')
            } else select(docId)
          }}
          current={active.some((d) => d.id === modal.row.id)}
          admin={admin}
        />
      )}
    </>
  )
}
