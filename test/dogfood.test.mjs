import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';
import { FACTORY_ROOT } from '../scripts/lib/installer.mjs';

const read = (rel) => readFileSync(join(FACTORY_ROOT, rel), 'utf8');

// The factory uses the files it ships, so a fix in one place reaches both.
const COPIES = [
  ['.github/pull_request_template.md', 'core/.github/pull_request_template.md'],
  ['commitlint.config.mjs', 'stacks/typescript/commitlint.config.mjs'],
  ['.nvmrc', 'stacks/typescript/.nvmrc'],
];

for (const [copy, source] of COPIES) {
  it(`keeps ${copy} identical to ${source}`, () => {
    assert.strictEqual(read(copy), read(source));
  });
}
