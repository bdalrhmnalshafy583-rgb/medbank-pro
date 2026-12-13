import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

// Decode the historical backup format only during import, outside the web root.
const key = Buffer.from('MEDBANK_PRO_ULTRA_DRM_PROTECTION_2026_x89aF4q');
for (const id of ['cvs', 'renal']) {
  const file = new URL(`../public/data/vault_${id}.enc`, import.meta.url);
  const bytes = Buffer.from(readFileSync(file, 'utf8'), 'base64');
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] ^= key[i % key.length] ^ ((i * 13 + 7) & 255);
  }
  const bank = JSON.parse(bytes);
  if (!bank.questions?.length || !Array.isArray(bank.written)) throw new Error('Invalid bank ' + id);
  console.log(id, bank.questions.length, 'MCQ', bank.written.length, 'written');
  if (process.argv.includes('--upload')) {
    const temporary = '.bank-' + randomUUID() + '.tmp';
    writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 });
    try {
      const result = spawnSync('npx', ['--yes', 'wrangler@4.173.1', 'kv', 'key', 'put',
        'bank-' + id, '--binding', 'MEDBANK_BANKS', '--remote', '--path', temporary], {
        stdio: 'inherit', shell: process.platform === 'win32',
      });
      if (result.status !== 0) throw new Error('Import failed ' + id);
    } finally {
      unlinkSync(temporary);
    }
  }
}
