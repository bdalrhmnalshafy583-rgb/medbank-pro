import { execSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
process.env.WRANGLER_LOG_PATH = join(tmpdir(), 'medbank-release-logs');
process.env.WRANGLER_HIDE_BANNER = 'true';
function run(command) {
  console.log('> ' + command);
  execSync(command, {stdio:'inherit'});
}
const read = path => readFileSync(path,'utf8');
const version = read('public/index.html').match(/const BUILD_ID = '([^']+)'/)[1];
assert.ok(read('public/sw.js').includes("const CACHE_NAME = '"+version+"'"));
const firebase = 'firebase.cmd';
const project = ' --project elshafey-medbank --non-interactive';
const checkOnly = process.argv.includes('--check');
run('node --test tests/*.test.*');
run('node --check public/js/medbank-v2-shell.js');
run('node --check public/js/medbank-v2-core.js');
run('node --check cloudflare/pages-worker.mjs');
run('wrangler.cmd deploy --dry-run');
console.log('Checking both deployment accounts before changing production');
const checks = [
  ['wrangler.cmd pages project list','wrangler login'],
  [firebase+' hosting:sites:list'+project,'firebase login --reauth']
];
let ready = true;
for (const [command, login] of checks) {
  try { run(command); }
  catch {
    ready = false;
    console.error('Check connectivity first. If authentication expired, run '+login);
  }
}
if (!ready) process.exit(1);
if (checkOnly) process.exit(0);
run(firebase+' deploy --dry-run --only firestore:rules'+project);
if (spawnSync('java',['-version']).status === 0) {
  run(firebase+' emulators:exec --only auth,firestore --project demo-medbank "node tests/firestore-emulator.mjs"');
} else {
  console.warn('Java unavailable. Firebase rule compilation completed. Emulator behavior checks skipped.');
}
run(firebase+' deploy --only firestore:rules'+project);
run('wrangler.cmd deploy');
run('powershell.exe -NoProfile -File cloudflare/deploy-pages.ps1');
run(firebase+' deploy --only hosting'+project);
for (const origin of ['https://medbank-pro.pages.dev','https://elshafey-medbank.web.app']) {
  for (const path of ['/','/sw.js','/js/medbank-v2-shell.js']) {
    const url = origin+path+'?verify='+Date.now();
    const response = await fetch(url, {signal:AbortSignal.timeout(15000)});
    assert.equal(response.status,200,url);
    assert.ok((await response.text()).includes(path.endsWith('shell.js')?'mb2-random':version),url);
  }
}
console.log('Verified '+version+' on both hosts.');
