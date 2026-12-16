import test from 'node:test'; import assert from 'node:assert/strict'; import { versionConflict } from '../scripts/models.mjs';
test('the served version beats a multi-base adapter repo', () => {
  const lora = 'PhalaCloud/DeepSeek-V4.1-Flash-1017-Uncensored-LoRA';
  assert.ok(versionConflict('phala/deepseek-v4.1-flash-1214-uncensored', lora));
  assert.ok(versionConflict('phala/deepseek-flash-uncensored-latest', lora));
  assert.ok(!versionConflict('phala/deepseek-v4.1-flash-1017-uncensored', lora));
  assert.ok(!versionConflict('venice-uncensored', 'cognitivecomputations/Venice-Uncensored'));
});
