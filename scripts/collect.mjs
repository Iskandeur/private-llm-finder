// Reads public catalogues. No key, no AI, no cost. A source that fails keeps its last good data, and says so.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { baseKey, isModified, eciIndex, parseCsv, versionConflict } from './models.mjs';
const root = path.join(import.meta.dirname, '..'), OUT = path.join(root, 'data/offers.json');
const UA = { 'user-agent': 'private-llm-finder/0.1' }, now = new Date().toISOString();
const get = async (u) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; };
const json = async (u) => (await get(u)).json();
const n = (x) => (x === null || x === undefined || x === '' || !Number.isFinite(+x) || +x < 0 ? null : Math.round(+x * 1e4) / 1e4);
const offer = (o) => ({ tee: false, e2ee: false, upstream: [], hf: null, ...o });
const NOT_CHAT = /tts|kokoro|chatterbox|whisper|rerank|embed|privacy-filter|websearch|voxtral|safeguard|-ocr|asr/i;
const isText = (m) => { if (NOT_CHAT.test(m.id || '')) return false; const o = m.output_modalities || m.architecture?.output_modalities || m.architecture?.outputModalities; return !o || (o.length === 1 && o[0] === 'text'); };
const SOURCES = {
  phala: ['https://inference.phala.com/v1/models', (j) => j.data.filter((m) => isText(m) && !/ocr|asr|whisper|voxtral/i.test(m.id)).map((m) => offer({ created: m.created, model: m.id, in: n(m.pricing.prompt * 1e6), out: n(m.pricing.completion * 1e6), ctx: m.context_length, tee: !!m.is_tee, upstream: m.providers || [], hf: m.hugging_face_id || null }))],
  'near-ai': ['https://cloud-api.near.ai/v1/model/list?limit=500', (j) => j.models.filter((m) => m.metadata.isReady !== false && isText({ architecture: m.metadata.architecture })).map((m) => { const usd = (c) => n((c.amount / 10 ** c.scale) * 1e6); return offer({ model: m.modelId, in: usd(m.inputCostPerToken), out: usd(m.outputCostPerToken), ctx: m.metadata.contextLength, tee: !!m.metadata.attestationSupported, e2ee: !!m.metadata.attestationSupported, upstream: m.metadata.providerType === 'external' ? [m.metadata.ownedBy] : [] }); })],
  venice: ['https://api.venice.ai/api/v1/models?type=text', (j) => j.data.filter((m) => m.type === 'text' && !m.model_spec.offline).map((m) => { const s = m.model_spec, c = s.capabilities; return offer({ created: m.created, model: m.id, in: n(s.pricing?.input?.usd), out: n(s.pricing?.output?.usd), ctx: m.context_length, tee: !!c.supportsTeeAttestation, e2ee: !!c.supportsE2EE, mode: s.privacy, hf: s.modelSource?.startsWith('https://huggingface.co/') ? s.modelSource.slice(23) : null }); })],
  nanogpt: ['https://nano-gpt.com/api/v1/models?detailed=true', (j) => j.data.filter(isText).map((m) => offer({ created: m.created, model: m.id, in: n(m.pricing?.prompt), out: n(m.pricing?.completion), ctx: m.context_length, tee: /^TEE\//.test(m.id), upstream: m.providers || [] }))],
  tinfoil: ['https://inference.tinfoil.sh/v1/models', (j) => j.data.filter((m) => m.endpoints?.includes('/v1/chat/completions')).map((m) => offer({ model: m.id, in: n(m.pricing?.inputTokenPricePer1M), out: n(m.pricing?.outputTokenPricePer1M), ctx: m.context_window, tee: true, e2ee: true }))],
  chutes: ['https://llm.chutes.ai/v1/models', (j) => j.data.filter(isText).map((m) => offer({ model: m.id, in: n(m.pricing?.prompt), out: n(m.pricing?.completion), ctx: m.context_length, tee: !!m.confidential_compute, hf: m.root || null }))],
  featherless: ['https://api.featherless.ai/v1/models', (j) => j.data.map((m) => offer({ model: m.id, in: n(m.pricing?.input), out: n(m.pricing?.output), ctx: m.context_length, hf: m.id }))],
  openrouter: ['https://openrouter.ai/api/v1/models', (j) => j.data.filter(isText).map((m) => offer({ created: m.created, model: m.id, in: n(m.pricing.prompt * 1e6), out: n(m.pricing.completion * 1e6), ctx: m.context_length, hf: m.hugging_face_id || null }))],
};
// Smaller catalogues. Hosts: every text model. Routers: only the uncensored ones, the rest is the same list everywhere.
const M = 1e6, list = (j) => (Array.isArray(j) ? j : j.data || j.models);
const small = (id, url, price, o = {}) => { SOURCES[id] = [url, (j) => list(j).filter((m) => isText(m) && (!m.type || m.type.startsWith('chat')) && (!m.model_type || m.model_type === 'chat') && m.available !== false).map((m) => { const label = [m.id, m.name, m.display_name, m.label, m.source_model].filter(Boolean).join(' '), [i, u] = price(m) || []; return offer({ model: o.id ? o.id(m.id) : m.id, label, in: n(i), out: n(u), ctx: m.context_length }); }).filter((x) => x.in != null && x.out != null && x.in + x.out > 0 && x.in < 500 && (!o.router || isModified(x.label)))]; };
const std = (m) => m.pricing && [m.pricing.prompt * M, m.pricing.completion * M], R = { router: true };
small('abliterator', 'https://abliterator.ai/v1/models', std); small('aionlabs', 'https://api.aionlabs.ai/v1/models', std); small('ovhcloud-ai-endpoints', 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/models', std);
small('deepinfra', 'https://api.deepinfra.com/v1/openai/models', (m) => m.metadata?.pricing?.output_tokens && [m.metadata.pricing.input_tokens, m.metadata.pricing.output_tokens]);
small('novita-ai', 'https://api.novita.ai/v3/openai/models', (m) => m.pricing?.prompt && [m.pricing.prompt.price_per_m_decimal, m.pricing.completion?.price_per_m_decimal]);
small('commentllm', 'https://api.commentllm.com/v1/models', (m) => m.pricing && [m.pricing.input_per_mtok_usd, m.pricing.output_per_mtok_usd], { id: (s) => s.replace(/^comment-/, '') });
small('nodecode', 'https://api.nodecode.ai/v1/models', (m) => m.pricing && [m.pricing.input_per_million, m.pricing.output_per_million]);
small('unrestricted-sh', 'https://unrestricted.sh/v1/models', (m) => m.pricing && [m.pricing.input, m.pricing.output]);
small('uncensoredlabs', 'https://uncensoredlabs.dev/v1/models', (m) => m.pricing && [m.pricing.input_nano_per_million / 1e9, m.pricing.output_nano_per_million / 1e9]);
small('kitani', 'https://api.kitani.ai/v1/models', (m) => { const p = (m.providers || []).filter((x) => x.output_price_per_million > 0).sort((a, b) => a.output_price_per_million - b.output_price_per_million)[0]; return p && [p.input_price_per_million, p.output_price_per_million]; }, R);
small('0g-private-computer', 'https://router-api.0g.ai/v1/models', (m) => m.pricing_usd && [m.pricing_usd.prompt * M, m.pricing_usd.completion * M], R);
small('openuncensored', 'https://api.openuncensored.com/v1/models', std, R); small('trustedrouter', 'https://api.trustedrouter.com/v1/models', std, R);
small('martllm', 'https://api.martllm.com/v1/models', (m) => m.pricing && [m.pricing.input_usd, m.pricing.output_usd], R);
small('pentestllm', 'https://api.pentestllm.ai/v1/catalog', (m) => m.pricing && [m.pricing.input, m.pricing.output], R);
small('ppq-ai', 'https://api.ppq.ai/v1/models', (m) => m.pricing && [m.pricing.input_per_1M_tokens, m.pricing.output_per_1M_tokens], R);
small('morse', 'https://inference.trymorse.ai/v1/models', (m) => { const t = (m.tiers || []).map((x) => x.price).filter((x) => x?.completion_micros_per_mtok).sort((a, b) => a.completion_micros_per_mtok - b.completion_micros_per_mtok)[0]; return t && [t.prompt_micros_per_mtok / M, t.completion_micros_per_mtok / M]; }, R);
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { offers: [], sources: {} };
const old = { offers: prev.offers, sources: prev.sources };
const sources = {}, offers = [];
async function eci() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'eci-'));
  try { fs.writeFileSync(d + '/b.zip', Buffer.from(await (await get('https://epoch.ai/data/benchmark_data.zip')).arrayBuffer()));
    return parseCsv(execFileSync('unzip', ['-p', d + '/b.zip', 'epoch_capabilities_index/eci_scores.csv'], { encoding: 'utf8' })); } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
const QP = path.join(root, 'data/eci.json'), UP = path.join(root, 'data/ugi.json');
const cached = async (name, file, fn) => { try { const v = await fn(); if (!v.length) throw new Error('empty'); fs.writeFileSync(file, JSON.stringify(v)); sources[name] = { ok: true, at: now, count: v.length }; return v; } catch (e) { sources[name] = { ...(old.sources[name] || {}), ok: false, error: String(e.message) }; return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []; } };
const eciRows = await cached('epoch-eci', QP, async () => (await eci()).map((r) => ({ Model: r.Model, 'Display name': r['Display name'], eci: r.eci, eci_ci_low: r.eci_ci_low, eci_ci_high: r.eci_ci_high })));
const ugi = await cached('ugi', UP, async () => parseCsv(await (await get('https://huggingface.co/spaces/DontPlanToEnd/UGI-Leaderboard/resolve/main/ugi-leaderboard-data.csv')).text()).map((r) => ({ m: r['author/model_name'].replace(/ \(.*$/, ''), w: +r['W/10 👍'], t: r['Test Date'] })).filter((r) => Number.isFinite(r.w)));
const score = eciIndex(eciRows), will = new Map();
for (const r of ugi) { const k = r.m.toLowerCase(), a = will.get(k); will.set(k, a ? { w: Math.min(a.w, r.w), t: r.t } : { w: r.w, t: r.t }); }
for (const [id, [url, map]] of Object.entries(SOURCES)) {
  try { const got = map(await json(url)); if (!got.length) throw new Error('empty catalogue');
    for (const o of got.filter((x) => !NOT_CHAT.test(x.model))) { const mod = isModified(o.model) || isModified(o.hf || '') || isModified(o.label || ''); delete o.label; offers.push({ provider: id, ...o, modified: mod, base: baseKey(o.model), quality: score(o.model) || (o.hf && !versionConflict(o.model, o.hf) && score(o.hf)) || null, willingness: will.get((o.hf && isModified(o.hf) === mod && !versionConflict(o.model, o.hf) ? o.hf : o.model).toLowerCase()) || null }); }
    // An alias ("*-latest") served from the same repo as a dated id at the same host is that model: same base, alias remembered.
    const mine = offers.filter((x) => x.provider === id);
    for (const a of mine.filter((x) => /-latest$/.test(x.base) && x.hf)) { const d = mine.filter((x) => x !== a && !/-latest$/.test(x.base) && x.hf === a.hf && x.modified === a.modified).sort((p, q) => (q.created || 0) - (p.created || 0))[0]; if (d) { a.alias = a.model; a.base = d.base; a.quality = d.quality; a.willingness = d.willingness; } }
    sources[id] = { ok: true, at: now, count: got.length, url };
  } catch (e) { sources[id] = { ...(old.sources[id] || { url }), ok: false, error: String(e.message) }; offers.push(...old.offers.filter((o) => o.provider === id)); }
}
fs.writeFileSync(OUT, JSON.stringify({ collected_at: now, sources, offers }, null, 0).replace(/\},\{"provider"/g, '},\n{"provider"'));
for (const [k, v] of Object.entries(sources)) console.log(v.ok ? 'ok  ' : 'FAIL', k, v.count ?? '', v.error ?? '');
const recs = fs.readdirSync(path.join(root, 'data/records')).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(fs.readFileSync(path.join(root, 'data/records', f), 'utf8'))), flat = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, ''), known = recs.map((p) => flat(p.id + p.name));
const hosts = [...new Set(offers.filter((o) => o.modified || o.tee).flatMap((o) => o.upstream || []))].filter((h) => !known.some((k) => k.includes(flat(h.replace(/-(value|standard|flex|fast)$/, ''))))).sort(); // a price tier is not a new host
fs.writeFileSync(path.join(root, 'data/unknown-hosts.json'), JSON.stringify(hosts, null, 1)); console.log('hosts without a record:', hosts.join(', '));
if (!Object.values(sources).some((s) => s.ok)) process.exit(1);
