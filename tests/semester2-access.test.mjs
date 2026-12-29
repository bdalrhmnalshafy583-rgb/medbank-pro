// Semester-2 hidden modules: admin / normal student / GIT-only student.
// Local only: Firestore and KV are mocked, no production or student data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { access, allowedModule, SEMESTER2_MODULES } from '../cloudflare/access.mjs';

const origin = 'https://example.test';
const device = 'DEV-ABCD-1234';
const str = stringValue => ({ stringValue });
const arr = ids => ({ arrayValue: { values: ids.map(str) } });
const tokenFor = claims =>
  'x.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.x';
const adminToken = tokenFor({ sub: 'admin1', email: 'admin@example.invalid', email_verified: true });
const studentToken = tokenFor({ sub: 'student1', email: 'student@example.invalid', email_verified: true });

// One mocked world per persona; `config` is config/semester2.enabledModules
// (null = document missing, 'fail' = fetch throws).
function world(t, { fields, config = [], token = studentToken }) {
  const bankReads = [];
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/config/semester2')) {
      if (config === 'fail') throw Error('offline');
      if (config === null) return new Response(null, { status: 404 });
      return Response.json({ fields: { enabledModules: arr(config) } });
    }
    assert.match(url, /\/users\//);
    return Response.json({ name: 'users/x', updateTime: 't', fields });
  });
  const env = {
    ADMIN_EMAIL: 'admin@example.invalid',
    MEDBANK_BANKS: { get: async key => { bankReads.push(key); return JSON.stringify({ questions: [{ id: 1 }], written: [] }); } },
    ASSETS: { fetch: async () => new Response(new Uint8Array([1, 2, 3])) },
  };
  const get = path => access(
    new Request(origin + '/api/' + path, { method: 'POST', headers: { 'X-Device-Id': device } }),
    env, 'x', token);
  return { get, bankReads };
}
const activeStudent = extra => ({
  status: str('active'), package: str('BUNDLE'),
  devices: arr([device]), ...extra,
});

test('allowedModule: semester-2 opens only via global, per-student, or admin', () => {
  const plain = activeStudent({});
  for (const id of SEMESTER2_MODULES) assert.equal(allowedModule(plain, id), false, id);
  // Package / visibleModules alone never open semester-2 content.
  const packaged = activeStudent({ package: str('GIT'), visibleModules: arr(['git', 'cvs']) });
  assert.equal(allowedModule(packaged, 'git'), false);
  assert.equal(allowedModule(packaged, 'cvs'), true);
  const granted = activeStudent({ semester2Modules: arr(['git']) });
  assert.equal(allowedModule(granted, 'git'), true);
  assert.equal(allowedModule(granted, 'endocrine'), false);
  assert.equal(allowedModule(plain, 'metabolism', { globalEnabled: ['metabolism'] }), true);
  assert.equal(allowedModule(plain, 'git', { globalEnabled: ['metabolism'] }), false);
  for (const id of SEMESTER2_MODULES) assert.equal(allowedModule(plain, id, { isAdmin: true }), true, id);
  assert.equal(allowedModule(plain, 'nope', { isAdmin: true }), false);
  // Legacy CVS/Renal rules unchanged.
  assert.equal(allowedModule(activeStudent({ package: str('CVS') }), 'renal'), false);
  assert.equal(allowedModule(activeStudent({}), 'renal'), true);
});

test('normal student: every semester-2 bank/book blocked, CVS still works', async t => {
  const { get, bankReads } = world(t, { fields: activeStudent({}), config: null });
  for (const id of SEMESTER2_MODULES) assert.equal((await get('bank/' + id)).status, 403, id);
  assert.equal((await get('book/anatomy_git/0')).status, 403);
  assert.equal((await get('bank/cvs')).status, 200);
  assert.deepEqual(bankReads, ['bank-cvs']); // blocked modules never read KV
});

test('GIT-only student: GIT opens, other semester-2 stays blocked', async t => {
  const fields = activeStudent({ semester2Modules: arr(['git']) });
  const { get } = world(t, { fields, config: [] });
  assert.equal((await get('bank/git')).status, 200);
  assert.equal((await get('book/anatomy_git/0')).status, 200);
  for (const id of ['metabolism', 'endocrine', 'reproductive', 'others']) {
    assert.equal((await get('bank/' + id)).status, 403, id);
  }
  assert.equal((await get('bank/renal')).status, 200); // subscription untouched
});

test('global enable opens one module for active students only', async t => {
  const on = world(t, { fields: activeStudent({}), config: ['metabolism'] });
  assert.equal((await on.get('bank/metabolism')).status, 200);
  assert.equal((await on.get('bank/git')).status, 403);
  // Global enable does not resurrect a pending/unbound account.
  const pending = world(t, {
    fields: { status: str('pending'), package: str('BUNDLE'), devices: arr([device]) },
    config: ['metabolism'],
  });
  assert.equal((await pending.get('bank/metabolism')).status, 403);
  const unbound = world(t, { fields: activeStudent({ devices: arr([]) }), config: ['metabolism'] });
  assert.equal((await unbound.get('bank/metabolism')).status, 403);
});

test('config failure fails closed globally; per-student grant still works', async t => {
  const { get } = world(t, {
    fields: activeStudent({ semester2Modules: arr(['git']) }), config: 'fail',
  });
  assert.equal((await get('bank/metabolism')).status, 403);
  assert.equal((await get('bank/git')).status, 200);
});

test('admin previews all semester-2 without subscription or bound device', async t => {
  const fields = { status: str('pending'), package: str('NONE'), devices: arr([]) };
  const { get } = world(t, { fields, config: [], token: adminToken });
  for (const id of SEMESTER2_MODULES) assert.equal((await get('bank/' + id)).status, 200, id);
  assert.equal((await get('book/anatomy_git/0')).status, 200);
  // Admin claim variant.
  const claim = world(t, { fields, config: [], token: tokenFor({ sub: 'a', admin: true }) });
  assert.equal((await claim.get('bank/git')).status, 200);
});

test('profile email impersonation does not make a student admin', async t => {
  // Student chose the admin email in their own profile at signup; the signed
  // token claims say otherwise, and only claims are trusted.
  const fields = activeStudent({ email: str('admin@example.invalid') });
  const { get } = world(t, { fields, config: [], token: studentToken });
  assert.equal((await get('bank/git')).status, 403);
  const unverified = world(t, {
    fields, config: [],
    token: tokenFor({ sub: 's', email: 'admin@example.invalid', email_verified: false }),
  });
  assert.equal((await unverified.get('bank/git')).status, 403);
});

test('client catalog/layout: hidden by default, granted module studyable', () => {
  const require = createRequire(import.meta.url);
  const m = require('../public/modules.js');
  assert.deepEqual(m.semester2Modules, SEMESTER2_MODULES);
  assert.deepEqual(m.studyableModules({ package: 'BUNDLE' }).map(x => x.id), ['cvs', 'renal']);
  assert.deepEqual(
    m.studyableModules({ package: 'CVS', semester2Modules: ['git'] }).map(x => x.id),
    ['cvs', 'git']);
  assert.equal(m.canStudyModule({ package: 'GIT' }, 'git'), false);
  assert.equal(m.canStudyModule({ package: 'BUNDLE' }, 'endocrine', { globalEnabled: ['endocrine'] }), true);
  assert.equal(m.canStudyModule({}, 'others', { isAdmin: true }), true);

  const layout = JSON.parse(readFileSync('public/study-layout.json', 'utf8'));
  const byId = Object.fromEntries(layout.modules.map(x => [x.id, x]));
  assert.equal(byId.cvs.enabled, true);
  assert.equal(byId.renal.enabled, true);
  for (const id of SEMESTER2_MODULES) {
    assert.equal(byId[id].enabled, false, id);
    assert.equal(byId[id].soon, true, id);
    assert.deepEqual(byId[id].folders.map(f => f.id),
      ['past_exams', 'department_book_questions', 'department_books_pdf',
       'lecture_questions', 'doctor_collections', 'error_correction', 'favorites'], id);
  }
});

test('bank transport accepts semester-2 ids; server remains the gate', async () => {
  const calls = [];
  const browser = {
    AbortController, setTimeout, clearTimeout, navigator: { onLine: true },
    fetch: async url => { calls.push(url); return Response.json({ questions: [{ id: 1 }], written: [] }); },
  };
  vm.runInNewContext(readFileSync('public/js/study-bank.js', 'utf8'), browser);
  const user = () => ({ uid: 's', getIdToken: async () => 'fixture' });
  assert.equal((await browser.StudyBank.readBank('git', user, device, async () => {})).questions.length, 1);
  await assert.rejects(browser.StudyBank.readBank('nope', user, device, async () => {}), { code: 403 });
  assert.deepEqual(calls, ['/api/bank/git']);
});

test('admin section + rules wiring is present and subscription-safe', () => {
  const admin = readFileSync('public/admin.html', 'utf8');
  for (const needle of ['tab-btn-semester2', 'view-semester2', 'semester2-global-list',
    'semester2-user-select', 'toggleSemester2Global', 'saveSemester2ForUser',
    "db.collection('config').doc('semester2')", 'enabledModules',
    'update({ semester2Modules: ids })']) {
    assert.ok(admin.includes(needle), needle);
  }
  // Per-student save writes only the grant field.
  assert.ok(!/update\(\{ semester2Modules: ids,/.test(admin));
  const rules = readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /match \/config\/semester2 \{\s*allow get: if isAuthenticated\(\);\s*allow write: if isAdmin\(\);/);
  // Students cannot self-grant: no student-writable allowlist names the field.
  const studentWritable = rules.split('\n').filter(line =>
    line.includes('hasOnly') && line.includes('semester2Modules'));
  assert.deepEqual(studentWritable, []);
  // Flutter template carries the same switches.
  const domain = readFileSync('native_flutter/lib/domain.dart', 'utf8');
  assert.ok(domain.includes("data['semester2Modules']") && domain.includes("data['semester2GlobalEnabled']"));
  const backend = readFileSync('native_flutter/lib/backend.dart', 'utf8');
  assert.ok(backend.includes("collection('config').doc('semester2')"));
});
