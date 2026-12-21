import fs from 'node:fs'; import path from 'node:path'; import { LEVELS, level } from './rank.mjs'; import { baseKey, eciIndex, isClosed, pretty, releaseTag, successor } from './models.mjs';
const root = path.join(import.meta.dirname, '..'), rd = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const ov = rd('data/overrides.json'), cat = rd('data/offers.json'), bench = rd('bench/results.json'), quality = rd('bench/quality.json'), aa = rd('data/successors.json'), score = eciIndex(rd('data/eci.json'));
const providers = rd('data/records/providers.json').map((p) => ({ ...p, evidence: ov.evidence[p.id] || { level: 'declared only' } }));
const quotes = rd('data/quotes.json');
for (const p of providers) { delete p.notes; for (const k of ['retention', 'training']) { const f = p[k], s = quotes[`${p.id}.${k}`]; const seen = s?.seen || f?.confirmed; if (f && !seen) { delete f.quote; f.value = 'unknown'; } if (f && seen) f.seen = seen; } } // a claim counts only while its sentence was found on the company's own page
const byId = Object.fromEntries(providers.map((p) => [p.id, p])), live = new Set(Object.keys(cat.sources).map((s) => ov.ids[s] || s));
const ICON = [[/deepseek/, 'deepseek-color'], [/qwen/, 'qwen-color'], [/glm/, 'zai'], [/kimi/, 'kimi'], [/gemma/, 'gemma-color'], [/gemini/, 'gemini-color'], [/gpt|^o\d/, 'openai'], [/llama/, 'metaai-color'], [/mistral|ministral|devstral|codestral|magistral/, 'mistral-color'], [/minimax/, 'minimax-color'], [/claude/, 'claude-color'], [/grok/, 'grok'], [/hermes/, 'nousresearch'], [/nemotron/, 'nvidia-color'], [/^phi/, 'microsoft-color'], [/command/, 'cohere-color'], [/^hy\d|hunyuan/, 'tencent-color'], [/^step/, 'stepfun-color'], [/seed/, 'bytedance-color']];
const icon = (k) => ICON.find(([r]) => r.test(k))?.[1] || null;
// Models Epoch has not rated: placed between two models that took the same 200-question test. Shown with a "≈".
const taken = new Map(quality.pairs.map((p) => [baseKey(p.original), p.original_ok])), [A, B] = ['qwen3.8-27b', 'deepseek-v4.1-flash-1017'].map((m) => [taken.get(baseKey(m)), score(m).eci]);
const estimate = (k) => { const x = taken.get(k); return x == null || x < A[0] || x > B[0] ? null : A[1] + ((x - A[0]) / (B[0] - A[0])) * (B[1] - A[1]); };
const groups = new Map(), fresh = Date.parse(cat.collected_at) / 1000 - 30 * 86400; let count = 0;
const add = (o, p) => {
  if (o.in == null || o.out == null || (o.in === 0 && o.out === 0) || (o.modified && isClosed(o.model))) return; count++;
  const base = o.alias ? o.base : baseKey(o.model), id = base + (o.modified ? '+' : ''), q = o.quality; let g = groups.get(id);
  if (!g) groups.set(id, (g = { id, n: pretty(base), ic: icon(base), mod: o.modified ? 1 : 0, q: null, est: 0, w: null, first: Infinity, o: [] }));
  if (q) { g.q = q.eci; g.n = q.name; } else if (g.q == null && estimate(base) != null) { g.q = estimate(base); g.est = 1; }
  if (o.willingness) g.w = Math.max(g.w ?? 0, o.willingness.w); if (o.created) g.first = Math.min(g.first, o.created);
  g.o.push({ p: p.id, m: o.model, i: o.in, u: o.out, l: level(o, p, ov.path_readers), s: o.live === false ? p.checked_at : o.stale || undefined, up: o.upstream?.length ? o.upstream : undefined, al: o.alias ? [o.alias] : undefined, ia: o.alias ? 1 : undefined });
};
for (const o of cat.offers) { const p = byId[ov.ids[o.provider] || o.provider]; if (!p) throw new Error('no provider record for ' + o.provider); const s = cat.sources[o.provider]; add({ ...o, stale: s.ok ? null : s.at?.slice(0, 10) || 'earlier' }, p); }
for (const p of providers) if (!live.has(p.id) && p.id !== 'redpill' && p.status === 'live') for (const m of p.uncensored_models || []) add({ provider: p.id, model: m.id, in: m.in_usd_per_m, out: m.out_usd_per_m, modified: true, quality: score(m.id) || (m.base_model && baseKey(m.base_model) === baseKey(m.id) && score(m.base_model)), tee: p.tee?.value === 'all-models', e2ee: p.e2ee?.value === 'to-model', live: false }, p);
for (const g of groups.values()) for (const a of g.o.filter((x) => x.ia)) { const d = g.o.find((x) => x !== a && !x.ia && x.p === a.p); if (d) { d.al = [...(d.al || []), ...a.al]; g.o.splice(g.o.indexOf(a), 1); } } // one line per host; the alias is named on it
for (const g of groups.values()) for (const x of g.o) delete x.ia;
const scored = [...groups.values()].filter((g) => g.q != null && !g.est).map((g) => ({ base: g.id.replace(/\+$/, ''), q: g.q, n: g.n }));
for (const g of groups.values()) { if (g.q != null) continue; const base = g.id.replace(/\+$/, ''), s = successor(base, scored); if (!s) continue; const a = [aa.models[base], aa.models[s.base]]; g.succ = { of: s.n, q: s.q, tag: releaseTag(s.base), aa: a.every((x) => x != null) ? a : undefined }; } // never a score of its own
const models = [...groups.values()].map(({ first, ...g }) => ({ ...g, new: first !== Infinity && first > fresh ? 1 : 0 }));
for (const p of providers) { const os = models.flatMap((g) => g.o.filter((o) => o.p === p.id).map((o) => ({ ...o, mod: g.mod }))); p.best = os.length ? Math.max(...os.map((o) => o.l)) : level({ provider: p.id, tee: p.tee?.value === 'all-models', e2ee: p.e2ee?.value === 'to-model' }, p, ov.path_readers); p.count = os.length; p.unc = os.filter((o) => o.mod).length; }
const red = byId.redpill, ph = byId['phala-private-inference']; if (red && ph) { red.best = ph.best; red.count = ph.count; red.unc = ph.unc; }
const d = path.join(root, 'dist'); fs.rmSync(d, { recursive: true, force: true }); fs.cpSync(path.join(root, 'site'), d, { recursive: true });
fs.writeFileSync(path.join(d, 'data.js'), 'window.DATA=' + JSON.stringify({ at: cat.collected_at, sources: cat.sources, levels: LEVELS, readers: Object.fromEntries(Object.entries(ov.path_readers).map(([k, v]) => [ov.ids[k] || k, v])), providers, models, bench, quality, count, succ_src: { url: aa.source, read: aa.read } }).replace(/</g, '\\u003c') + ';');
console.log({ providers: providers.length, offers: count, models: models.length, uncensored: models.filter((m) => m.mod).length, new: models.filter((m) => m.new).length, levels: LEVELS.map((_, i) => models.flatMap((m) => m.o).filter((o) => o.l === i).length) });
