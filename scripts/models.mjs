// Turns a vendor's model id into a comparable name, so one model can be followed across providers.
const MODIFIED = /uncens|ablit|obliterat|heretic|heresy|derestrict|unfilter|norefus|refuseless|aggressive|[-_/]unc[-_]|dolphin|chimerax/i;
export const isModified = (s) => MODIFIED.test(s);
// Closed models cannot be edited: nobody outside the lab has the weights. An "uncensored" one is the normal model behind a prompt, or something else.
export const isClosed = (s) => /claude(?!.*distill)|gpt-?(?!oss)[3456o]|gemini|grok|\bmuse-(?!glimmer)|doubao|qwen[\d.-]*-?(max|plus|flash(?!-next))|^o[134]\b|kimi-latest|codex/i.test(s.split('/').pop());
export function baseKey(id) {
  let s = id.toLowerCase().split('/').pop().replace(/:.*$/, '');
  s = s.replace(/^(e2ee-|huihui-|olafangensan-)/, '');
  s = s.replace(/[._\s]+/g, '-').replace(/^(gemma|llama)(\d)/, '$1-$2');
  s = s.replace(/-(ultra-)?(uncensored|abliterated|obliterated|heretic|derestricted|aggressive|apex|unc)(?=-|$)/g, '');
  s = s.replace(/-(tee|fp8|fp4|nvfp4|awq|int4|int8|fast|turbo|lora|it|instruct|thinking|p|hf|original)(?=-|$)/g, '');
  return s.replace(/-+/g, '-').replace(/-$/, '');
}
// Version tokens (1214, v4, latest) the served model carries that the repo it points at does not: the name wins over the repo.
// An adapter listing several bases ("1017" and "1214") is hosted on the version the name says.
export function versionConflict(model, hf) {
  const tok = (s) => new Set(baseKey(s).split('-')), h = tok(hf);
  return [...tok(model)].some((t) => (/\d/.test(t) || t === 'latest') && !h.has(t));
}
export const releaseTag = (s) => baseKey(s).match(/-(\d{4})(?=-|$)/)?.[1] || null;
export const family = (s) => baseKey(s).replace(/-\d{4}(?=-|$)/, '');
// A model Epoch has not rated, whose same-family older release has a score: it ranks just above that release, with no number of its own.
export function successor(base, scored) {
  const t = releaseTag(base); if (!t) return null;
  return scored.filter((s) => s.base !== base && family(s.base) === family(base) && releaseTag(s.base) && releaseTag(s.base) < t).sort((a, b) => releaseTag(b.base).localeCompare(releaseTag(a.base)) || b.q - a.q)[0] || null;
}
const squash = (s) => baseKey(s).replace(/-/g, '');
// Exact match only: a near match would give a model somebody else's score.
export function eciIndex(rows) {
  const m = new Map();
  for (const r of rows) m.set(squash(r.Model), { eci: +r.eci, low: +r.eci_ci_low, high: +r.eci_ci_high, name: r['Display name'] || r.Model });
  return (id) => m.get(squash(id)) || null;
}
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false; text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [h, ...b] = rows; return b.filter((r) => r.length > 1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}
const UP = /^(glm|gpt|oss|vl|tts|rp|it|ai|hy\d*|\d+b|a\d+b|e\d+b|r\d|k\d.*|v\d.*|m\d.*)$/i, NAMES = { deepseek: 'DeepSeek', minimax: 'MiniMax', mimo: 'MiMo' };
export const pretty = (key) => key.replace(/(?<![\d])(\d)-(\d)(?!\d)/g, '$1.$2').split('-').map((w) => NAMES[w] || (UP.test(w) ? w.toUpperCase() : w[0] ? w[0].toUpperCase() + w.slice(1) : w)).join(' ').replace(/^GLM (\d)/, 'GLM-$1').replace('GPT OSS', 'gpt-oss');
