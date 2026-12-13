const studentScreens = [];
let navigationRevision = 0;

function rememberScreen(key, render, timed = false) {
  const previous = studentScreens.at(-1);
  if (previous?.key === key) return;
  if (previous) previous.scroll = document.getElementById('main-workspace').scrollTop;
  studentScreens.push({key, render, timed, scroll: 0});
  history.pushState({medbankLevel: studentScreens.length}, '');
  document.getElementById('main-workspace').scrollTop = 0;
}

function closeStudentOverlay() {
  const dialog = document.querySelector('dialog[open]');
  if (dialog) { dialog.close(); return true; }
  const overlays = [
    ['pdf-tool-manager-modal', 'closePdfToolManager'], ['pdf-thumbnails-modal', 'closePdfThumbnailsModal'],
    ['pdf-viewer-studio', 'closePdfViewerStudio'], ['coming-soon-book-modal', 'closeComingSoonBookModal'],
    ['dept-books-browser-modal', 'closeDeptBooksPdfModal'], ['qnotes-modal', 'closeQuestionNotesModal'],
    ['study-modes-modal', 'closeStudyModesModal'], ['whats-new-modal', 'closeWhatsNewModal']
  ];
  for (const [id, close] of overlays) {
    if (document.getElementById(id)?.getClientRects().length && typeof window[close] === 'function') {
      window[close](); return true;
    }
  }
  return false;
}

function studentBack() { history.back(); }

window.addEventListener('popstate', async () => {
  if (!studentScreens.length || !PLATFORM_UNLOCKED) return;
  const current = studentScreens.at(-1);
  if (closeStudentOverlay() || studentScreens.length === 1 ||
      (current.timed && EXAM_TIMER && !confirm('تخرج من الامتحان وترجع للقائمة؟'))) {
    history.pushState({medbankLevel: studentScreens.length}, '');
    return;
  }
  if (current.key === 'session') {
    clearInterval(EXAM_TIMER);
    EXAM_TIMER = null;
    ACTIVE_QUESTIONS_LIST = [];
    document.getElementById('q-nav-bar').style.display = 'none';
  }
  const level = history.state?.medbankLevel || 1;
  studentScreens.length = Math.max(1, Math.min(level, studentScreens.length - 1));
  const parent = studentScreens.at(-1);
  await parent.render();
  document.getElementById('main-workspace').scrollTop = parent.scroll;
});

function renderModuleMenu(ws) {
  const visible = visibleModules(currentUserDoc);
  const ready = visible.filter(item => !item.soon);
  const upcoming = visible.filter(item => item.soon);
  ws.innerHTML = `<section class="student-menu">
    <h1>موديولاتي</h1>
    <div class="student-options">${ready.map(item => `
      <button type="button" onclick="switchModule('${item.id}')">
        <span aria-hidden="true">${item.icon}</span><span dir="ltr">${item.name}</span><i>‹</i>
      </button>`).join('')}</div>
    ${upcoming.length ? `<h2 class="semester-heading">الترم الرابع</h2>
      <div class="semester-grid">${upcoming.map(item => `
        <div class="semester-card" dir="ltr"><span aria-hidden="true">${item.icon}</span>
          <strong>${item.name}</strong><small>Soon</small>
        </div>`).join('')}</div>` : ''}
    ${visible.length ? '' : '<p>لسه مفيش موديولات متاحة لحسابك.</p>'}
    <footer><a href="https://t.me/DRHERO000" target="_blank" rel="noopener noreferrer">تواصل معنا</a>
      <button type="button" onclick="signOut()">تسجيل الخروج</button></footer>
  </section>`;
}

function renderStudentMenu(ws, modules) {
  if (modules) return renderModuleMenu(ws);
  const moduleName = ACTIVE_MODULE === 'cvs' ? 'القلب والأوعية الدموية' : 'الكُلى';
  const options = [
    ['امتحانات السنين السابقة', '📝', "openExamDirectory('exams')"],
    ['أسئلة كل محاضرة', '🎓', "navigateView('subjects')"],
    ['أسئلة كتب الأقسام', '📚', "navigateView('dept')"],
    ['تجميعات الدكاترة', '🗂️', "openExamDirectory('doctors')"],
    ['كتب الأقسام PDF', '📖', 'openDeptBooksPdfModal()'],
    ['الأسئلة المقالية والحالات', '🩺', "navigateView('written')"],
    ['امتحان مخصص', '⚙️', "navigateView('custom_exam')"],
    ['المفضلة', '⭐', "navigateView('bookmarks')"],
    ['مراجعة الأخطاء', '🔎', "navigateView('mistakes')"],
    ['إحصائياتي', '📊', "navigateView('stats')"]
  ];
  ws.innerHTML = '<section class="student-menu"><h1>' + (modules ? 'اختار الموديول' : moduleName) + '</h1><div class="student-options">' +
    options.map(([label, icon, action]) => '<button onclick="' + action + '"><span class="menu-symbol" aria-hidden="true">' + icon + '</span><span' + (modules ? ' lang="en" dir="ltr"' : '') + '>' + label + '</span>'  + '<i aria-hidden="true">‹</i></button>').join('') +
    '</div>' + (modules ? '' : '<footer><a href="/apps.html"><span aria-hidden="true">🔗</span> تطبيقات المنصة</a><button onclick="signOut()">تسجيل الخروج</button></footer>') + '</section>';
}

function openExamDirectory(tab) {
  CURRENT_EXAM_TAB = tab;
  CURRENT_YEAR_FILTER = 'ALL';
  navigateView('exams');
}

function addStudentBack(ws) {
  const back = document.createElement('button');
  back.className = 'student-back';
  back.textContent = '→ رجوع';
  back.onclick = studentBack;
  ws.prepend(back);
}
