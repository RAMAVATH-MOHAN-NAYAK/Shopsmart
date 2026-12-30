import React, { useRef, useEffect, useState } from 'react'
import {
  X,
  UploadCloud,
  FileText,
  ChevronDown,
  Check,
  BookOpen,
  Globe2,
  Calendar,
  Layers,
  ShieldCheck,
  Archive,
  LoaderCircle,
  FileCheck2,
  Search,
  FilePlus2,
  LockKeyhole,
} from 'lucide-react'
import { today, maxBytes } from '../shared/documents.js'
import { api } from './api.js'

export function Select({ children, value, onChange, label, icon: Icon, caption, className = '' }) {
  return (
    <label className={'select ' + className}>
      {Icon && <Icon size={16} />}
      <span>{caption || value}</span>
      <ChevronDown size={14} />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  )
}
export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef()
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      className={wide ? 'wide' : ''}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div>
        <div className="modalHeader">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Signin({ onSubmit, error, busy }) {
  const [value, setValue] = useState('')
  return (
    <main className="login">
      <form
        className="signin"
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit(value)
        }}
      >
        <img src="/mark.svg" width="42" alt="" />
        <h1>ShopSmart AI</h1>
        <p>Enter your reader or administrator token to open the company workspace.</p>
        <label>
          Workspace token
          <input
            autoComplete="current-password"
            type="password"
            value={value}
            required
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          <LockKeyhole size={17} />
          Sign in
        </button>
      </form>
    </main>
  )
}
export function Upload({ onClose, onAdded, temporary }) {
  const [file, setFile] = useState(null),
    [title, setTitle] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const input = useRef()
  const [paste, setPaste] = useState(false),
    [content, setContent] = useState('')
  function pick(f) {
    if (!f) return
    setError('')
    if (!/\.(pdf|md|markdown|txt|json)$/i.test(f.name) || f.size > maxBytes || !f.size) {
      setFile(null)
      setError('Select a supported file between 1 byte and 5 MB.')
      return
    }
    setFile(f)
    setTitle(
      f.name
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .slice(0, 120),
    )
  }
  async function submit(e) {
    e.preventDefault()
    if (!paste && !file) return setError('Choose a document first.')
    if (paste && !content.trim()) return setError('Paste the approved text first.')
    setBusy(true)
    setError('')
    const form = new FormData(e.currentTarget)
    form.set('file', paste ? new File([content], 'pasted-document.md', { type: 'text/markdown' }) : file)
    try {
      const row = await api('/documents', 'POST', form)
      await onAdded(row)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="Add a document" onClose={() => !busy && onClose()}>
      <form className="form" onSubmit={submit}>
        <p className="hint">
          {temporary ? 'Documents stay in memory until the server restarts. ' : ''}
          Only approved documents are used for answers. Policy text stays in this workspace and is never sent
          to Gemini.
        </p>
        <div className="tabs">
          <button
            type="button"
            aria-pressed={!paste}
            onClick={() => {
              setPaste(false)
              setError('')
            }}
          >
            Upload file
          </button>
          <button
            type="button"
            aria-pressed={paste}
            onClick={() => {
              setPaste(true)
              setError('')
            }}
          >
            Paste text
          </button>
        </div>
        {paste ? (
          <label>
            Document text
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={120000}
              placeholder="Paste text from an approved source…"
              required
            />
          </label>
        ) : (
          <>
            <input
              hidden
              ref={input}
              type="file"
              accept=".pdf,.md,.markdown,.txt,.json"
              onChange={(e) => pick(e.target.files[0])}
            />
            <button
              type="button"
              className="drop"
              onClick={() => input.current.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                pick(e.dataTransfer.files[0])
              }}
            >
              {file ? <FileCheck2 size={25} /> : <UploadCloud size={25} />}
              <strong>{file?.name || 'Choose a file or drop it here'}</strong>
              <small>{file ? 'Select to replace' : 'Text PDF, Markdown, JSON or TXT · Up to 5 MB'}</small>
            </button>
          </>
        )}
        <label>
          Document title
          <input
            name="title"
            required
            maxLength="120"
            placeholder="Employee handbook"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="pairs">
          <label>
            Category
            <input name="category" required maxLength="50" defaultValue="Company" />
          </label>
          <label>
            Version
            <input name="version" required maxLength="36" defaultValue="1.0" />
          </label>
          <label>
            Effective date
            <input name="effective" type="date" required defaultValue={today()} />
          </label>
          <label>
            Region
            <input name="region" required maxLength="40" defaultValue="Global" />
          </label>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="buttons">
          <button type="button" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button disabled={busy} className="primary">
            {busy ? <LoaderCircle className="spin" /> : <FilePlus2 size={17} />}Review document
          </button>
        </div>
      </form>
    </Modal>
  )
}
export function Reader({ row, index, onClose, onChange, onAsk, current, admin }) {
  const [doc, setDoc] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false)
  const target = useRef(null)
  useEffect(() => {
    let alive = true
    api('/documents/' + row.id)
      .then((d) => {
        if (alive) setDoc(d)
      })
      .catch((e) => setError(e.message))
    return () => {
      alive = false
    }
  }, [row.id])
  useEffect(() => {
    if (doc) target.current?.scrollIntoView({ block: 'nearest' })
  }, [doc])
  async function setStatus(status) {
    setError('')
    setBusy(true)
    try {
      const updated = await api('/documents/' + row.id, 'PATCH', { status })
      await onChange(updated)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={row.title || row.document} wide onClose={() => !busy && onClose()}>
      <div className="reader">
        <div className="meta">
          <span>
            <Layers />v{row.version}
          </span>
          <span>
            <Calendar />
            {row.effective}
          </span>
          <span>
            <Globe2 />
            {row.region}
          </span>
        </div>
        {doc?.origin && <p className="notice">{doc.origin}</p>}
        {doc?.status === 'pending' && (
          <p className="notice">
            Check this text before approval. This document is currently excluded from answers.
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!doc && !error && <p>Reading document…</p>}
        {doc?.chunks.map((c) => (
          <section
            key={c.index}
            ref={index === c.index ? target : null}
            className={index === c.index ? 'evidence' : ''}
          >
            <h3>{c.section}</h3>
            <p>{c.text}</p>
          </section>
        ))}
      </div>
      <div className="buttons readerFoot">
        {confirm ? (
          <>
            <span>Archive this version?</span>
            <button disabled={busy} onClick={() => setConfirm(false)}>
              Keep
            </button>
            <button disabled={busy} className="danger" onClick={() => setStatus('archived')}>
              Archive
            </button>
          </>
        ) : (
          <>
            {admin && doc && !doc.demo && doc.status !== 'archived' && (
              <button disabled={busy} onClick={() => setConfirm(true)}>
                <Archive size={16} />
                Archive
              </button>
            )}
            {admin && doc?.status === 'pending' ? (
              <button className="primary" disabled={busy} onClick={() => setStatus('approved')}>
                {busy ? <LoaderCircle className="spin" /> : <Check size={18} />}Approve document
              </button>
            ) : doc && current ? (
              <button className="primary" onClick={() => onAsk(row.id)}>
                <BookOpen size={17} />
                Ask about this
              </button>
            ) : (
              <button onClick={onClose} disabled={busy}>
                Close
              </button>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
export function Library({ docs, active, admin, open, add, demo, region }) {
  const [search, setSearch] = useState(''),
    [filter, setFilter] = useState('All')
  const status = (d) =>
    d.status === 'pending'
      ? 'Pending'
      : d.status === 'archived'
        ? 'Archived'
        : d.effective > today()
          ? 'Scheduled'
          : active.some((a) => a.id === d.id)
            ? 'Active'
            : d.region !== region && d.region !== 'Global'
              ? 'Other region'
              : 'Superseded'
  const results = docs.filter(
    (d) =>
      (filter === 'All' || status(d) === filter) &&
      [d.title, d.category, d.region, d.version]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  return (
    <div className="library">
      <div className="split">
        <h1>Policy library</h1>
        {admin && (
          <button className="primary" onClick={add}>
            <FilePlus2 size={17} />
            Add document
          </button>
        )}
      </div>
      <p>
        {demo
          ? 'These examples illustrate the ShopSmart scenario. Your documents are kept in a separate collection.'
          : 'Only approved documents in effect for your selected region can appear in answers.'}
      </p>
      <div className="searchBar">
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search documents"
            aria-label="Search documents"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <Select
          label="Filter status"
          value={filter}
          onChange={setFilter}
          caption={filter === 'All' ? 'All statuses' : filter}
        >
          {['All', 'Active', 'Pending', 'Scheduled', 'Other region', 'Superseded', 'Archived'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </div>
      {results.map((d) => (
        <button key={d.id} className="docRow" onClick={() => open(d)}>
          <span className="fileIcon">
            <FileText size={21} />
          </span>
          <span className="docText">
            <strong>{d.title}</strong>
            <small>
              {d.category} · v{d.version} · {d.region} · {d.effective}
            </small>
          </span>
          <span className={'tag ' + status(d)}>{status(d)}</span>
        </button>
      ))}
      {!results.length && (
        <div className="empty">
          <BookOpen size={35} />
          <h3>{docs.length ? 'No matching documents' : 'Your library is empty'}</h3>
          <p>
            {docs.length
              ? 'Try another title or status.'
              : admin
                ? 'Add a document and approve it to start asking questions.'
                : 'Ask your administrator to upload a policy.'}
          </p>
        </div>
      )}
    </div>
  )
}
export function Help({ close, temporary }) {
  return (
    <Modal title="How it works" onClose={close}>
      <div className="reader help">
        <h3>
          <BookOpen /> Choose your documents
        </h3>
        <p>
          {temporary
            ? 'ShopSmart contains sample policies. Switch to My documents to use your own sources. ' +
              'Uploads disappear when the server restarts.'
            : 'This workspace contains documents approved by your company.'}
        </p>
        <h3>
          <FileText /> Review and approve
        </h3>
        <p>
          Administrators can paste text or add a text PDF, Markdown, JSON or TXT file. Check the extracted
          text before approval. Only the latest effective version per title is used. Regional versions take
          priority over global ones.
        </p>
        <h3>
          <ShieldCheck /> Check an answer
        </h3>
        <p>
          Your server searches approved documents and quotes a relevant passage. Policy questions, uploaded
          documents and answers stay out of the Gemini request. Each question is independent. Click a source
          to see its exact wording. Match labels describe retrieval strength, not a guarantee of accuracy.
        </p>
      </div>
    </Modal>
  )
}
