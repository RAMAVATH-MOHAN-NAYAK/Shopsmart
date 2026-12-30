import { pdfSections } from '../shared/documents.js'
export async function readPDF(bytes) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  return pdfSections(pdfjs, bytes)
}
