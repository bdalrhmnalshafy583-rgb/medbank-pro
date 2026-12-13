const moduleCatalog = [
  { id: 'cvs', name: 'CVS', icon: '🫀' },
  { id: 'renal', name: 'Renal', icon: '💧' },
  { id: 'git', name: 'GIT', icon: '🍽️', soon: true },
  { id: 'endocrine', name: 'Endocrine', icon: '🦋', soon: true },
  { id: 'metabolism', name: 'Metabolism', icon: '⚡', soon: true },
  { id: 'reproductive', name: 'Reproductive', icon: '🧬', soon: true },
];

function visibleModules(profile) {
  if (!profile) return [];
  const pkg = String(profile.package || 'BUNDLE').toLowerCase();
  const ids = Array.isArray(profile.visibleModules) ? profile.visibleModules : pkg.split('+');
  return moduleCatalog.filter(item =>
    ids.includes(item.id) || (!Array.isArray(profile.visibleModules) && pkg === 'bundle'));
}

function canStudyModule(profile, id) {
  return visibleModules(profile).some(item => item.id === id && !item.soon);
}
