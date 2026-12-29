// Local verification for the hidden semester-2 pump. Run: node semester2-hidden/verify.mjs
// Logic-level only: no UI, no network, no production/student data touched.
import {readFileSync, existsSync, readdirSync, statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const hidden = dirname(fileURLToPath(import.meta.url));
const root = join(hidden, '..');
const read = p => JSON.parse(readFileSync(join(hidden, p), 'utf8'));
const pkg = read('staging-package.json');
const bank = read('staging-bank.json');
const manifest = read('doctors-manifest.json');
let checks = 0; const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// --- hidden: outside public/, assets dir is ./public, no reference from public/
ok(!hidden.includes('/public/'), 'semester2-hidden must be outside public/');
const wrangler = readFileSync(join(root, 'wrangler.jsonc'), 'utf8');
ok(wrangler.includes('"directory": "./public"'), 'wrangler assets must serve ./public only');
const walk = d => readdirSync(d, {withFileTypes: true}).flatMap(e =>
  e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
for (const f of walk(join(root, 'public')).filter(f => /\.(html|js|json|css)$/.test(f)))
  ok(!readFileSync(f, 'utf8').includes('semester2-hidden'), `public file must not reference hidden pump: ${f}`);

// --- staging package / bank integrity
ok(pkg.visibility === 'hidden' && pkg.status === 'staging-not-published', 'package hidden/staging');
ok(bank.visibility === 'hidden', 'bank hidden');
ok(bank.questions.length === 7100 && bank.written.length === 3029, 'bank 7100 MCQ + 3029 written');
const byId = new Map([...bank.questions, ...bank.written].map(q => [q.id, q]));
ok(byId.size === 10129, '10129 unique questions');
for (const q of byId.values()) ok(q.answer && q.explanation && q.sources?.length, `answer/explanation/source: ${q.id}`);
const modes = pkg.modes.map(m => m.id);
assert.deepEqual(modes, ['practice', 'exam', 'revision', 'flashcard', 'lesson', 'mastery']); checks++;

// --- session builder: the six modes applied to any question folder
function buildSession(folderIds, mode, {length = pkg.session_settings.default_length, order = 'original'} = {}) {
  assert.ok(modes.includes(mode), `unknown mode ${mode}`);
  assert.ok(pkg.session_settings.length_options.includes(length), `bad length ${length}`);
  let ids = [...folderIds];
  if (order === 'shuffle') { // deterministic shuffle for testability
    let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    ids.sort(() => rnd() - 0.5);
  }
  if (length > 0) ids = ids.slice(0, length);
  return {mode, question_ids: ids, count: ids.length,
          timed: mode === 'exam', show_answer_first: mode === 'revision',
          self_grade: mode === 'flashcard', with_book: mode === 'lesson',
          retry_until_mastered: mode === 'mastery'};
}
let modeSessions = 0;
function testFolder(label, ids) {
  for (const mode of modes) {
    const s = buildSession(ids, mode);
    ok(s.count === Math.min(pkg.session_settings.default_length, ids.length), `${label}/${mode} default length`);
    ok(s.question_ids.every(id => byId.has(id)), `${label}/${mode} ids exist in bank`);
    const all = buildSession(ids, mode, {length: 0, order: 'shuffle'});
    ok(all.count === ids.length && new Set(all.question_ids).size === ids.length, `${label}/${mode} all+shuffle`);
    modeSessions += 2;
  }
}

// --- modules: hidden/soon, five sections, doctors + personal folders inside each module
const expected = {git: 3106, metabolism: 1819, endocrine: 1919, reproductive: 2787, others: 498};
for (const m of pkg.modules) {
  ok(m.soon === true && m.visible_to_students === false, `${m.id} soon + not visible`);
  ok(m.question_count === expected[m.id], `${m.id} question_count ${expected[m.id]}`);
  const s = m.sections;
  assert.deepEqual(Object.keys(s), ['past_exams', 'department_book_questions', 'department_books_pdf', 'lecture_questions', 'doctor_collections']); checks++;
  const mdir = join(hidden, 'modules', m.id);
  const meta = JSON.parse(readFileSync(join(mdir, 'module.json'), 'utf8'));
  ok(meta.soon === true && meta.visible_to_students === false, `${m.id} module.json hidden/soon`);
  // question folders x six modes
  testFolder(`${m.id}/past_exams`, [...new Set(s.past_exams.exams.flatMap(e => e.question_ids))]);
  testFolder(`${m.id}/department_book_questions`, s.department_book_questions.collected_question_ids);
  const lectures = Object.values(s.lecture_questions.subjects).flat();
  testFolder(`${m.id}/lecture_questions`, [...new Set(lectures.flatMap(l => l.question_ids))]);
  const dq = JSON.parse(readFileSync(join(mdir, 'doctors/doctor-questions.json'), 'utf8'));
  assert.deepEqual(dq.modes, modes); checks++;
  testFolder(`${m.id}/doctors`, [...new Set(dq.items.filter(i => i.status === 'included').flatMap(i => i.question_ids))]);
  // personal folders: present, six modes, empty for a new student, no real student data
  for (const ar of ['تصحيح الأخطاء', 'الأسئلة المفضلة']) {
    const f = JSON.parse(readFileSync(join(mdir, ar, 'folder.json'), 'utf8'));
    assert.deepEqual(f.modes, modes); checks++;
    ok(f.initial_state === 'empty-for-new-student' && f.question_ids.length === 0, `${m.id}/${ar} empty initially`);
    ok(f.contains_real_student_data === false, `${m.id}/${ar} no real student data`);
    testFolder(`${m.id}/${ar}`, f.question_ids); // empty folder: every mode yields an empty session, no error
  }
}

// --- doctor PDFs: distributed per module, hash/size match manifest
ok(manifest.pdf_count === 7, '7 doctor PDFs');
ok(!existsSync(join(hidden, 'doctors')), 'no single aggregate doctors/ folder');
for (const f of manifest.pdf_files) {
  const p = join(hidden, f.hidden_path);
  ok(existsSync(p) && f.hidden_path.startsWith(`modules/${f.module.toLowerCase()}/doctors/`), `per-module path ${f.hidden_path}`);
  ok(statSync(p).size === f.bytes, `size ${f.file_name}`);
  ok(createHash('sha256').update(readFileSync(p)).digest('hex') === f.sha256, `sha256 ${f.file_name}`);
}
ok(manifest.doctor_items_total === 44 && manifest.doctor_items_included === 42, 'doctor items 42/44 included');
ok(manifest.missing_question_ids_in_bank.length === 0, 'all doctor question_ids resolve in bank');

console.log(`ALL_OK checks=${checks} mode_sessions=${modeSessions} modules=${pkg.modules.length} questions=${byId.size} doctor_pdfs=${manifest.pdf_count}`);
