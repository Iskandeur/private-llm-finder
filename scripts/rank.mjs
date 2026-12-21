// Privacy level of ONE route (provider + model). Levels come from declared facts unless `evidence` says otherwise.
// [name, the service you pay, the computer running the model, good for]
export const LEVELS = [
  ['No clear promise', ['open', 'Can read it. Says little, or passes it on.'], ['open', 'Another company may read it and keep it.'], 'Public information, test projects'],
  ['Promise', ['promise', 'Can read it. Promises not to keep it.'], ['promise', 'Same company, same promise.'], 'Everyday work you would put in an email'],
  ['Half sealed', ['open', 'Can read it on the way through.'], ['sealed', 'Sealed chip. Its owner cannot look inside.'], 'Keeping the model host out, if you trust the service'],
  ['Sealed chips', ['sealed', 'Handled inside a sealed chip.'], ['sealed', 'Sealed chip. Its owner cannot look inside.'], 'Client files, health, legal, company secrets'],
  ['Sealed end to end', ['blind', 'Sees only scrambled text.'], ['sealed', 'Unscrambled only inside the sealed chip.'], 'The most sensitive material. Needs a setting or a small tool'],
];
// A route listed from a provider's record (no public catalogue) is sealed only if the record says every model is.
export const recordSeal = (p) => { const tee = p.tee?.value === 'all-models'; return { tee, e2ee: tee && p.e2ee?.value === 'to-model' }; };
export function level(o, p, readers) {
  if (o.tee) { if (o.e2ee) return 4; return readers[o.provider] || (o.upstream || []).includes('chutes') ? 2 : 3; }
  if (o.mode === 'anonymized') return 0;
  const r = p?.retention?.value, t = p?.training?.value;
  if (o.provider === 'near-ai' || !['none', 'transient'].includes(r)) return 0;   // NEAR's non-enclave models go to outside vendors
  if (p.kind === 'router' || (p.kind === 'both' && !o.mode) || t !== 'no') return 0;
  return 1;
}
