export const today = () => new Date().toISOString().slice(0, 10)
export class InputError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
export function field(raw, label, max = 120) {
  if (typeof raw !== 'string' || !raw.trim() || raw.trim().length > max || /[\u0000-\u001f]/.test(raw.trim()))
    throw new InputError('Enter a valid ' + label + ' (up to ' + max + ' characters).')
  return raw.trim()
}
export function metadata(raw) {
  const title = field(raw.title, 'title'),
    category = field(raw.category, 'category', 50)
  const version = field(raw.version, 'version', 36),
    effective = field(raw.effective, 'effective date', 10)
  let region = field(raw.region, 'region', 40)
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(effective) ||
    !Number.isFinite(Date.parse(effective)) ||
    new Date(effective).toISOString().slice(0, 10) !== effective
  )
    throw new InputError('Choose a valid effective date.')
  if (region.toLowerCase() === 'global') region = 'Global'
  const key = title.toLowerCase().replace(/\s+/g, ' ')
  return { title, category, version, effective, region, key, scope: region.toLowerCase() }
}
export function checkDuplicate(doc, docs) {
  if (
    docs.some(
      (d) =>
        d.key === doc.key &&
        d.scope === doc.scope &&
        (d.version === doc.version || d.effective === doc.effective),
    )
  )
    throw new InputError(
      'This title and region already have that version or start date. Choose a new version and date.',
      409,
    )
}
// A region-specific version takes precedence over the global version of the same title.
export function currentDocuments(docs, region = 'Global', date = today()) {
  const best = new Map(),
    scope = region.toLowerCase()
  for (const d of docs) {
    if (d.status !== 'approved' || d.effective > date) continue
    const loc = d.region.toLowerCase(),
      key = d.title.toLowerCase().replace(/\s+/g, ' ')
    if (loc !== 'global' && loc !== scope) continue
    const old = best.get(key)
    if (
      !old ||
      (loc === scope && old.region.toLowerCase() !== scope) ||
      (loc === old.region.toLowerCase() && d.effective > old.effective)
    )
      best.set(key, d)
  }
  return [...best.values()]
}
export function summary({ chunks, _id, ...doc }) {
  return { ...doc, count: chunks?.length ?? doc.count }
}
export const publicDoc = (d) => ({
  ...summary(d),
  chunks: d.chunks.map(({ text, section, index }) => ({ text, section, index })),
})
export function parseText(filename, raw) {
  if (raw.includes('\0')) throw new InputError('Choose a text-based document.')
  if (/\.json$/i.test(filename)) {
    let obj
    try {
      obj = JSON.parse(raw)
    } catch {
      throw new InputError('Invalid JSON. Check the file syntax.')
    }
    const items = Array.isArray(obj) ? obj : obj?.sections
    if (Array.isArray(items))
      return items.map((x) => ({
        section: field(x?.section || x?.title, 'section', 180),
        text: fieldBody(x?.text || x?.content),
      }))
    if (obj && typeof obj === 'object' && Object.values(obj).every((x) => typeof x === 'string'))
      return Object.entries(obj).map(([section, text]) => ({
        section: field(section, 'section', 180),
        text: fieldBody(text),
      }))
    throw new InputError('Use a JSON array of objects with section and text fields.')
  }
  const result = []
  let section = 'Overview',
    lines = []
  function flush() {
    if (lines.join('').trim()) result.push({ section, text: lines.join('\n') })
    lines = []
  }
  for (const line of raw.replace(/\r/g, '').split('\n')) {
    const h = line.match(/^#{1,6}\s+(.+)/)
    if (h) {
      flush()
      section = h[1].trim().slice(0, 180)
    } else lines.push(line.replace(/\*\*/g, ''))
  }
  flush()
  return result
}
function fieldBody(t) {
  if (typeof t !== 'string' || !t.trim()) throw new InputError('Each section needs a non-empty text field.')
  return t
}
export function splitSections(sections) {
  const chunks = []
  for (const s of sections) {
    let rest = s.text.trim().replace(/\s+/g, ' ')
    while (rest) {
      let end = rest.length
      if (end > 1050) {
        end = rest.lastIndexOf('. ', 1049) + 1
        if (end < 580) end = rest.lastIndexOf(' ', 1050)
        if (end < 350) end = 1050
      }
      chunks.push({ index: chunks.length, section: s.section, text: rest.slice(0, end).trim() })
      if (chunks.length > 240)
        throw new InputError('Too much text. Split the document into smaller files (240 passages maximum).')
      rest = rest.slice(end).trim()
    }
  }
  if (!chunks.length)
    throw new InputError('No readable text. Use a text PDF or run OCR on scanned pages first.')
  return chunks
}
export const maxBytes = 5 * 1024 * 1024
export async function ingest(name, bytes, readPDF) {
  if (!bytes.length || bytes.length > maxBytes) throw new InputError('Choose a non-empty file up to 5 MB.')
  if (!/\.(pdf|md|markdown|txt|json)$/i.test(name)) throw new InputError('Choose PDF, Markdown, TXT or JSON.')
  if (/\.pdf$/i.test(name)) {
    try {
      return splitSections(await readPDF(bytes))
    } catch (e) {
      if (e instanceof InputError) throw e
      throw new InputError('PDF could not be read. Choose an unencrypted text PDF.')
    }
  }
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new InputError('Use a UTF-8 text file.')
  }
  return splitSections(parseText(name, text))
}
export async function pdfSections(pdfjs, bytes) {
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useSystemFonts: true,
    stopAtErrors: true,
  })
  try {
    const pdf = await task.promise
    if (pdf.numPages > 100) throw new InputError('Please split PDFs longer than 100 pages.')
    const sections = []
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i),
        content = await page.getTextContent()
      sections.push({ section: 'Page ' + i, text: content.items.map((x) => x.str || '').join(' ') })
      page.cleanup()
    }
    return sections
  } finally {
    await task.destroy()
  }
}
