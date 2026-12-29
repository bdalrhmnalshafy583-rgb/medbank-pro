// Module catalog shared by the student app, admin panel and layout sync.
// Semester-2 modules are hidden by default: `soon` until the admin enables a
// module globally (config/semester2.enabledModules), grants it to one student
// (users/{uid}.semester2Modules), or the viewer is the admin. The server
// (cloudflare/access.mjs) enforces the same rule; this file only drives UI.
// Neither switch touches package/visibleModules, so subscriptions never change.
const moduleCatalog = [
  { id: 'cvs', name: 'CVS', icon: '🫀', semester: 1 },
  { id: 'renal', name: 'Renal', icon: '💧', semester: 1 },
  { id: 'git', name: 'GIT', icon: '🍽️', semester: 2, soon: true },
  { id: 'metabolism', name: 'Metabolism', icon: '⚡', semester: 2, soon: true },
  { id: 'endocrine', name: 'Endocrine', icon: '🦋', semester: 2, soon: true },
  { id: 'reproductive', name: 'Reproductive', icon: '🧬', semester: 2, soon: true },
  { id: 'others', name: 'Others', icon: '📚', semester: 2, soon: true },
];
const semester2Modules = moduleCatalog.filter(item => item.semester === 2).map(item => item.id);

// Legacy visibility (teasers + admin checkboxes). Unchanged for CVS/Renal.
function visibleModules(profile) {
  if (!profile) return [];
  const pkg = String(profile.package || 'BUNDLE').toLowerCase();
  const ids = Array.isArray(profile.visibleModules) ? profile.visibleModules : pkg.split('+');
  return moduleCatalog.filter(item =>
    ids.includes(item.id) || (!Array.isArray(profile.visibleModules) && pkg === 'bundle'));
}

// state: { globalEnabled: [ids from config/semester2], isAdmin: bool }.
// Falls back to fields a client may merge into the profile object.
function semester2Granted(profile, id, state) {
  if (!semester2Modules.includes(id)) return false;
  const globalEnabled = state?.globalEnabled || profile?.semester2GlobalEnabled || [];
  const perStudent = Array.isArray(profile?.semester2Modules) ? profile.semester2Modules : [];
  return state?.isAdmin === true || profile?.isAdmin === true ||
    globalEnabled.includes(id) || perStudent.includes(id);
}

function canStudyModule(profile, id, state) {
  if (semester2Modules.includes(id)) return semester2Granted(profile, id, state);
  return visibleModules(profile).some(item => item.id === id && !item.soon);
}

// Modules the student can actually open; granted semester-2 modules lose Soon.
function studyableModules(profile, state) {
  return moduleCatalog
    .filter(item => canStudyModule(profile, item.id, state))
    .map(item => item.semester === 2 ? { ...item, soon: false } : item);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { moduleCatalog, semester2Modules, visibleModules,
    semester2Granted, canStudyModule, studyableModules };
}
