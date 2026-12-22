// Reopens every quoted source and checks that the quote is still there. No AI. Keeps the last known result when a site does not answer.
import fs from 'node:fs'; import https from 'node:https'; import path from 'node:path';
const root = path.join(import.meta.dirname, '..'), OUT = path.join(root, 'data/quotes.json'), old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const dir = path.join(root, 'data/records'), recs = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const ENT = { amp: '&', nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', mdash: '-', ndash: '-' };
export const norm = (s) => s.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&(\w+);/g, (m, e) => ENT[e] ?? m).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const text = (h) => [h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' '), h].map(norm); // visible text, then raw (pages that ship their text as data)
export const found = (q, pages) => { const parts = q.split(/\s*(?:\.\.\.|…|\[[^\]]*\])\s*|["“”]\s*[;,/]\s*["“”]/).map(norm).filter((x) => x.length > 11); return parts.length ? parts.every((p) => pages.some((t) => t.includes(p))) : null; };
// Some sites send more response headers than fetch accepts (16 KB); those pages are read again with a higher limit.
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; private-llm-finder/0.1)' };
const big = (u) => new Promise((ok) => https.get(u, { headers: UA, maxHeaderSize: 65536, signal: AbortSignal.timeout(30000) }, (r) => { if (r.statusCode !== 200) { r.resume(); return ok(null); } let s = ''; r.setEncoding('utf8').on('data', (c) => (s += c)).on('end', () => ok(s)).on('error', () => ok(null)); }).on('error', () => ok(null)));
const read = (u) => fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }).then(async (r) => (r.ok ? r.text() : null)).catch((e) => (e.cause?.code === 'UND_ERR_HEADERS_OVERFLOW' ? big(u) : null));
if (process.argv[1] === import.meta.filename) {
  const jobs = recs.flatMap((p) => ['retention', 'training'].filter((k) => p[k]?.quote && p[k]?.source).map((k) => ({ id: `${p.id}.${k}`, q: p[k].quote, u: p[k].source }))), pages = new Map(), now = new Date().toISOString().slice(0, 10), out = {};
  const page = (u) => { if (!pages.has(u)) pages.set(u, read(u).then((h) => (h === null ? null : text(h)))); return pages.get(u); };
  const q = [...jobs]; await Promise.all(Array.from({ length: 8 }, async () => { for (let j; (j = q.shift());) { const t = await page(j.u), f = t && found(j.q, t), was = old[j.id]?.q === j.q ? old[j.id] : null; out[j.id] = { q: j.q, state: !t ? 'unreachable' : f ? 'found' : 'missing', seen: f ? now : was?.seen || null }; } }));
  fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 1)); const c = {}; for (const v of Object.values(out)) c[v.state] = (c[v.state] || 0) + 1; console.log(c); for (const [k, v] of Object.entries(out)) if (v.state !== 'found') console.log(v.state, k, '|', v.q.slice(0, 110), '|', jobs.find((j) => j.id === k).u);
}
