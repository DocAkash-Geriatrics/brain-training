/* Local CANTAB PDF reading (spec §9). The file is read in this browser with the vendored pdf.js; it is never uploaded,
   never sent to any AI or third-party service and never stored. Only the extracted five measures and the assessment
   date are returned. */
import { extractFromText } from './cantab.js';
let lib = null;
async function loadPdfJs() {
  if (lib) return lib;
  if (!window.pdfjsLib) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL('../vendor/pdfjs/pdf.min.js', import.meta.url).href; s.onload = res; s.onerror = () => rej(new Error('PDF reader could not be loaded')); document.head.appendChild(s); });
  lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.js', import.meta.url).href;
  return lib;
}
/* group pdf.js text items into lines (top to bottom, left to right) */
function itemsToText(pages) {
  return pages.map(items => {
    const its = items.filter(i => i.str && i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x), lines = []; let cur = null;
    its.forEach(i => { if (cur && Math.abs(cur.y - i.y) <= 6) cur.items.push(i); else { cur = { y: i.y, items: [i] }; lines.push(cur); } });
    return lines.map(l => l.items.sort((a, b) => a.x - b.x).map(i => i.str.trim()).join('   ')).join('\n');
  }).join('\n');
}
export async function readCantabPdf(file) {
  if (!file || !/pdf$/i.test(file.type || file.name)) return { ok: false, error: 'Please choose a PDF file' };
  try {
    const pdfjs = await loadPdfJs();
    const buf = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: buf, isEvalSupported: false }).promise;
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 10); i++) { const pg = await doc.getPage(i); const tc = await pg.getTextContent(); pages.push(tc.items.map(it => ({ str: it.str, x: it.transform[4], y: it.transform[5] }))); }
    await doc.destroy();
    const text = itemsToText(pages);
    const x = extractFromText(text);
    // a fingerprint of the report text lets the form refuse to mix values from two different reports; the text itself is discarded
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    x.reportFingerprint = [...new Uint8Array(digest)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
    return { ok: true, result: x };
  } catch (e) { return { ok: false, error: 'The report could not be read automatically (' + (e.message || e) + '). Please enter the values manually.' }; }
}
