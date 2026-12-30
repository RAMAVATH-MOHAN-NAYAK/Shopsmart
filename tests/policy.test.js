import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { answerQuestion } from '../shared/search.js'
import { currentDocuments, ingest, metadata } from '../shared/documents.js'
import { samples } from '../shared/examples.js'
import { readPDF } from '../server/pdf.js'

for (const [question, section] of [
  ['Can I return an opened laptop?', 'Opened products'],
  ['What is the refund timeline?', 'Refund timeline'],
  ['How long does a refund take?', 'Refund timeline'],
  ['Does Prime membership include free delivery?', 'Prime delivery'],
  ['Can I cancel my order after shipment?', 'After shipment'],
  ['Can I cancel an order before shipping?', 'Before shipment'],
  ['What is the warranty period of this smartphone?', 'Warranty period'],
  ['What does ShopSmart do?', 'About ShopSmart'],
  ['What does ShopSmart sell?', 'About ShopSmart'],
  ['How can I track my order?', 'Tracking an order'],
  ['How long does shipping take?', 'Standard delivery'],
  ['What must sellers include in a listing?', 'Product listings'],
])
  test(question, async () => {
    const result = await answerQuestion({ question }, samples)
    assert.equal(result.followUpRequired, false)
    assert.equal(result.sources[0].section, section)
    assert.equal(result.sources[0].excerpt, result.answer)
    assert.equal(result.sources[0].version, '2026.1')
  })
test('Unknown facts and wrong document scope are not answered', async () => {
  for (const question of [
    'Who founded ShopSmart?',
    'Can I return a TV?',
    'What is the CEO salary?',
    'Can I return a smartphone?',
    'Does ShopSmart sell pets?',
  ]) {
    assert.equal((await answerQuestion({ question }, samples)).followUpRequired, true, question)
  }
  assert.equal(
    (await answerQuestion({ question: 'What is the refund timeline?', docId: 'demo-1' }, samples)).sources
      .length,
    0,
  )
})
test('Policy inventory lists the selected sources', async () => {
  const result = await answerQuestion({ question: 'How do I access the company policy?' }, samples)
  assert.equal(result.mode, 'catalog')
  assert.equal(result.sources.length, 8)
})
test('Only approved and currently effective versions are searched. Local versions override global ones.', () => {
  const docs = ['2025-01-01', '2026-01-01', '2031-01-01'].map((effective) => ({
    ...samples[0],
    effective,
  }))
  docs.push(
    { ...docs[1], region: 'India', effective: '2025-03-01' },
    { ...docs[1], status: 'pending', effective: '2026-06-01' },
    { ...docs[1], status: 'archived', effective: '2026-05-01' },
  )
  for (const region of ['Global', 'Japan', 'India']) {
    const result = currentDocuments(docs, region, '2026-09-01')
    assert.equal(result.length, 1)
    assert.equal(result[0].effective, region === 'India' ? '2025-03-01' : '2026-01-01')
  }
})
test('Markdown, plain text and JSON ingest correctly', async () => {
  for (const [file, count] of [
    ['company-guide.md', 3],
    ['expense-policy.json', 2],
  ]) {
    const chunks = await ingest(file, await readFile('samples/' + file))
    assert.equal(chunks.length, count)
  }
  const chunks = await ingest('doc.txt', Buffer.from('Sentence. '.repeat(250)))
  assert.ok(chunks.length > 1 && chunks.every((c) => c.text.length <= 1050))
})
test('Malformed uploads and impossible dates are rejected', async () => {
  for (const [name, text] of [
    ['bad.json', '{'],
    ['test.html', 'test'],
    ['blank.txt', '   '],
    ['scan.pdf', 'bad'],
  ]) {
    await assert.rejects(ingest(name, Buffer.from(text), async () => []))
  }
  assert.throws(() => metadata({ ...samples[0], effective: '2026-02-30' }))
})
test('Page citations survive text PDF extraction', async () => {
  const stream = 'BT /F1 12 Tf 30 700 Td (Each member has a library card.) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ]
  let pdf = '%PDF-1.4\n',
    table = 'xref\n0 6\n0000000000 65535 f \n'
  objects.forEach((obj, i) => {
    table += String(pdf.length).padStart(10, '0') + ' 00000 n \n'
    pdf += i + 1 + ' 0 obj\n' + obj + '\nendobj\n'
  })
  pdf += table + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF'
  const chunks = await ingest('test.pdf', Buffer.from(pdf), readPDF)
  assert.equal(chunks[0].section, 'Page 1')
  assert.match(chunks[0].text, /library card/)
})
test('Policy search has no generation path and ignores legacy vectors', async () => {
  const record = {
    ...samples[1],
    embeddingModel: 'legacy',
    chunks: samples[1].chunks.map((c) => ({ ...c, embedding: [0, 1] })),
  }
  const r = await answerQuestion({ question: 'Can I return an opened laptop?' }, [record])
  assert.equal(r.mode, 'excerpt')
  assert.match(r.answer, /7 days/)
  assert.equal(r.sources[0].document, record.title)
})
