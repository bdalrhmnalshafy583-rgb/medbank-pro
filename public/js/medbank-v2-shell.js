/* MedBank Pro 2.0 — Responsive Shell & Full Working Views
 * Reuses existing MedBank Pro Question Bank, Exams, Written/Cases, PDF Reader,
 * AI Tutor, Auth & Subscription logic. ZERO alert('Coming Soon') stubs!
 */
(function () {
  'use strict';

  const C = () => window.MB2Core;

  const NAV_ITEMS = [
    { id: 'Dashboard', icon: '⌂', en: 'Dashboard', ar: 'لوحة القيادة', tag: 'Home' },
    { id: 'Question Bank', icon: '▤', en: 'Question Bank', ar: 'بنك الأسئلة', tag: 'Live' },
    { id: 'Exam Simulator', icon: '◷', en: 'Exam Simulator', ar: 'محاكاة الامتحان', tag: 'Live' },
    { id: 'Learning Hub', icon: '▷', en: 'Learning Hub', ar: 'مركز المحاضرات', tag: 'Live' },
    { id: 'MedBank AI', icon: '✦', en: 'MedBank AI', ar: 'المساعد الذكي', tag: 'Live' },
    { id: 'Focus Mode', icon: '◴', en: 'Focus Mode', ar: 'مؤقت المذاكرة', tag: 'Live' },
    { id: 'Study Planner', icon: '▦', en: 'Study Planner', ar: 'خطة المذاكرة', tag: 'Live' },
    { id: 'My Workspace', icon: '▱', en: 'My Workspace', ar: 'مساحتي الخاصة', tag: 'Live' },
    { id: 'PDF Reader', icon: '▧', en: 'PDF Reader', ar: 'قارئ الملفات', tag: 'Live' },
    { id: 'Personal Notes', icon: '≡', en: 'Personal Notes', ar: 'الملاحظات', tag: 'Live' },
    { id: 'Flashcards', icon: '▣', en: 'Flashcards', ar: 'بطاقات SM-2', tag: 'Live' },
    { id: 'Practical & Oral', icon: '⚕', en: 'Practical & Oral', ar: 'العملي والشفوي', tag: 'Live' },
    { id: 'Analytics', icon: '▥', en: 'Analytics', ar: 'التحليلات', tag: 'Live' },
    { id: 'Study Rooms', icon: '♧', en: 'Study Rooms', ar: 'غرف المذاكرة', tag: 'Live' },
    { id: 'Challenges', icon: '🏆', en: 'Challenges', ar: 'التحديات', tag: 'Live' },
    { id: 'Subscription', icon: '♙', en: 'Subscription', ar: 'الاشتراك والأكواد', tag: 'Live' },
    { id: 'Settings', icon: '⚙', en: 'Settings', ar: 'الإعدادات', tag: 'Live' }
  ];

  let activeView = 'Dashboard';
  let timerInterval = null;
  let activeDeckId = null;
  let studyCardIndex = 0;
  let studyFlipped = false;
  let activeNoteId = null;
  let stopRooms = null;
  let searchTimer;
  let accountId;
  function disposeView() {
    stopRooms?.();
    stopRooms = null;
    clearTimeout(searchTimer);
  }

  function sessionChanged(id) {
    if (id === accountId) return;
    disposeView();
    accountId = id;
    restoredId = null;
    activeDeckId = activeNoteId = null;
    studyFlipped = false;
    studyCardIndex = 0;
    searchQuery = '';
    document.getElementById('mb2-shell')?.remove();
    document.getElementById('mb2-fab-home')?.remove();
    clearInterval(timerInterval);
  }

  let restoredId;
  function syncWarning() {
    if (accountId) toast(t('المزامنة متوقفة مؤقتًا. هنحاول لما الاتصال يرجع.', 'Sync paused. Will retry on reconnect.'));
  }
  window.addEventListener('study-sync-pending', syncWarning);
  window.addEventListener('online', () => {
    if (accountId) C().syncPending().catch(syncWarning);
  });


  function action(fn) {
    return async function () {
      const button = this;
      if (button.disabled || !button.isConnected) return;
      button.disabled = true;
      try {
        await fn();
      } catch (error) {
        if (button.isConnected) toast(/changed/.test(error.message)
          ? t('اتعدّلت من جهاز تاني. انسخ تغييراتك وافتحها من جديد.', 'Changed elsewhere. Copy your edits and reopen.')
          : t('العملية ما تمّتش. راجع الاتصال والصلاحيات وحاول تاني.', 'Action failed. Check connectivity and permissions, then retry.'));
      } finally {
        button.disabled = false;
      }
    };
  }
  let searchQuery = '';

  function label(item) {
    const lang = C().getPrefs().lang;
    return lang === 'ar' ? item.ar : item.en;
  }

  function t(ar, en) {
    return C().getPrefs().lang === 'ar' ? ar : en;
  }

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'mb2-toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function ensureShellMounted() {
    if (document.getElementById('mb2-shell')) return;
    const shell = document.createElement('div');
    shell.id = 'mb2-shell';
    shell.innerHTML = `
      <aside class="mb2-sidebar" id="mb2-sidebar">
        <div class="mb2-brand">
          <span>◆</span>
          <div class="mb2-brand-text">MedBank <span>Pro</span><small>MEDICAL WORKSPACE 2.0</small></div>
        </div>
        <nav class="mb2-nav" id="mb2-nav"></nav>
      </aside>
      <div class="mb2-main-wrap">
        <header class="mb2-topbar">
          <button type="button" class="mb2-icon-btn" id="mb2-collapse-btn" title="Toggle sidebar">☰</button>
          <div class="mb2-topbar-title" id="mb2-topbar-title">MedBank Pro</div>
          <button type="button" class="mb2-icon-btn" id="mb2-apps" title="Apps" aria-label="Apps">⇩</button>
          <button type="button" class="mb2-icon-btn" id="mb2-search-btn" title="Search">🔍</button>
          <button type="button" class="mb2-icon-btn" id="mb2-notif-btn" title="Notifications">🔔</button>
          <button type="button" class="mb2-icon-btn" id="mb2-lang-btn" title="Language">EN/AR</button>
          <button type="button" class="mb2-icon-btn" id="mb2-theme-btn" title="Theme">◐</button>
        </header>
        <main class="mb2-content" id="mb2-content"></main>
      </div>
      <nav class="mb2-bottom-nav" id="mb2-bottom-nav"></nav>
    `;
    document.body.appendChild(shell);

    // Floating return-to-dashboard pill when viewing legacy Question Bank / Exam views
    const fab = document.createElement('button');
    fab.id = 'mb2-fab-home';
    fab.className = 'mb2-fab-home';
    fab.type = 'button';
    fab.innerHTML = '⌂ <span id="mb2-fab-label">Dashboard</span>';
    fab.onclick = () => openShell('Dashboard');
    document.body.appendChild(fab);

    document.getElementById('mb2-collapse-btn').onclick = () => {
      const sb = document.getElementById('mb2-sidebar');
      if (matchMedia('(max-width: 720px)').matches) {
        sb.classList.toggle('mobile-open');
        return;
      }
      sb.classList.toggle('collapsed');
      C().savePrefs({ sidebarCollapsed: sb.classList.contains('collapsed') });
    };
    document.getElementById('mb2-theme-btn').onclick = () => {
      const next = C().getPrefs().theme === 'dark' ? 'light' : 'dark';
      C().savePrefs({ theme: next });
      applyThemeAndLang();
    };
    document.getElementById('mb2-lang-btn').onclick = () => {
      const next = C().getPrefs().lang === 'ar' ? 'en' : 'ar';
      C().savePrefs({ lang: next });
      applyThemeAndLang();
      render();
    };
    document.getElementById('mb2-apps').onclick = () => window.open('/apps.html','_blank','noopener');
    document.getElementById('mb2-search-btn').onclick = () => openShell('Search');
    document.getElementById('mb2-notif-btn').onclick = () => openShell('Notifications');

    applyThemeAndLang();
    startTimerTickLoop();
  }

  function applyThemeAndLang() {
    const prefs = C().getPrefs();
    const shell = document.getElementById('mb2-shell');
    if (!shell) return;
    document.body.classList.toggle('light-mode', prefs.theme === 'light');
    document.documentElement.classList.toggle('light-mode', prefs.theme === 'light');
    try { localStorage.setItem('medbank_theme',prefs.theme); } catch {}
    shell.classList.toggle('mb2-light', prefs.theme === 'light');
    shell.setAttribute('dir', prefs.lang === 'ar' ? 'rtl' : 'ltr');
    const sb = document.getElementById('mb2-sidebar');
    if (sb) sb.classList.toggle('collapsed', !!prefs.sidebarCollapsed);
    const fabLbl = document.getElementById('mb2-fab-label');
    if (fabLbl) fabLbl.textContent = prefs.lang === 'ar' ? 'لوحة القيادة' : 'Dashboard';
  }

  function openLegacyView(viewName, moduleId) {
    if (!libraryAccess()) return openShell('Subscription');
    disposeView();
    const shell = document.getElementById('mb2-shell');
    if (shell) shell.classList.remove('mb2-open');
    const fab = document.getElementById('mb2-fab-home');
    if (fab) fab.classList.add('visible');
    if (typeof rememberScreen === 'function') {
      const origin = activeView === 'Question Bank' ? 'Dashboard' : activeView;
      studentScreens.length = 0;
      rememberScreen('study-hub', () => openShell(origin));
    }
    const dash = document.getElementById('dashboard-section');
    if (dash) dash.style.display = 'none';
    if (moduleId) return window.switchModule(moduleId, viewName);
    if (typeof window.navigateView === 'function') {
      window.navigateView(viewName);
    }
  }

  function openShell(viewName = 'Dashboard') {
    if (typeof EXAM_TIMER !== 'undefined' && EXAM_TIMER && !document.getElementById('mb2-shell')?.classList.contains('mb2-open')) {
      if (!confirm(t('تنهي الامتحان وتخرج من غير حفظ النتيجة؟','Exit the exam without saving a score?'))) return;
      clearInterval(EXAM_TIMER);
      EXAM_TIMER = null;
    }
    ensureShellMounted();
    if (accountId && restoredId !== accountId) {
      const id = accountId;
      restoredId = id;
      C().restoreStudyState().then(() => {
        if (accountId !== id) return;
        applyThemeAndLang();
        if (activeView === 'Dashboard' && document.getElementById('mb2-shell')?.classList.contains('mb2-open')) render();
      }).catch(() => {
        if (id === accountId) { restoredId = null; syncWarning(); }
      });
    }
    activeView = viewName;
    const shell = document.getElementById('mb2-shell');
    shell.classList.add('mb2-open');
    applyThemeAndLang();
    const fab = document.getElementById('mb2-fab-home');
    if (fab) fab.classList.remove('visible');
    render();
  }

  function closeShellToLegacy(viewName = 'modules') {
    openLegacyView(viewName);
  }

  function renderNav() {
    const nav = document.getElementById('mb2-nav');
    if (nav) {
      nav.innerHTML = NAV_ITEMS.map(item => `
        <button type="button" class="mb2-nav-btn ${item.id === activeView ? 'active' : ''}" aria-label="${C().esc(label(item))}" data-view="${item.id}">
          <span class="mb2-nav-icon">${item.icon}</span>
          <span class="mb2-nav-label">${C().esc(label(item))}</span>
        </button>
      `).join('');
      nav.querySelectorAll('[data-view]').forEach(btn => {
        btn.onclick = () => { activeView = btn.dataset.view; render(); };
      });
    }

    const bottom = document.getElementById('mb2-bottom-nav');
    if (bottom) {
      const picks = ['Dashboard', 'Question Bank', 'MedBank AI', 'Focus Mode', 'My Workspace'];
      bottom.innerHTML = picks.map(id => {
        const it = NAV_ITEMS.find(x => x.id === id);
        return `<button type="button" class="${id === activeView ? 'active' : ''}" data-view="${id}">
          <span style="font-size:17px">${it.icon}</span>
          <span>${C().esc(label(it).split(' ')[0])}</span>
        </button>`;
      }).join('');
      bottom.querySelectorAll('[data-view]').forEach(btn => {
        btn.onclick = () => { activeView = btn.dataset.view; render(); };
      });
    }

    const unread = C().getNotifications().filter(n => !n.read).length;
    const notifBtn = document.getElementById('mb2-notif-btn');
    if (notifBtn) notifBtn.textContent = unread ? `🔔 ${unread}` : '🔔';
  }

  async function renderDashboard(el) {
    const core = C();
    const prof = core.getProfile();
    const goal = Number(prof.dailyGoalMinutes) || 120;
    const today = core.getFocusSessions().filter(x=>x.day===core.todayKey()&&['focus','revision'].includes(x.mode)).reduce((n,x)=>n+Number(x.durationMinutes),0);
    const summary = Promise.all([core.getAnalytics(), core.getExams()]);
    const result = summary.catch(() => [null, []]);
    const userDoc = (typeof currentUserDoc !== 'undefined' && currentUserDoc) || {};
    const displayName = userDoc.displayName || prof.displayName || t('دكتور', 'Doctor');
    el.innerHTML = `
      <section class="mb2-hero">
        <div>
          <small>${libraryAccess()?t('مساحة عملك الطبية','YOUR MEDICAL WORKSPACE'):t('حساب مجاني · خطط وركّز وذاكر مع زملائك','Free account · Plan, focus and study together')}</small>
          <h1>${t('أهلاً يا', 'Welcome,')} ${core.esc(displayName)}!</h1>
          <p>${prof.university === 'Default University'
            ? t('اختار مادة أو ابدأ جلسة مذاكرة', 'Choose a subject or start a focus session')
            : [prof.university, prof.faculty, prof.academicYear, prof.semester].filter(Boolean).map(core.esc).join(' • ')}</p>
        </div>
        <div class="mb2-actions">
          <button type="button" class="mb2-btn ${libraryAccess()?'primary':''}" id="mb2-go-qbank">${libraryAccess()?t('افتح بنك الأسئلة ←', 'Open Question Bank →'):t('🔒 بنك الأسئلة والكتب','🔒 Question bank & books')}</button>
          <button type="button" class="mb2-btn ${libraryAccess()?'':'primary'}" id="mb2-go-focus">${t('ابدأ جلسة تركيز', 'Start Focus Mode')}</button>
          <a class="mb2-btn" href="/apps">${t('تنزيل التطبيقات','Get the apps')}</a>
        </div>
      </section>

      ${libraryAccess()?'<section class="mb2-day" id="mb2-week" aria-live="polite"></section>':''}
      <section class="mb2-day">
        <div>
          <strong>${t('هدف النهارده','Today’s goal')} · ${today} / ${goal} ${t('دقيقة','min')}</strong>
          <div class="mb2-progress"><div style="width:${Math.min(100,today*100/goal)}%"></div></div>
          <small>${today>=goal?t('حققت هدفك اليومي','Daily goal reached'):t('باقي '+(goal-today)+' دقيقة', (goal-today)+' minutes left')}</small>
        </div>
        <div class="mb2-actions">
          ${[5,6].map(h=>`<button class="mb2-btn" data-plan="${h}">${t('خطة '+h+' ساعات',h+'h plan')}</button>`).join('')}
          <button class="mb2-btn primary" data-go="Study Rooms">${t('غرف المذاكرة','Study rooms')}</button>
        </div>
      </section>
      <h2 class="mb2-section-title">${t('أدوات المذاكرة', 'Your study tools')}</h2>
      <div class="mb2-grid">
        ${NAV_ITEMS.filter(x => x.id !== 'Dashboard').map(item => `
          <button type="button" class="mb2-tile" data-go="${item.id}">
            <span class="icon">${item.icon}</span>
            <b>${core.esc(label(item))}</b>
            <small>${core.esc(t(item.en,item.ar))}</small>
            <span class="mb2-tag">${!libraryAccess()&&['Question Bank','Learning Hub','MedBank AI','PDF Reader'].includes(item.id)?t('🔒 للمشتركين','🔒 Subscribers'):t('فتح الأداة ←', 'Open →')}</span>
          </button>`).join('')}
      </div>
      <div id="mb2-progress-summary" aria-live="polite"></div>
    `;

    const weekly=el.querySelector('#mb2-week');
    if(weekly)core.getResults().then(rows=>{
      const now=Date.now(), target=Math.max(1,Number(prof.weeklyQuestionsGoal)||100);
      const count=rows.filter(row=>/^(cvs|renal)$/i.test(row.moduleId)&&row.completedAt>=now-7*86400000&&row.completedAt<=now)
        .reduce((sum,row)=>sum+Math.max(0,Number(row.total)||0),0);
      weekly.innerHTML=`<div><strong>${t('أسئلة الامتحانات المكتملة خلال آخر ٧ أيام','Completed exam questions in the last 7 days')} · ${count} / ${target}</strong>
      <div class="mb2-progress"><div style="width:${Math.min(100,count*100/target)}%"></div></div></div>`;
    }).catch(()=>weekly.textContent=t('تعذّر تحميل نتائج الأسبوع','Weekly results unavailable'));
    el.querySelector('#mb2-go-qbank').onclick = () => openShell('Question Bank');
    el.querySelector('#mb2-go-focus').onclick = () => { activeView = 'Focus Mode'; render(); };
    el.onclick = event => {
      const plan = event.target.closest('[data-plan]');
      if (plan) {
        openShell('Focus Mode');
        const preset = document.querySelector('[data-hours="'+plan.dataset.plan+'"]');
        preset?.click();
        preset?.scrollIntoView({block:'center'});
        return;
      }
      const target = event.target.closest('[data-go]');
      if (target) openShell(target.dataset.go);
    };
    const [a, exams] = await result;
    if (!el.isConnected) return;
    const nextExam = exams.find(e => e.date >= core.todayKey());
    const daysToExam = nextExam ? Math.ceil((Date.parse(nextExam.date) - Date.parse(core.todayKey())) / 86400000) : null;
    const todayTasks = a?.todayTasks || [];
    const pctGoal = Math.min(100, Math.round(((a?.todayMinutes || 0) / Math.max(1, prof.dailyGoalMinutes || 120)) * 100));

    el.querySelector('#mb2-progress-summary').innerHTML = `${a ? `      <div class="mb2-kpi-row">
        <div class="mb2-kpi">
          <small>${t('مذاكرة اليوم', 'Today Focus')}</small>
          <strong>${a.todayMinutes}m</strong>
          <span>${pctGoal}% ${t('من هدفك اليومي', 'of daily goal')} (${Number(prof.dailyGoalMinutes) || 120}m)</span>
        </div>
        <div class="mb2-kpi">
          <small>${t('سلسلة المذاكرة', 'Study Streak')}</small>
          <strong>${a.streak} ${t('يوم', 'd')}</strong>
          <span>${a.weekMinutes} / ${7*goal} ${t('دقيقة في آخر ٧ أيام', 'min over 7 days')}</span>
        </div>
        <div class="mb2-kpi">
          <small>${t('البطاقات المستحقة', 'Due Flashcards')}</small>
          <strong>${a.dueCards}</strong>
          <span>${a.totalCards} ${t('إجمالي البطاقات', 'total cards')}</span>
        </div>
        <div class="mb2-kpi">
          <small>${t('الامتحان القادم', 'Next Exam')}</small>
          <strong>${daysToExam !== null ? `${daysToExam}d` : '—'}</strong>
          <span>${nextExam ? core.esc(nextExam.title) : t('أضف موعد امتحان من الخطة', 'Add date in Study Planner')}</span>
        </div>
      </div>

      <div class="mb2-grid-2">
        <div class="mb2-panel">
          <h3><span>${t('مهام اليوم', "Today's Tasks")}</span><button type="button" class="mb2-btn sm" data-go="Study Planner">${t('إدارة الخطة', 'Open Planner')}</button></h3>
          ${todayTasks.length ? `<div class="mb2-list">${todayTasks.slice(0, 4).map(tk => `
            <div class="mb2-item">
              <div class="mb2-item-info"><b>${core.esc(tk.title)}</b><small>${core.esc(tk.subject)} • ${Number(tk.durationMinutes)}m • ${core.esc(tk.dueDate)}</small></div>
              <span class="mb2-badge ${tk.priority === 'high' ? 'danger' : ''}">${core.esc(tk.priority)}</span>
            </div>`).join('')}</div>`
            : `<div class="mb2-empty">${t('لا توجد مهام مستحقة اليوم. أضف أول مهمة من خطة المذاكرة.', 'No tasks due today. Add a task in Study Planner.')}</div>`}
        </div>
        <div class="mb2-panel">
          <h3><span>${t('آخر الأداء الحقيقي', 'Real Progress Snapshot')}</span><button type="button" class="mb2-btn sm" data-go="Analytics">${t('التفاصيل', 'Analytics')}</button></h3>
          <div class="mb2-list">
            <div class="mb2-item"><div class="mb2-item-info"><b>${t('دقة حل الأسئلة', 'Question Accuracy')}</b><small>${a.qAnswered > 0 ? `${a.qCorrect}/${a.qAnswered}` : t('لم يتم تسجيل محاولات محلياً بعد', 'No local attempts recorded yet')}</small></div><strong>${a.accuracy !== null ? `${a.accuracy}%` : '—'}</strong></div>
            <div class="mb2-item"><div class="mb2-item-info"><b>${t('ملاحظاتك الشخصية', 'Personal Notes')}</b><small>${t('مرتبطة بحسابك', 'Linked to your account')}</small></div><strong>${a.notesCount}</strong></div>
            <div class="mb2-item"><div class="mb2-item-info"><b>${t('المهام المكتملة', 'Completed Tasks')}</b><small>${a.openTasks} ${t('مفتوحة', 'open')} • ${a.overdueTasks} ${t('متأخرة', 'overdue')}</small></div><strong>${a.completedTasks}</strong></div>
          </div>
        </div>
      </div>

` : `<p role="status">${t('بيانات التقدم غير متاحة مؤقتًا. تقدر تفتح أدواتك من فوق.', 'Progress temporarily unavailable. Your tools are still accessible.')}</p>`}`;
  }

  function showPlayer() {
    disposeView();
    document.getElementById('mb2-shell').classList.remove('mb2-open');
    document.getElementById('mb2-fab-home').classList.add('visible');
    document.body.classList.toggle('light-mode', C().getPrefs().theme === 'light');
  }

  const libraryAccess = () => !!window.hasStudyLibrary?.();
  function renderPaywall(el) {
    const device=window.studyAccessReason==='device';
    el.innerHTML=`<section class="mb2-panel">
      <h2>${device?t('الجهاز غير مسجّل للاشتراك','Device limit reached'):t('للمشتركين فقط · 75 جنيه للموديول','Subscribers only · EGP 75 per module')}</h2>
      <p>${t('الاشتراك يشمل بنك الأسئلة وكتب الموديول ومركز المحاضرات والمساعد الذكي. أدوات التنظيم والتركيز والغرف مجانية.','Subscription includes the question bank, module books, lecture hub and AI tutor. Planning, focus and rooms are free.')}</p>
      ${device?'<p>'+t('تواصل مع الدعم لتغيير الجهاز المسجّل.','Contact support to change your registered device.')+'</p>':
        `<label class="mb2-label" for="mb2-activation">${t('كود الاشتراك','Activation code')}</label><input class="mb2-field" id="mb2-activation" maxlength="80" dir="ltr"><button id="mb2-redeem" class="mb2-btn primary">${t('تفعيل','Activate')}</button>`}
      <div class="mb2-actions"><a class="mb2-btn" href="https://t.me/DRHERO000" target="_blank" rel="noopener">${t('الاشتراك والدعم','Subscription support')}</a>
      <button class="mb2-btn" id="mb2-free-home">${t('ارجع للأدوات المجانية','Back to free tools')}</button></div>
    </section>`;
    const btn=el.querySelector('#mb2-redeem');
    if(btn)btn.onclick=()=>window.redeemCode('mb2-activation',btn);
    el.querySelector('#mb2-free-home').onclick=()=>openShell('Dashboard');
  }
  function renderQuestionBankHub(el, mode = 'practice', preferred = '') {
    if (!libraryAccess()) return mode==='exam'?renderCardExam(el):renderPaywall(el);
    const core = C();
    const mods = window.studyModules?.() || [];
    const timed = mode === 'exam', tutor = mode === 'tutor', written = mode === 'written';
    const title = timed ? t('محاكاة الامتحان','Exam Simulator') : tutor ? t('اسأل عن سؤال','Question Tutor')
      : written ? t('المقالي والحالات','Written questions & cases') : t('اختار أسئلتك','Choose your questions');
    const field = (id, label) => `<label class="mb2-label">${label}<select id="mb2-${id}" class="mb2-select"></select></label>`;
    el.innerHTML = `<section class="mb2-hero"><div><small>MEDBANK PRO · ${timed ? 'EXAM' : tutor ? 'AI' : 'QUESTION BANK'}</small>
      <h1>${title}</h1><p>${timed ? t('٩٠ ثانية لكل سؤال. النتيجة بتتحفظ في التحليلات.','90 seconds per question. Results appear in Analytics.')
        : tutor ? t('اختار سؤالًا لفتح المحادثة. راجع الشرح مع مرجع المقرر.','Select a question to discuss it. Check explanations against course references.')
        : t('اختار من المحتوى المتاح لاشتراكك.','Practice with the content available to your account.')}</p></div></section>
      <div class="mb2-grid-2"><section class="mb2-panel">
      <h3>${t('المحتوى الدراسي','Course selection')}</h3>
      ${field('module',t('الموديول','Module'))}
      <div id="mb2-load" aria-live="polite"></div>
      <div id="mb2-filters" hidden>
        ${field('subject',t('المادة','Subject'))}
        ${field('lecture',t('المحاضرة','Lecture'))}
        ${field('type',t('نوع الأسئلة','Question type'))}
        ${field('source',t('المصدر','Source'))}
        <label class="mb2-label">${t('بحث في الأسئلة','Search questions')}<input type="search" class="mb2-field" id="mb2-find"></label>
        <label class="mb2-label">${t('عدد الأسئلة','Question count')}<input class="mb2-field" type="number" value="${tutor ? 1 : 20}" min="1" max="200" id="mb2-limit"></label>
        <p id="mb2-count" role="status"></p>
        <button class="mb2-btn primary" id="mb2-start">${timed ? t('ابدأ الامتحان','Start exam') : tutor ? t('افتح الشرح الذكي','Open tutor') : t('ابدأ التدريب','Start practice')}</button>
      </div></section><div><section class="mb2-panel">
      <h3>${t('وصول سريع','Quick access')}</h3>
      <div class="mb2-actions" id="mb2-links"></div></section>
      <section class="mb2-panel"><h3>${t('معاينة الأسئلة','Question preview')}</h3>
      <div id="mb2-preview" class="mb2-list"></div></section></div></div>`;
    const get = name => el.querySelector('#mb2-' + name);
    const choices = (name, options) => get(name).replaceChildren(...options.map(([id, text]) => new Option(text, id)));
    if (!mods.length) {
      get('load').textContent = t('لا توجد موديولات متاحة لهذا الحساب.','No modules available for this account.');
      return;
    }
    choices('module', mods.map(m => [m.id, m.name]));
    if (mods.some(m=>m.id===preferred)) get('module').value = preferred;
    const shortcuts = [['exams','امتحانات سابقة','Past exams'],['subjects','كل المحاضرات','Lectures'],['dept','أسئلة القسم','Department questions'],
      ['bookmarks','المفضلة','Bookmarks'],['mistakes','مراجعة الأخطاء','Mistakes'],['custom_exam','امتحان مخصص','Custom exam']];
    for(const [view, ar, en] of shortcuts){
      const b = document.createElement('button');
      b.className='mb2-btn sm'; b.textContent=t(ar,en);
      b.onclick=()=>openLegacyView(view, get('module').value);
      get('links').append(b);
    }
    let seq = 0;
    async function load() {
      const revision = ++seq, id = get('module').value;
      get('filters').hidden = true;
      get('preview').replaceChildren();
      StudyBank.status(get('load'));
      let bank;
      try { bank = await window.readStudyBank(id); }
      catch (error) {
        if (revision === seq && el.isConnected) StudyBank.status(get('load'), error, load);
        return;
      }
      if (!el.isConnected || revision !== seq) return;
      get('load').replaceChildren();
      const mcqs = written ? [] : bank.questions.filter(q => Array.isArray(q.options) && q.options.length && Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.options.length);
      const rows = [...mcqs.map(q=>({q, kind:'mcq'})), ...(timed || tutor ? [] : bank.written.map(q=>({q, kind:'written'})))];
      if(!rows.length) {
        get('load').textContent=t('مفيش أسئلة من النوع ده في الموديول ده.','No items of this type in this module.');
        return;
      }
      get('filters').hidden=false;
      const distinct = (list,key) => [...new Set(list.map(({q})=>q[key]).filter(Boolean))];
      const tree = bank.tree || {};
      choices('subject',[['',t('كل المواد','All subjects')], ...distinct(rows,'subject').map(key=>[key,tree[key]?.name || key])]);
      choices('type',written ? [['written',t('مقالي وحالات','Written')]] : timed || tutor ? [['mcq','MCQ']] :
        [['',t('كل الأنواع','All types')],['mcq','MCQ'],['written',t('مقالي وحالات','Written')]]);
      const subjectRows = () => rows.filter(({q})=>!get('subject').value || q.subject===get('subject').value);
      const lectureRows = () => subjectRows().filter(({q,kind})=>
        (!get('lecture').value || q.lectureId === get('lecture').value) && (!get('type').value || kind===get('type').value));
      const source = q => String(q.examName || q.source || '');
      function lectures() {
        const labels = new Map();
        for (const {q} of subjectRows()) {
          if (!q.lectureId || labels.has(q.lectureId)) continue;
          const entry=tree[q.subject]?.lectures?.find(l=>l.id===q.lectureId);
          labels.set(q.lectureId,entry?.title || q.lectureTitle || q.lectureId);
        }
        choices('lecture',[['',t('كل المحاضرات','All lectures')], ...labels]);
        sources();
      }
      function sources() {
        const names = new Set(lectureRows().map(({q})=>source(q)).filter(Boolean));
        choices('source',[['',t('كل المصادر','All sources')], ...[...names].map(n=>[n,n])]);
        update();
      }
      function start(selected) {
        if (!selected.length || !el.isConnected || revision !== seq) return;
        const selection = { questions:selected.filter(r=>r.kind==='mcq').map(r=>r.q),
          written:selected.filter(r=>r.kind==='written').map(r=>r.q),
          title:get('module').selectedOptions[0].text+' · '+get('subject').selectedOptions[0].text, timed, tutor };
        window.startStudySelection(id,selection,activeView);
        showPlayer();
      }
      function update() {
        const term = get('find').value.toLowerCase().trim();
        const list = lectureRows().filter(({q})=>(!get('source').value || source(q)===get('source').value)
          && String(q.q || q.title || '').toLowerCase().includes(term));
        const count = Math.min(list.length,Math.max(1,Math.min(200,Math.floor(Number(get('limit').value)||1))));
        get('count').textContent = t('المتاح '+list.length+' · الجلسة '+count, list.length+' available · '+count+' selected');
        get('start').disabled=!count;
        get('start').onclick=()=>start(list.slice(0,count));
        get('preview').replaceChildren();
        for (const row of (timed ? [] : list.slice(0,5))) {
          const b=document.createElement('button');
          b.className='mb2-item mb2-preview-question';
          b.dir='auto'; b.textContent=String(row.q.q || row.q.title || '').slice(0,150);
          b.onclick=()=>start([row]);
          get('preview').append(b);
        }
        if (timed) get('preview').textContent = t('الأسئلة هتظهر بعد بدء الامتحان. المدة بالدقائق: ','Questions appear after you start. Minutes: ')+(count*1.5);
        else if (!count) get('preview').textContent=t('جرّب تغيير الفلاتر.','Try changing your filters.');
      }
      get('subject').onchange=lectures;
      get('lecture').onchange=get('type').onchange=sources;
      get('find').oninput=get('limit').oninput=get('source').onchange=update;
      lectures();
    }
    get('module').onchange=load;
    return load();
  }

  function renderBooks(el) {
    if (!libraryAccess()) return renderPaywall(el);
    const modules=window.studyModules?.() || [];
    const books=modules.flatMap(m=>(window.DEPT_BOOKS_PDF_CATALOG?.[m.id] || []).map(book=>({...book,module:m})));
    el.innerHTML=`<section class="mb2-hero"><div><small>PDF READER</small>
      <h1>${t('مكتبة كتب الأقسام','Department library')}</h1>
      <p>${books.length} ${t('كتاب متاح لحسابك','books available')}</p></div></section>
      <input type="search" class="mb2-field" placeholder="${t('ابحث باسم الكتاب أو المادة','Search by book or subject')}">
      <div class="mb2-grid"></div>`;
    const input=el.querySelector('input'), grid=el.querySelector('.mb2-grid');
    input.oninput=()=>{
      grid.replaceChildren();
      for(const book of books.filter(b=>(b.title+' '+b.subject+' '+b.module.name).toLowerCase().includes(input.value.trim().toLowerCase()))){
        const button=document.createElement('button');
        button.className='mb2-tile';
        button.innerHTML=`<span class="mb2-badge">${C().esc(book.module.name)} · PDF</span><b>${C().esc(book.title)}</b>
          <small>${t('فتح في القارئ','Open reader')}</small>`;
        button.onclick=()=>window.openPdfViewerStudio(book.id,book.title,book.url);
        grid.append(button);
      }
      if(!grid.childElementCount) grid.textContent=t('لا توجد كتب مطابقة','No matching books');
    };
    input.oninput();
  }

  function renderLearningHub(el) {
    if (!libraryAccess()) return renderPaywall(el);
    const core = C();
    const mods = window.studyModules?.() || [];
    el.innerHTML = `
      <section class="mb2-hero">
        <div>
          <small>${t('مركز المحاضرات والموارد', 'LEARNING HUB')}</small>
          <h1>${t('المحاضرات والملفات والأسئلة المرتبطة', 'Lectures, PDFs & Linked Questions')}</h1>
          <p>${t('كل الموديولات المتاحة لحسابك، مع روابط مباشرة للـ PDF والأسئلة والملاحظات.', 'All authorized modules with direct links to PDFs, questions, and notes.')}</p>
        </div>
        <div class="mb2-actions">
          <button type="button" class="mb2-btn primary" id="mb2-lh-open">${t('فتح مكتبة الموديولات', 'Open Modules Library')}</button>
          <button type="button" class="mb2-btn" id="mb2-lh-notes">${t('ملاحظاتي', 'My Notes')}</button>
        </div>
      </section>
      <div class="mb2-grid">
        ${mods.length ? mods.map(m => `
          <div class="mb2-panel">
            <h3><span>${core.esc(m.icon || '📚')} ${core.esc(m.name)}</span><span class="mb2-badge">${core.esc(m.id.toUpperCase())}</span></h3>
            <p style="color:var(--mb2-muted);font-size:13px;margin:0 0 12px;">
              ${m.books} ${t('كتاب قسم','department books')}
            </p>
            <div class="mb2-actions">
              <button class="mb2-btn primary sm" data-switch="${core.esc(m.id)}" data-target="subjects">${t('الأسئلة', 'Questions')}</button>
              <button class="mb2-btn sm" data-switch="${core.esc(m.id)}" data-target="dept">${t('كتب القسم','Books')}</button>
              <button class="mb2-btn sm" data-switch="${core.esc(m.id)}" data-target="written">${t('حالات','Cases')}</button>
              <button class="mb2-btn sm" data-note="${core.esc(m.name)}">${t('+ ملاحظة', '+ Note')}</button>
            </div>
          </div>`).join('')
          : `<div class="mb2-empty">${t('سجّل الدخول وحمّل الموديول لعرض المحاضرات والملفات.', 'Open Question Bank to load authorized module content.')}</div>`}
      </div>
      <div class="mb2-panel">
        <h3>${t('مكتبة الفيديو', 'Lecture Video Library')}</h3>
        <div class="mb2-empty">${t('لا توجد روابط فيديو مضافة بعد من لوحة الإدارة. لا نعرض أي روابط غير مصرح بها.', 'No authorized video links have been configured by the administrator yet.')}</div>
      </div>
    `;
    el.querySelector('#mb2-lh-open').onclick = () => openShell('PDF Reader');
    el.querySelector('#mb2-lh-notes').onclick = () => { activeView = 'Personal Notes'; render(); };
    el.querySelectorAll('[data-switch]').forEach(btn => {
      btn.onclick = () => {
        if (btn.dataset.target === 'dept') return openShell('PDF Reader');
        renderQuestionBankHub(el,btn.dataset.target === 'written' ? 'written' : 'practice',btn.dataset.switch);
      };
    });
    el.querySelectorAll('[data-note]').forEach(btn => {
      btn.onclick = action(async () => {
        const n = await core.upsertNote({ title: `${btn.dataset.note} Notes`, body: '', folder: btn.dataset.note });
        activeNoteId = n.id;
        activeView = 'Personal Notes';
        render();
      });
    });
  }

  function renderPracticalCenter(el) {
    el.innerHTML = `
      <section class="mb2-hero">
        <div>
          <small>${t('العملي والشفوي', 'PRACTICAL & ORAL CENTER')}</small>
          <h1>${t('التحضير للعملي والحالات والـ OSPE', 'Practical, Spotters & Clinical Cases')}</h1>
          <p>${t('يعرض فقط المواد والأسئلة العملية/المقالية الفعلية الموجودة في قاعدة البيانات الحالية.', 'Displays only verified practical/written/case content from the current database.')}</p>
        </div>
        <div class="mb2-actions">
          <button type="button" class="mb2-btn primary" id="mb2-prac-written">${t('فتح الحالات والمقالي ←', 'Open Cases & Written →')}</button>
          <button type="button" class="mb2-btn" id="mb2-prac-focus">${t('مؤقت محطة عملي', 'Station Timer')}</button>
        </div>
      </section>
      <div class="mb2-grid">
        <div class="mb2-panel"><h3>${t('الحالات الإكلينيكية والمقالي', 'Clinical Cases & Written')}</h3><p style="color:var(--mb2-muted);font-size:13px">${t('استعراض الأسئلة المقالية والحالات مع الإجابات النموذجية المعتمدة.', 'Practice verified written questions and clinical cases.')}</p><button type="button" class="mb2-btn sm primary" id="mb2-prac-go1">${t('ابدأ التدريب', 'Start')}</button></div>
        <div class="mb2-panel"><h3>${t('بطاقات التعرف السريع (Spotter)', 'Spotter Flashcards')}</h3><p style="color:var(--mb2-muted);font-size:13px">${t('أنشئ بطاقات عملي Histology/Pathology/Anatomy وراجعها بتكرار متباعد SM-2.', 'Create spotter decks and review with SM-2.')}</p><button type="button" class="mb2-btn sm primary" id="mb2-prac-go2">${t('فتح البطاقات', 'Open Flashcards')}</button></div>
        <div class="mb2-panel"><h3>${t('قارئ الكتب والأطالس PDF', 'PDF Atlas & Books')}</h3><p style="color:var(--mb2-muted);font-size:13px">${t('الوصول إلى الكتب والملفات التعليمية المصرح بها لحسابك.', 'Open authorized books and PDFs.')}</p><button type="button" class="mb2-btn sm primary" id="mb2-prac-go3">${t('فتح الملفات', 'Open Books')}</button></div>
      </div>
    `;
    el.querySelector('#mb2-prac-written').onclick = () => openLegacyView('written');
    el.querySelector('#mb2-prac-go1').onclick = () => renderQuestionBankHub(el,'written');
    el.querySelector('#mb2-prac-go2').onclick = () => { activeView = 'Flashcards'; render(); };
    el.querySelector('#mb2-prac-go3').onclick = () => openShell('PDF Reader');
    el.querySelector('#mb2-prac-focus').onclick = () => { activeView = 'Focus Mode'; render(); };
  }

  async function renderCardExam(el) {
    const cards=(await C().getDecks()).flatMap(d=>d.cards);
    if(!el.isConnected)return;
    for(let i=cards.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [cards[i],cards[j]]=[cards[j],cards[i]];
    }
    const count=Math.min(10,cards.length);
    let i=0,score=0;
    function draw(){
      const card=cards[i];
      el.innerHTML=`<section class="mb2-panel"><h2>${t('اختبار ذاتي من بطاقاتك','Self-test from your cards')}</h2>
        ${!count?t('أضف بطاقاتك أولًا لبدء اختبار مجاني.','Add flashcards to start your free quiz.'):i===count?
          `<h3>${t('نتيجتك','Your score')} · ${score} / ${count}</h3>`:
          `<p>${i+1} / ${count}</p><h3 dir="auto">${C().esc(card.front)}</h3>
          <button class="mb2-btn primary" id="mb2-reveal">${t('اعرض الإجابة','Reveal answer')}</button>
          <div hidden id="mb2-model"><p dir="auto">${C().esc(card.back)}</p>
          <button class="mb2-btn" data-mark="1">${t('جاوبت صح','Correct')}</button>
          <button class="mb2-btn" data-mark="0">${t('محتاج أراجع','Review again')}</button></div>`}
        <div class="mb2-actions"><button class="mb2-btn" data-cards>${t('بطاقاتي','My cards')}</button>
        <button class="mb2-btn" data-bank>🔒 ${t('امتحان من بنك الأسئلة','Question bank exam')}</button></div></section>`;
      el.querySelector('[data-cards]').onclick=()=>openShell('Flashcards');
      el.querySelector('[data-bank]').onclick=()=>openShell('Question Bank');
      const reveal=el.querySelector('#mb2-reveal');
      if(reveal)reveal.onclick=()=>{reveal.remove();el.querySelector('#mb2-model').hidden=false;};
      el.querySelectorAll('[data-mark]').forEach(b=>b.onclick=()=>{score+=Number(b.dataset.mark);i++;draw();});
    }
    draw();
  }
  function renderMedBankAI(el) {
    if (!libraryAccess()) return renderPaywall(el);
    el.innerHTML=`<section class="mb2-panel"><h2>${t('مساعد المذاكرة','Study assistant')}</h2>
      <p>${t('اسأل عن فكرة أو اطلب خطة مراجعة. للتعلّم فقط، وتجنب إرسال بيانات شخصية أو بيانات مرضى.','Ask about a concept or a revision plan. For study only. Omit personal and patient data.')}</p>
      <textarea class="mb2-textarea" id="mb2-ask" maxlength="1200" dir="auto" placeholder="${t('مثلاً، قسّم لي مراجعة الفسيولوجي على ساعتين','Plan two hours of physiology revision')}"></textarea>
      <div class="mb2-actions"><button class="mb2-btn primary" id="mb2-send">${t('اسأل','Ask')}</button>
      ${libraryAccess()?'<button class="mb2-btn" id="mb2-tutor-bank">'+t('شرح سؤال من البنك','Explain a bank question')+'</button>':''}</div>
      <div role="status" style="white-space:pre-wrap;overflow-wrap:anywhere" dir="auto"></div></section>`;
    const bank=el.querySelector('#mb2-tutor-bank');
    if(bank)bank.onclick=()=>renderQuestionBankHub(el,'tutor');
    const out=el.querySelector('[role=status]');
    let history=[];
    el.querySelector('#mb2-send').onclick=action(async()=>{
      const message=el.querySelector('#mb2-ask').value.trim();
      if(!message){out.textContent=t('اكتب سؤالك أولًا','Enter a question');return;}
      out.textContent=t('بجهّز الإجابة…','Preparing your answer…');
      try{
        const token=await firebase.auth().currentUser.getIdToken();
        if(!el.isConnected)return;
        const res=await fetch('/api/study-tutor',{method:'POST',headers:{'X-Device-Id':getDeviceId(),Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({message,history}),signal:AbortSignal.timeout(45000)});
        if(res.status===403)return renderPaywall(el);
        if(res.status===429){out.textContent=t('استنى شوية وجرّب تاني.','Please wait and try again.');return;}
        if(!res.ok)throw Error();
        const {reply}=await res.json();
        history=[...history,{role:'user',content:message},{role:'assistant',content:reply}].slice(-8);
        out.textContent=reply;
      }catch{out.textContent=t('تعذّر الحصول على رد. جرّب مرة تانية.','Unable to answer. Please retry.');}
    });
  }

  // ---- Focus Mode & Automatic Study Schedule Generator ----
  function startTimerTickLoop() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      const st = C().getTimerState();
      if (!st || !st.running || !st.endTimeMs) return;
      const remSec = Math.ceil((st.endTimeMs - Date.now()) / 1000);
      const disp = document.getElementById('mb2-timer-display');
      const prog = document.getElementById('mb2-timer-prog');
      if (disp) disp.textContent = formatMMSS(remSec);
      if (prog && st.durationSeconds) {
        const pct = Math.min(100, Math.max(0, Math.round(((st.durationSeconds - remSec) / st.durationSeconds) * 100)));
        prog.style.width = pct + '%';
      }
      if (remSec <= 0) {
        completeCurrentTimer(st);
      }
    }, 500);
  }

  function completeCurrentTimer(st) {
    C().clearTimerState();
    if (st.mode === 'focus' || st.mode === 'revision') {
      C().recordFocusSession({
        id: st.sessionId,
        mode: st.mode,
        durationMinutes: C().elapsedFocusMinutes(st),
        subject: st.subject || 'General',
        lecture: st.lecture || '',
        completedAt: Date.now()
      });
    }
    toast(t(`انتهت جلسة ${st.mode === 'break' ? 'الراحة' : 'التركيز'}!`, `${st.mode} session completed!`));

    // Advance active schedule if linked
    if (st.scheduleId) {
      const sched = C().getSchedules().find(s => s.id === st.scheduleId);
      if (sched && sched.blocks[sched.activeIndex]) {
        sched.blocks[sched.activeIndex].completed = true;
        if (sched.activeIndex + 1 < sched.blocks.length) {
          sched.activeIndex += 1;
          const nextBlock = sched.blocks[sched.activeIndex];
          C().saveSchedule(sched);
          startTimer({
            durationMinutes: nextBlock.durationMinutes,
            mode: nextBlock.type,
            subject: nextBlock.title,
            scheduleId: sched.id
          });
        } else {
          sched.status = 'completed';
          C().saveSchedule(sched);
        }
      }
    }
    if (activeView === 'Focus Mode') render();
  }

  function startTimer({ durationMinutes, mode = 'focus', subject = 'General', lecture = '', scheduleId = null }) {
    const durationSeconds = Math.max(60, Math.round(durationMinutes * 60));
    C().saveTimerState({
      sessionId: C().uid('foc'),
      mode,
      subject,
      lecture,
      scheduleId,
      durationSeconds,
      remainingSeconds: durationSeconds,
      endTimeMs: Date.now() + durationSeconds * 1000,
      running: true
    });
    if (activeView === 'Focus Mode') render();
  }

  function renderFocusMode(el) {
    const core = C();
    const st = core.getTimerState();
    const remSec = st ? (st.running ? Math.ceil((st.endTimeMs - Date.now()) / 1000) : st.remainingSeconds) : 25 * 60;
    const pct = st && st.durationSeconds ? Math.min(100, Math.max(0, Math.round(((st.durationSeconds - remSec) / st.durationSeconds) * 100))) : 0;
    const sessions = core.getFocusSessions().slice(0, 6);
    const activeSched = core.getSchedules().find(s => s.status !== 'completed');

    el.innerHTML = `
      <div class="mb2-grid-2">
        <div class="mb2-panel">
          <h3><span>${t('مؤقت التركيز (Pomodoro)', 'Smart Focus Timer')}</span><span class="mb2-badge">${st ? core.esc(st.mode.toUpperCase()) : 'READY'}</span></h3>
          <div class="mb2-timer-display" id="mb2-timer-display">${formatMMSS(remSec)}</div>
          <div class="mb2-progress"><div id="mb2-timer-prog" style="width:${pct}%"></div></div>
          <div style="text-align:center;color:var(--mb2-muted);font-size:12.5px;margin:10px 0 14px;">
            ${st ? `${core.esc(st.subject)} • ${st.running ? t('الجلسة شغالة', 'Running') : t('متوقف مؤقتاً', 'Paused')}` : t('اختر المدة وابدأ الجلسة', 'Choose a preset and start')}
          </div>
          <label class="mb2-label">${t('المادة / المحاضرة', 'Subject / Lecture')}</label>
          <input class="mb2-field" id="mb2-foc-subj" placeholder="${t('مثال: CVS Physiology', 'e.g. CVS Physiology')}" value="${st ? core.esc(st.subject) : ''}">
          <div class="mb2-actions" style="justify-content:center;margin-bottom:10px;">
            <button type="button" class="mb2-btn sm" data-preset="25" data-mode="focus">25m Focus</button>
            <button type="button" class="mb2-btn sm" data-preset="50" data-mode="focus">50m Focus</button>
            <button type="button" class="mb2-btn sm" data-preset="90" data-mode="focus">90m Focus</button>
            <button type="button" class="mb2-btn sm" data-preset="5" data-mode="break">5m Break</button>
            <button type="button" class="mb2-btn sm" data-preset="15" data-mode="break">15m Break</button>
          </div>
          <div class="mb2-actions" style="justify-content:center;">
            ${!st ? `<button type="button" class="mb2-btn primary" id="mb2-t-start">${t('ابدأ 25 دقيقة', 'Start 25m')}</button>`
              : (st.running
                ? `<button type="button" class="mb2-btn" id="mb2-t-pause">${t('إيقاف مؤقت', 'Pause')}</button>`
                : `<button type="button" class="mb2-btn primary" id="mb2-t-resume">${t('استكمال', 'Resume')}</button>`)}
            ${st ? `<button type="button" class="mb2-btn sm" id="mb2-t-complete">${t('إنهاء وتسجيل', 'Finish & Log')}</button>` : ''}
            <button type="button" class="mb2-btn danger sm" id="mb2-t-reset">${t('إعادة ضبط', 'Reset')}</button>
          </div>
        </div>

        <div class="mb2-panel">
          <h3>${t('مولد جدول المذاكرة التلقائي', 'Automatic Study Schedule Generator')}</h3>
          <div class="mb2-actions">
            ${[5,6].map(h=>`<button class="mb2-btn" data-hours="${h}">${h} ${t('ساعات صافية','study hours')}</button>`).join('')}
          </div>
          <label class="mb2-label" for="mb2-sch-hrs">${t('عدد الساعات','Hours')}</label>
          <input class="mb2-field" id="mb2-sch-hrs" type="number" min="1" max="14" value="${core.getProfile().dailyGoalMinutes===300?5:6}">
          <select class="mb2-select" id="mb2-sch-kind" aria-label="${t('حساب الوقت','Time budget')}">
            <option value="net">${t('مذاكرة ومراجعة والراحة إضافية','Study and review, breaks extra')}</option>
            <option value="clock">${t('الوقت شامل الراحة','Include breaks in total')}</option>
          </select>
          <label class="mb2-label" for="mb2-plan-code">${t('برومو التحدي اليومي','Daily study promo code')}</label>
          <div class="mb2-actions"><input id="mb2-plan-code" class="mb2-field" dir="ltr" placeholder="STUDY5 / STUDY6">
            <button class="mb2-btn" id="mb2-plan-apply">${t('تطبيق الهدف','Set goal')}</button></div>
          <p id="mb2-plan-status" role="status">${t('هدفك اليومي بالدقائق','Daily target in minutes')} · ${Number(core.getProfile().dailyGoalMinutes)}</p>
          <div class="mb2-grid-2">
            <div><label class="mb2-label">${t('مدة التركيز (د)', 'Focus (min)')}</label><input class="mb2-field" id="mb2-sch-foc" type="number" min="15" max="120" value="50"></div>
            <div><label class="mb2-label">${t('مدة الراحة (د)', 'Break (min)')}</label><input class="mb2-field" id="mb2-sch-brk" type="number" min="5" max="30" value="10"></div>
          </div>
          <label class="mb2-label">${t('المحاضرات (مفصولة بفاصلة أو سطر)', 'Lectures (comma or newline separated)')}</label>
          <textarea class="mb2-textarea" id="mb2-sch-lecs" placeholder="${t('مثال: Cardiac Cycle, ECG, Heart Failure', 'e.g. Cardiac Cycle, ECG, Heart Failure')}"></textarea>
          <button type="button" class="mb2-btn primary" id="mb2-sch-gen">${t('توليد الجدول الآن', 'Generate Schedule')}</button>
        </div>
      </div>

      ${activeSched ? `
      <div class="mb2-panel">
        <h3>
          <span>${t('الجدول النشط','Active schedule')} · ${Number(activeSched.totalScheduleMinutes)} ${t('دقيقة','min')}</span>
          <button type="button" class="mb2-btn primary sm" id="mb2-sch-run">${t('▶ ابدأ الجدول تلقائياً', '▶ Start Schedule')}</button>
        </h3>
        <div class="mb2-kpi-row">${[['focus',t('تركيز','Focus'),activeSched.totalFocusMinutes],['revision',t('مراجعة','Review'),activeSched.totalRevisionMinutes],['break',t('راحة','Break'),activeSched.totalBreakMinutes],['flex',t('وقت مرن','Buffer'),activeSched.flexibleMinutes]].filter(x=>x[2]).map(([,name,n])=>`<div class="mb2-kpi"><small>${name}</small><strong>${Number(n)} ${t('د','min')}</strong></div>`).join('')}</div>
        <div class="mb2-list">
          ${activeSched.blocks.map((b, i) => `
            <div class="mb2-item">
              <div class="mb2-item-info">
                <b>${b.completed ? '✅ ' : (i === activeSched.activeIndex ? '▶ ' : '')}${core.esc(b.title)}</b>
                <small>${core.esc(b.type.toUpperCase())} • ${Number(b.durationMinutes)} min • +${Number(b.startOffsetMin)}m → +${Number(b.endOffsetMin)}m</small>
              </div>
              <span class="mb2-badge ${b.type === 'break' ? 'ok' : (b.type === 'revision' ? 'warn' : '')}">${b.type}</span>
            </div>`).join('')}
        </div>
      </div>` : ''}

      <div class="mb2-panel">
        <h3>${t('آخر جلسات التركيز المسجلة', 'Recent Recorded Focus Sessions')}</h3>
        ${sessions.length ? `<div class="mb2-list">${sessions.map(s => `
          <div class="mb2-item"><div class="mb2-item-info"><b>${core.esc(s.subject)}</b><small>${core.esc(s.day)} • ${core.esc(s.mode)}</small></div><strong>${Number(s.durationMinutes)} min</strong></div>`).join('')}</div>`
          : `<div class="mb2-empty">${t('لا توجد جلسات مسجلة بعد.', 'No focus sessions recorded yet.')}</div>`}
      </div>
    `;

    el.querySelectorAll('[data-preset]').forEach(btn => {
      btn.disabled = !!st;
      btn.onclick = () => {
        const subj = (el.querySelector('#mb2-foc-subj').value || 'General').trim();
        startTimer({ durationMinutes: Number(btn.dataset.preset), mode: btn.dataset.mode, subject: subj });
      };
    });
    const startBtn = el.querySelector('#mb2-t-start');
    if (startBtn) startBtn.onclick = () => startTimer({ durationMinutes: 25, mode: 'focus', subject: el.querySelector('#mb2-foc-subj').value || 'General' });
    const pauseBtn = el.querySelector('#mb2-t-pause');
    if (pauseBtn) pauseBtn.onclick = () => {
      const cur = core.getTimerState();
      if (!cur) return;
      cur.running = false;
      cur.remainingSeconds = Math.max(1, Math.ceil((cur.endTimeMs - Date.now()) / 1000));
      core.saveTimerState(cur);
      render();
    };
    const resBtn = el.querySelector('#mb2-t-resume');
    if (resBtn) resBtn.onclick = () => {
      const cur = core.getTimerState();
      if (!cur) return;
      cur.running = true;
      cur.endTimeMs = Date.now() + cur.remainingSeconds * 1000;
      core.saveTimerState(cur);
      render();
    };
    const compBtn = el.querySelector('#mb2-t-complete');
    if (compBtn) compBtn.onclick = () => { const cur = core.getTimerState(); if (cur) completeCurrentTimer(cur); };
    el.querySelector('#mb2-t-reset').onclick = () => { core.clearTimerState(); render(); };

    const chooseHours = hours => {
      el.querySelectorAll('[data-hours]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hours===String(hours))));
      el.querySelector('#mb2-sch-hrs').value = hours;
      el.querySelector('#mb2-sch-kind').value = 'net';
    };
    el.querySelectorAll('[data-hours]').forEach(b=>b.onclick=()=>chooseHours(b.dataset.hours));
    el.querySelector('#mb2-plan-apply').onclick=()=>{
      const match=/^STUDY([56])$/.exec(el.querySelector('#mb2-plan-code').value.trim().toUpperCase());
      const status=el.querySelector('#mb2-plan-status');
      if(!match){status.textContent=t('استخدم STUDY5 أو STUDY6','Use STUDY5 or STUDY6');return;}
      chooseHours(match[1]);
      core.saveProfile({dailyGoalMinutes:Number(match[1])*60});
      status.textContent=t('تم ضبط الهدف اليومي بالساعات','Daily goal in hours')+' · '+match[1];
    };
    el.querySelector('#mb2-sch-gen').onclick = () => {
      if (![...el.querySelectorAll('input[id^="mb2-sch-"]')].every(i=>i.reportValidity() && i.value)) return;
      const hrs = Number(el.querySelector('#mb2-sch-hrs').value) || 6;
      const foc = Number(el.querySelector('#mb2-sch-foc').value) || 50;
      const brk = Number(el.querySelector('#mb2-sch-brk').value) || 10;
      const lecs = el.querySelector('#mb2-sch-lecs').value.split(/[\n,،]+/).map(x => x.trim()).filter(Boolean);
      const sched = core.generateStudySchedule({ totalMinutes: hrs * 60, focusMinutes: foc, shortBreakMinutes: brk, lectures: lecs,netStudy:el.querySelector('#mb2-sch-kind').value==='net' });
      core.saveProfile({dailyGoalMinutes:sched.totalFocusMinutes+sched.totalRevisionMinutes});
      core.saveSchedule(sched);
      toast(t('تم توليد جدول المذاكرة بنجاح!', 'Study schedule generated!'));
      render();
      document.getElementById('mb2-sch-run')?.scrollIntoView({block:'center'});
    };
    if(st?.scheduleId) el.querySelector('#mb2-sch-gen').disabled=true;
    const runBtn = el.querySelector('#mb2-sch-run');
    if(runBtn && st){runBtn.disabled=true;runBtn.textContent=t('أنهِ الجلسة الحالية أولاً','Finish current session first');}
    if (runBtn && activeSched) runBtn.onclick = () => {
      activeSched.status = 'active';
      core.saveSchedule(activeSched);
      const blk = activeSched.blocks[activeSched.activeIndex];
      if (blk) startTimer({ durationMinutes: blk.durationMinutes, mode: blk.type, subject: blk.title, scheduleId: activeSched.id });
    };
  }

  async function renderPlanner(el) {
    const core = C();
    const [tasks, exams] = await Promise.all([core.getTasks(), core.getExams()]);
    const today = core.todayKey();
    el.innerHTML = `
      <section class="mb2-panel"><h3>${t('قسّم وقتك بين المذاكرة والمراجعة','Plan study and revision')}</h3>
        <button class="mb2-btn primary" id="mb2-plan-focus">${t('جدول ٥ أو ٦ ساعات • بومودورو','5 or 6 hour plan • Pomodoro')}</button></section>
      <div class="mb2-grid-2">
        <div class="mb2-panel">
          <h3>${t('إضافة مهمة جديدة', 'Add Task')}</h3>
          <input class="mb2-field" id="mb2-tsk-title" placeholder="${t('عنوان المهمة...', 'Task title...')}">
          <div class="mb2-grid-2">
            <input class="mb2-field" id="mb2-tsk-subj" placeholder="${t('المادة', 'Subject')}">
            <input class="mb2-field" id="mb2-tsk-date" type="date" value="${today}">
          </div>
          <div class="mb2-grid-2">
            <select class="mb2-select" id="mb2-tsk-prio"><option value="high">High</option><option value="medium" selected>Medium</option><option value="low">Low</option></select>
            <input class="mb2-field" id="mb2-tsk-dur" type="number" min="5" value="30" placeholder="Minutes">
          </div>
          <button type="button" class="mb2-btn primary" id="mb2-tsk-add">${t('+ إضافة للخطة', '+ Add Task')}</button>
        </div>
        <div class="mb2-panel">
          <h3>${t('مواعيد الامتحانات (Countdown)', 'Exam Dates')}</h3>
          <input class="mb2-field" id="mb2-exm-title" placeholder="${t('اسم الامتحان...', 'Exam name...')}">
          <input class="mb2-field" id="mb2-exm-date" type="date">
          <button type="button" class="mb2-btn primary sm" id="mb2-exm-add">${t('+ حفظ الموعد', '+ Save Exam')}</button>
          <div class="mb2-list" style="margin-top:12px;">
            ${exams.length ? exams.map(ex => {
              const dLeft = Math.ceil((Date.parse(ex.date) - Date.now()) / 86400000);
              return `<div class="mb2-item"><div class="mb2-item-info"><b>${core.esc(ex.title)}</b><small>${core.esc(ex.date)}</small></div><span class="mb2-badge ${dLeft <= 7 ? 'danger' : ''}">${dLeft >= 0 ? `${dLeft}d` : 'Past'}</span></div>`;
            }).join('') : `<div class="mb2-empty">${t('لا توجد امتحانات مسجلة.', 'No exam dates yet.')}</div>`}
          </div>
        </div>
      </div>
      <div class="mb2-panel">
        <h3>${t('كل المهام', 'Tasks')} (${tasks.length})</h3>
        ${tasks.length ? `<div class="mb2-list">${tasks.map(tk => `
          <div class="mb2-item">
            <div class="mb2-item-info">
              <b style="${tk.done ? 'text-decoration:line-through;opacity:0.6' : ''}">${core.esc(tk.title)}</b>
              <small>${core.esc(tk.subject)} • ${core.esc(tk.dueDate)} • ${Number(tk.durationMinutes)}m • ${core.esc(tk.priority)}</small>
            </div>
            <div class="mb2-actions">
              <button type="button" class="mb2-btn sm" data-toggle="${core.esc(tk.id)}">${tk.done ? t('تراجع', 'Undo') : t('✓ تم', '✓ Done')}</button>
              <button type="button" class="mb2-btn sm danger" data-del="${core.esc(tk.id)}">✕</button>
            </div>
          </div>`).join('')}</div>` : `<div class="mb2-empty">${t('ابدأ بإضافة أول مهمة دراسية.', 'Add your first study task.')}</div>`}
      </div>
    `;
    el.querySelector('#mb2-tsk-add').onclick = action(async () => {
      const item = await core.addTask({
        title: el.querySelector('#mb2-tsk-title').value,
        subject: el.querySelector('#mb2-tsk-subj').value || 'General',
        dueDate: el.querySelector('#mb2-tsk-date').value || today,
        priority: el.querySelector('#mb2-tsk-prio').value,
        durationMinutes: el.querySelector('#mb2-tsk-dur').value
      });
      if (item) { toast(t('تمت إضافة المهمة', 'Task added')); render(); }
    });
    el.querySelector('#mb2-exm-add').onclick = action(async () => {
      const ex = await core.addExam({ title: el.querySelector('#mb2-exm-title').value, date: el.querySelector('#mb2-exm-date').value });
      if (ex) { toast(t('تم حفظ موعد الامتحان', 'Exam saved')); render(); }
    });
    el.querySelectorAll('[data-toggle]').forEach(btn => {
      btn.onclick = action(async () => {
        const item = tasks.find(x => x.id === btn.dataset.toggle);
        if (item) { await core.saveTasks([{ ...item, done: !item.done }]); render(); }
      });
    });
    el.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = action(async () => {
        await core.deleteTask(tasks.find(x => x.id === btn.dataset.del));
        render();
      });
    });
  }

  async function renderNotes(el) {
    const core = C();
    const notes = await core.getNotes();
    if (!el.isConnected) return;
    const current = activeNoteId ? notes.find(n => n.id === activeNoteId) : (notes[0] || null);
    if (current) activeNoteId = current.id;

    el.innerHTML = `
      <div class="mb2-grid-2">
        <div class="mb2-panel">
          <h3><span>${t('ملاحظاتي الخاصة', 'Private Notes')} (${notes.length})</span><button type="button" class="mb2-btn primary sm" id="mb2-n-new">${t('+ ملاحظة جديدة', '+ New Note')}</button></h3>
          <div class="mb2-list">
            ${notes.length ? notes.map(n => `
              <div class="mb2-item" style="cursor:pointer;${current && current.id === n.id ? 'border-color:var(--mb2-accent)' : ''}" data-nid="${core.esc(n.id)}">
                <div class="mb2-item-info"><b>${n.favorite ? '⭐ ' : ''}${core.esc(n.title)}</b><small>${core.esc(n.folder)} • ${new Date(n.updatedAt).toLocaleDateString()}</small></div>
              </div>`).join('') : `<div class="mb2-empty">${t('لا توجد ملاحظات بعد.', 'No notes yet.')}</div>`}
          </div>
        </div>
        <div class="mb2-panel">
          <h3>${t('محرر الملاحظة (حفظ تلقائي محلي)', 'Note Editor (Autosave)')}</h3>
          <input class="mb2-field" id="mb2-n-title" placeholder="${t('العنوان...', 'Title...')}" value="${current ? core.esc(current.title) : ''}">
          <input class="mb2-field" id="mb2-n-folder" placeholder="${t('المجلد / المادة...', 'Folder / Subject...')}" value="${current ? core.esc(current.folder) : 'General'}">
          <textarea class="mb2-textarea" id="mb2-n-body" style="min-height:220px" placeholder="${t('اكتب ملاحظاتك الطبية هنا...', 'Write your private notes here...')}">${current ? core.esc(current.body) : ''}</textarea>
          <div class="mb2-actions">
            <button type="button" class="mb2-btn primary" id="mb2-n-save">${t('حفظ', 'Save')}</button>
            ${current ? `<button type="button" class="mb2-btn danger sm" id="mb2-n-del">${t('حذف', 'Delete')}</button>` : ''}
          </div>
        </div>
      </div>
    `;
    el.querySelector('#mb2-n-new').onclick = action(async () => {
      const n = await core.upsertNote({ title: t('ملاحظة جديدة', 'New Note'), body: '', folder: 'General' });
      activeNoteId = n.id;
      render();
    });
    el.querySelector('#mb2-n-save').onclick = action(async () => {
      const n = await core.upsertNote({
        ...(current || {}),
        title: el.querySelector('#mb2-n-title').value || 'Untitled',
        folder: el.querySelector('#mb2-n-folder').value || 'General',
        body: el.querySelector('#mb2-n-body').value,
      });
      activeNoteId = n.id;
      toast(t('تم حفظ الملاحظة', 'Note saved'));
      render();
    });
    const delBtn = el.querySelector('#mb2-n-del');
    if (delBtn && current) delBtn.onclick = action(async () => {
      await core.deleteNote(current);
      activeNoteId = null;
      render();
    });
    el.querySelectorAll('[data-nid]').forEach(row => {
      row.onclick = () => { activeNoteId = row.dataset.nid; render(); };
    });
  }

  async function renderFlashcards(el) {
    const core = C();
    const decks = await core.getDecks();
    if (!el.isConnected) return;
    const deck = activeDeckId ? decks.find(d => d.id === activeDeckId) : (decks[0] || null);
    if (deck) activeDeckId = deck.id;
    const dueCards = deck ? deck.cards.filter(c => (c.dueAt || 0) <= Date.now()) : [];
    const currentCard = dueCards[studyCardIndex % Math.max(1, dueCards.length)] || null;

    el.innerHTML = `
      <div class="mb2-grid-2">
        <div class="mb2-panel">
          <h3>${t('المجموعات (Decks)', 'Flashcard Decks')}</h3>
          <div class="mb2-actions" style="margin-bottom:10px;">
            <input class="mb2-field" id="mb2-d-name" style="margin:0;flex:1" placeholder="${t('اسم مجموعة جديدة...', 'New deck name...')}">
            <button type="button" class="mb2-btn primary sm" id="mb2-d-add">${t('+ إنشاء', '+ Create')}</button>
          </div>
          <div class="mb2-list">
            ${decks.length ? decks.map(d => {
              const due = d.cards.filter(c => (c.dueAt || 0) <= Date.now()).length;
              return `<div class="mb2-item" style="cursor:pointer;${deck && deck.id === d.id ? 'border-color:var(--mb2-accent)' : ''}" data-did="${core.esc(d.id)}">
                <div class="mb2-item-info"><b>${core.esc(d.name)}</b><small>${d.cards.length} cards</small></div>
                <span class="mb2-badge ${due ? 'warn' : 'ok'}">${due} due</span>
              </div>`;
            }).join('') : `<div class="mb2-empty">${t('أنشئ أول مجموعة بطاقات SM-2.', 'Create your first SM-2 deck.')}</div>`}
          </div>
        </div>
        <div class="mb2-panel">
          <h3>${deck ? `${core.esc(deck.name)} — ${t('مراجعة SM-2', 'SM-2 Review')}` : t('إضافة بطاقة', 'Flashcards')}</h3>
          ${currentCard ? `
            <div class="mb2-flashcard" id="mb2-fc-box">
              <small style="color:var(--mb2-accent)">${studyFlipped ? t('الإجابة', 'BACK') : t('السؤال — اضغط للإظهار', 'FRONT — Click to flip')}</small>
              <div style="font-size:18px;font-weight:700">${core.esc(studyFlipped ? currentCard.back : currentCard.front)}</div>
            </div>
            ${studyFlipped ? `<div class="mb2-actions" style="justify-content:center;">
              <button type="button" class="mb2-btn danger sm" data-q="0">Again (1d)</button>
              <button type="button" class="mb2-btn sm" data-q="3">Hard</button>
              <button type="button" class="mb2-btn primary sm" data-q="4">Good</button>
              <button type="button" class="mb2-btn sm" data-q="5">Easy</button>
            </div>` : ''}
          ` : `<div class="mb2-empty">${deck ? t('لا توجد بطاقات مستحقة الآن في هذه المجموعة 🎉', 'No cards due right now!') : t('اختر أو أنشئ مجموعة أولاً.', 'Select or create a deck first.')}</div>`}
          ${deck ? `
            <hr style="border-color:var(--mb2-line);margin:16px 0">
            <label class="mb2-label">${t('إضافة بطاقة جديدة', 'Add New Card')}</label>
            <input class="mb2-field" id="mb2-c-front" placeholder="${t('الوجه الأمامي (السؤال)...', 'Front (question)...')}">
            <input class="mb2-field" id="mb2-c-back" placeholder="${t('الوجه الخلفي (الإجابة)...', 'Back (answer)...')}">
            <button type="button" class="mb2-btn primary sm" id="mb2-c-add">${t('+ إضافة البطاقة', '+ Add Card')}</button>` : ''}
        </div>
      </div>
    `;
    el.querySelector('#mb2-d-add').onclick = action(async () => {
      const d = await core.addDeck(el.querySelector('#mb2-d-name').value);
      if (d) { activeDeckId = d.id; studyFlipped = false; render(); }
    });
    el.querySelectorAll('[data-did]').forEach(row => {
      row.onclick = () => { activeDeckId = row.dataset.did; studyFlipped = false; studyCardIndex = 0; render(); };
    });
    const fcBox = el.querySelector('#mb2-fc-box');
    if (fcBox) fcBox.onclick = () => { studyFlipped = !studyFlipped; render(); };
    el.querySelectorAll('[data-q]').forEach(btn => {
      btn.onclick = action(async () => {
        if (!currentCard) return;
        await core.reviewCard(deck.id, currentCard, Number(btn.dataset.q));
        studyFlipped = false;
        render();
      });
    });
    const addBtn = el.querySelector('#mb2-c-add');
    if (addBtn && deck) addBtn.onclick = action(async () => {
      const c = await core.addCard(deck.id, el.querySelector('#mb2-c-front').value, el.querySelector('#mb2-c-back').value);
      if (c) { toast(t('تمت إضافة البطاقة', 'Card added')); render(); }
    });
  }

  async function renderWorkspace(el) {
    const core = C();
    const items = await core.getWorkspaceItems();
    if (!el.isConnected) return;
    el.innerHTML = `
      <div class="mb2-panel">
        <h3>${t('مساحتي الخاصة (روابط، مجلدات، مراجع)', 'My Private Workspace')}</h3>
        <div class="mb2-grid-2">
          <input class="mb2-field" id="mb2-w-title" placeholder="${t('اسم الملف / الرابط / المجلد...', 'Title...')}">
          <select class="mb2-select" id="mb2-w-type"><option value="link">Link</option><option value="folder">Folder</option><option value="bookmark">Bookmark</option></select>
        </div>
        <input class="mb2-field" id="mb2-w-url" placeholder="https://... (${t('اختياري', 'optional')})">
        <button type="button" class="mb2-btn primary sm" id="mb2-w-add">${t('+ حفظ في مساحتي', '+ Save Item')}</button>
      </div>
      <div class="mb2-panel">
        <h3>${t('عناصري المحفوظة', 'Saved Items')} (${items.length})</h3>
        ${items.length ? `<div class="mb2-list">${items.map(it => `
          <div class="mb2-item">
            <div class="mb2-item-info"><b>${it.type === 'folder' ? '📁' : '🔗'} ${core.esc(it.title)}</b><small>${core.esc(it.type)} • ${core.esc(it.folder)}</small></div>
            <div class="mb2-actions">
              ${it.url && /^https?:\/\//i.test(it.url) ? `<a class="mb2-btn sm" href="${core.esc(it.url)}" target="_blank" rel="noopener noreferrer">${t('فتح', 'Open')}</a>` : ''}
              <button type="button" class="mb2-btn danger sm" data-wdel="${core.esc(it.id)}">✕</button>
            </div>
          </div>`).join('')}</div>` : `<div class="mb2-empty">${t('مساحتك فارغة حالياً. احفظ روابطك ومجلداتك الخاصة هنا.', 'Your workspace is empty. Add private links or folders.')}</div>`}
      </div>
    `;
    el.querySelector('#mb2-w-add').onclick = action(async () => {
      const it = await core.addWorkspaceItem({ title: el.querySelector('#mb2-w-title').value, type: el.querySelector('#mb2-w-type').value, url: el.querySelector('#mb2-w-url').value });
      if (it) { toast(t('تم الحفظ', 'Saved')); render(); }
    });
    el.querySelectorAll('[data-wdel]').forEach(btn => {
      btn.onclick = action(async () => {
        await core.deleteWorkspaceItem(items.find(x => x.id === btn.dataset.wdel));
        render();
      });
    });
  }

  async function renderStudyRooms(el) {
    const core = C();
    const prof = core.getProfile();
    const group = await core.getRoomGroup();
    if(!el.isConnected)return;
    const groupName = key => key==='men'?t('طلاب فقط','Men only'):key==='women'?t('طالبات فقط','Women only'):t('للجميع','Everyone');
    const realName = (typeof currentUserDoc!=='undefined' && currentUserDoc?.displayName) || (typeof currentUser!=='undefined' && currentUser?.displayName) || prof.displayName || t('طبيب','Doctor');
    const identity = () => el.querySelector('#mb2-room-alias').value.trim() || t('طبيب مجهول','Anonymous');


    el.innerHTML = `
      <div class="mb2-panel">
        <h3>${t('اسمك في الجلسة','Your session name')}</h3>
        <input id="mb2-room-alias" class="mb2-field" maxlength="32" aria-label="${t('اسم مستعار','Alias')}" placeholder="${t('اكتب اسمًا مستعارًا أو اتركه فارغًا للمشاركة دون اسم','Enter an alias or leave blank to join anonymously')}" value="${core.esc(prof.studyIdentityMode==='nickname'?prof.nickname:'')}">
        <div class="mb2-actions"><button class="mb2-btn" id="mb2-use-name">${t('استخدم اسمي','Use my name')}</button>
          <button class="mb2-btn" id="mb2-random">${t('اقترح اسمًا','Suggest alias')}</button><button class="mb2-btn" id="mb2-anon">${t('بدون اسم','Anonymous')}</button></div>
        ${group?`<h3>${groupName(group)}</h3>
        <p>${t('انضم لزملائك في غرفة اليوم. لو اكتمل العدد هنفتح غرفة تانية تلقائيًا. غادر الغرفة لما تخلص.','Join today’s group. A new room opens when full. Leave when you finish.')}</p>
        <button class="mb2-btn primary" id="mb2-auto-room">${t('ادخل غرفة اليوم','Join today’s room')}</button>
        <p role="status" id="mb2-room-status"></p>`:`<details open><summary>${t('تحديد الفئة للغرف المنفصلة','Choose a group for restricted rooms')}</summary>
        <p>${t('الاختيار بإقرارك، ويُحفظ مرة واحدة للحساب. الاسم المستعار لا يغيّر الفئة.','Self-declared once per account. Aliases do not change your group.')}</p>
        <select id="mb2-group" class="mb2-select"><option value="">${t('اختر الفئة','Choose group')}</option><option value="men">${groupName('men')}</option><option value="women">${groupName('women')}</option></select>
        <button id="mb2-group-save" class="mb2-btn">${t('تثبيت الفئة لحسابي','Confirm permanent group')}</button></details>`}
      </div>
      <div class="mb2-panel">
        <h3>${t('إنشاء غرفة مذاكرة (حد أقصى 20 طالب)', 'Create Study Room (max 20 seats)')}</h3>
        <div class="mb2-grid-2">
          <input class="mb2-field" id="mb2-r-name" placeholder="${t('اسم الغرفة...', 'Room name...')}">
          <input class="mb2-field" id="mb2-r-topic" placeholder="${t('الموضوع...', 'Study topic...')}">
        </div>
        <div class="mb2-actions">
          <select class="mb2-select" id="mb2-r-vis"><option value="public">${t('عامة','Public')}</option><option value="private">${t('خاصة بكود دعوة','Private by code')}</option></select>
          <select class="mb2-select" id="mb2-r-audience">${(group?[group,'all']:['all']).map(k=>`<option value="${core.esc(k)}">${groupName(k)}</option>`).join('')}</select>
          <button type="button" class="mb2-btn primary sm" id="mb2-r-create">${t('+ إنشاء الغرفة', '+ Create Room')}</button>
        </div>
      </div>
      <div class="mb2-actions">
        <input class="mb2-field" id="mb2-code" placeholder="${t('كود دعوة خاص', 'Private invitation code')}">
        <button class="mb2-btn" id="mb2-join">${t('انضم بالكود','Join by code')}</button>
      </div>
      <div class="mb2-grid" id="mb2-rooms" aria-live="polite"></div>
    `;
    const grid = el.querySelector('#mb2-rooms');
    const alias=el.querySelector('#mb2-room-alias');
    el.querySelector('#mb2-use-name').onclick=()=>alias.value=realName.slice(0,32);
    el.querySelector('#mb2-anon').onclick=()=>alias.value='';
    el.querySelector('#mb2-random').onclick=()=>alias.value=t('طبيب','Doc')+'-'+Math.floor(1000+Math.random()*9000);
    if(group)el.querySelector('#mb2-auto-room').onclick=action(async()=>{
      const status=el.querySelector('#mb2-room-status');
      status.textContent=t('بندور على مكان…','Finding a seat…');
      try{
        const id=await core.joinDailyRoom(identity());
        status.textContent=t('أنت في غرفة اليوم. غادر وادخل تاني لتغيير الاسم.','Joined. Leave and rejoin to change your alias.');
        grid.querySelector('[data-room="'+id+'"]')?.closest('section')?.scrollIntoView({block:'center'});
      }catch{status.textContent=t('تعذّر دخول الغرفة. تحقق من الاتصال وحاول تاني.','Unable to join. Check your connection and retry.');}
    });
    if(!group)el.querySelector('#mb2-group-save').onclick=action(async()=>{
      const choice=el.querySelector('#mb2-group').value;
      if(!choice)return toast(t('اختر فئتك أولًا','Choose your group'));
      await core.setRoomGroup(choice);
      if(el.isConnected) {
        const chosen=alias.value;
        await render();
        const field=document.getElementById('mb2-room-alias');
        if(field)field.value=chosen;
      }
    });
    grid.textContent = t('جارٍ تحميل الغرف…', 'Loading rooms…');
    const join = async (code, leave) => {
      const result = await core.joinRoom(code, identity(), leave).catch(error=>{
        if(error.code==='permission-denied')return {ok:false,reason:t('راجع كود الدعوة وفئة الغرفة','Check the invitation and room group')};
        throw error;
      });
      if (!result.ok) toast(result.reason==='group'?t('الغرفة تتطلب فئة مطابقة','Matching group required'):result.reason);
    };
    el.querySelector('#mb2-join').onclick = action(() => join(el.querySelector('#mb2-code').value.trim(), false));
    stopRooms=()=>{clearInterval(clock);unsubscribe?.()};
    function durations(){
      for(const span of grid.querySelectorAll('[data-since]')){
        const minutes=Math.max(0,Math.floor((Date.now()-Number(span.dataset.since))/60000));
        span.textContent=Math.floor(minutes/60)+'h '+String(minutes%60).padStart(2,'0')+'m';
      }
    }
    const clock=setInterval(durations,30000);
    const unsubscribe=core.watchRooms(rooms => {
      const prefix=core.dailyRoomPrefix(group);
      const visible=rooms.filter(r=>/^Daily[MW]\d{14}$/.test(r.id)?group&&r.id.startsWith(prefix):r.joined||!r.audience||r.audience==='all'||r.audience===group);
      visible.sort((a,b)=>Number(b.joined)-Number(a.joined)||Number(b.id.startsWith(prefix))-Number(a.id.startsWith(prefix)));
      if(group&&!visible.some(r=>r.joined&&r.id.startsWith(prefix)))el.querySelector('#mb2-room-status').textContent='';
      grid.innerHTML = visible.map(r => `
        <section class="mb2-panel room-card">
          <h3>${core.esc(r.name)} <span class="mb2-badge">${r.members.length}/${Number(r.maxCapacity)}</span></h3>
          <p>${groupName(r.audience)} · ${core.esc(r.topic)}</p>
          ${r.joined?'<button class="mb2-btn primary" data-study="'+core.esc(r.topic)+'">'+t('ابدأ جلسة تركيز','Start focus session')+'</button>':''}
          ${r.visibility === 'private' ? '<code dir="ltr">' + core.esc(r.id) + '</code>' : ''}
          <progress max="${Number(r.maxCapacity)}" value="${r.members.length}" aria-label="${t('إشغال الغرفة','Occupancy')}"></progress>
          ${r.joined?`<h4>${t('داخل الغرفة · الوقت منذ الانضمام','Members · time since joining')}</h4>${r.members.map(m=>`<div class="room-member"><i aria-hidden="true">${core.esc(Array.from(m.name||'•')[0])}</i><b>${core.esc(m.name)}</b><time dir="ltr" data-since="${Number(m.joinedAt)||Date.now()}"></time></div>`).join('')}`:''}
          <button class="mb2-btn" data-room="${core.esc(r.id)}" data-leave="${r.joined}"
            ${!r.joined && r.members.length >= r.maxCapacity ? 'disabled' : ''}>
            ${r.joined ? t('مغادرة','Leave') : t('انضمام','Join')}</button>
        </section>`).join('') || t('ابدأ أول غرفة لمادتك من النموذج بالأعلى، أو اطلب كود دعوة من زميلك.', 'Create a room for your subject above or enter a classmate’s invitation code.');
      durations();
      grid.querySelectorAll('[data-study]').forEach(btn=>btn.onclick=()=>{
        openShell('Focus Mode');
        if(!core.getTimerState()){
          document.getElementById('mb2-foc-subj').value=btn.dataset.study;
          document.getElementById('mb2-sch-lecs').value=btn.dataset.study;
        }
      });
      grid.querySelectorAll('[data-room]').forEach(btn => {
        btn.onclick = action(() => join(btn.dataset.room, btn.dataset.leave === 'true'));
      });
    }, () => {
      grid.innerHTML = `<button class="mb2-btn">${t('تعذّر تحميل الغرف. حاول تاني','Rooms unavailable. Retry')}</button>`;
      grid.querySelector('button').onclick = render;
    }, group);
    el.querySelector('#mb2-r-create').onclick = action(async () => {
      const name = el.querySelector('#mb2-r-name').value;
      const topic = el.querySelector('#mb2-r-topic').value;
      const vis = el.querySelector('#mb2-r-vis').value;
      if(!name.trim())return toast(t('اكتب اسم الغرفة','Enter room name'));
      const rm = await core.createRoom({ name, topic, displayLabel: identity(), audience:el.querySelector('#mb2-r-audience').value, visibility: vis, maxCapacity: 20 });
      if (rm) { toast(t('تم إنشاء الغرفة', 'Room created')); render(); }
    });

  }

  async function renderChallenges(el) {
    const core = C();
    const list = await core.getChallengesStatus();
    el.innerHTML = `
      <div class="mb2-panel">
        <h3>${t('التحديات والإنجازات (نشاط حقيقي فقط)', 'Challenges & Achievements (real activity only)')}</h3>
        <div class="mb2-list">
          ${list.map(c => `
            <div class="mb2-item" style="display:block;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <b>${c.done ? '🏅 ' : ''}${core.esc(t(c.ar, c.title))}</b>
                <span class="mb2-badge ${c.done ? 'ok' : ''}">${c.current}/${c.target} ${c.unit} • ${c.xp} XP</span>
              </div>
              <div class="mb2-progress"><div style="width:${c.pct}%"></div></div>
            </div>`).join('')}
        </div>
      </div>
    `;
  }

  async function renderAnalytics(el) {
    const core = C();
    const [a, results] = await Promise.all([core.getAnalytics(), core.getResults()]);
    el.innerHTML = `
      <div class="mb2-kpi-row">
        <div class="mb2-kpi"><small>${t('تركيز اليوم', 'Today Focus')}</small><strong>${a.todayMinutes}m</strong></div>
        <div class="mb2-kpi"><small>${t('آخر 7 أيام', 'Weekly Focus')}</small><strong>${a.weekMinutes}m</strong></div>
        <div class="mb2-kpi"><small>${t('آخر 30 يوم', 'Monthly Focus')}</small><strong>${a.monthMinutes}m</strong></div>
        <div class="mb2-kpi"><small>${t('السلسلة', 'Streak')}</small><strong>${a.streak}d</strong></div>
      </div>
      <div class="mb2-panel">
        <h3><span>${t('تحليلات بنك الأسئلة التفصيلية', 'Detailed Question Bank Stats')}</span><button type="button" class="mb2-btn primary sm" id="mb2-an-legacy">${t('فتح الإحصائيات الكاملة ←', 'Open Full Q-Bank Stats →')}</button></h3>
        <p style="color:var(--mb2-muted);font-size:13px">${t('إجمالي جلسات التركيز المسجلة:', 'Total recorded focus sessions:')} <b>${a.totalSessions}</b> • ${t('مراجعات SM-2:', 'SM-2 reviews:')} <b>${a.totalReviews}</b> • ${t('المهام المكتملة:', 'Completed tasks:')} <b>${a.completedTasks}</b></p>
      </div>
    `;
    el.insertAdjacentHTML('beforeend', `<section class="mb2-panel">
      <h3>${t('آخر نتائج الامتحانات التدريبية','Recent practice exams')}</h3>
      ${results.slice(0,10).map(r => `<div class="mb2-item">
        <b>${core.esc(r.moduleId)}</b><time>${core.esc(core.todayKey(r.completedAt))}</time>
        <b dir="ltr">${Number(r.correct)} / ${Number(r.total)}</b></div>`).join('') ||
        t('لسه مفيش امتحانات مسجلة', 'No completed exams yet')}
    </section>`);
    el.querySelector('#mb2-an-legacy').onclick = () => openLegacyView('stats');
  }

  function renderSubscription(el) {
    if (!libraryAccess()) return renderPaywall(el);
    const doc = (typeof currentUserDoc !== 'undefined' && currentUserDoc) || {};
    const status = doc.status || 'unknown';
    const pkg = doc.package || '—';
    const isTrial = !!doc.isTrial;
    const expiry = isTrial ? Number(doc.trialEndsAtTimestamp) || Date.parse(doc.trialEndsAt) : Number(doc.subscriptionEndsAt);
    const expiryLabel = expiry && Number.isFinite(expiry) ? new Date(expiry).toLocaleDateString(t('ar-EG','en-GB')) : t('غير محدد','Unspecified');
    el.innerHTML = `
      <div class="mb2-panel">
        <h3>${t('حالة اشتراكك الحالية', 'Current Subscription')}</h3>
        <div class="mb2-list">
          <div class="mb2-item"><div class="mb2-item-info"><b>${t('الحالة', 'Status')}</b></div><span class="mb2-badge ${status === 'active' ? 'ok' : 'warn'}">${C().esc(status)}</span></div>
          <div class="mb2-item"><div class="mb2-item-info"><b>${t('الباقة', 'Package')}</b></div><strong>${C().esc(pkg)} ${isTrial ? '(Trial)' : ''}</strong></div>
        </div>
        <div class="mb2-list">
          <div class="mb2-item"><span>${t('الموديولات المتاحة','Available modules')}</span><b>${C().esc((window.studyModules?.() || []).map(m=>m.name).join(' · ') || '—')}</b></div>
          <div class="mb2-item"><span>${t('الأجهزة المسجّلة','Registered devices')}</span><b dir="ltr">${doc.devices?.length || 0} / ${Number(doc.maxDevices) || 1}</b></div>
          <div class="mb2-item"><span>${t('آخر يوم في الاشتراك','Subscription expiry')}</span><b>${C().esc(expiryLabel)}</b></div>
        </div>
        <div class="mb2-actions"><a class="mb2-btn" target="_blank" rel="noopener" href="https://t.me/DRHERO000">${t('الدعم وتجديد الاشتراك','Support and renewal')}</a></div>
      </div>
    `;
  }

  function renderSettings(el) {
    const core = C();
    const prof = core.getProfile();
    const prefs = core.getPrefs();
    el.innerHTML = `
      <div class="mb2-panel">
        <h3 dir="ltr">MedBank Pro · ${typeof BUILD_ID==='string'?BUILD_ID.replace('medbank-pro-',''):''}</h3>
        <div class="mb2-actions">
          <a class="mb2-btn" href="/apps.html" target="_blank" rel="noopener">${t('تثبيت المنصة على أجهزتك','Install MedBank Pro')}</a>
          <button class="mb2-btn" id="mb2-update">${t('فحص التحديثات','Check for updates')}</button>
        </div>
        <p id="mb2-update-status" role="status"></p>
      </div>
      <div class="mb2-panel">
        <h3>${t('الملف الأكاديمي (متعدد الجامعات)', 'Academic Profile (Multi-University Ready)')}</h3>
        <div class="mb2-grid-2">
          <div><label class="mb2-label">${t('الجامعة', 'University')}</label><input class="mb2-field" id="mb2-p-uni" value="${core.esc(prof.university)}"></div>
          <div><label class="mb2-label">${t('الكلية', 'Faculty')}</label><select class="mb2-select" id="mb2-p-fac">
            ${['Medicine', 'Dentistry', 'Pharmacy', 'Physical Therapy', 'Nursing'].map(f => `<option ${prof.faculty === f ? 'selected' : ''}>${f}</option>`).join('')}
          </select></div>
          <div><label class="mb2-label">${t('السنة الدراسية', 'Academic Year')}</label><input class="mb2-field" id="mb2-p-yr" value="${core.esc(prof.academicYear)}"></div>
          <div><label class="mb2-label">${t('الترم', 'Semester')}</label><input class="mb2-field" id="mb2-p-sem" value="${core.esc(prof.semester)}"></div>
            ${libraryAccess()?`<div><label class="mb2-label" for="mb2-p-week">${t('الهدف الأسبوعي للأسئلة','Weekly question goal')}</label><input class="mb2-field" type="number" id="mb2-p-week" min="1" value="${Number(prof.weeklyQuestionsGoal)||100}"></div>`:''}
          <div><label class="mb2-label">${t('الهدف اليومي (دقائق)', 'Daily Focus Goal (min)')}</label><input class="mb2-field" id="mb2-p-goal" type="number" min="15" value="${Number(prof.dailyGoalMinutes) || 120}"></div>
          <div><label class="mb2-label">${t('الهوية في غرف المذاكرة', 'Study Room Identity')}</label><select class="mb2-select" id="mb2-p-id">
            <option value="name" ${prof.studyIdentityMode === 'name' ? 'selected' : ''}>Display Name</option>
            <option value="nickname" ${prof.studyIdentityMode === 'nickname' ? 'selected' : ''}>Nickname</option>
            <option value="anonymous" ${prof.studyIdentityMode === 'anonymous' ? 'selected' : ''}>Anonymous</option>
          </select></div>
        </div>
        <label class="mb2-label">${t('اسم العرض','Display name')}<input class="mb2-field" id="mb2-display" maxlength="32" value="${core.esc(prof.displayName)}"></label>
        <label class="mb2-label">${t('الاسم المستعار','Nickname')}<input class="mb2-field" id="mb2-alias" maxlength="32" value="${core.esc(prof.nickname)}"></label>
        <label style="display:flex;align-items:center;gap:8px;margin-bottom:12px;font-size:13px;">
          <input type="checkbox" id="mb2-p-hide" ${prof.hideFromLeaderboard ? 'checked' : ''}> ${t('إخفاء اسمي من قوائم الترتيب العامة', 'Opt out of public leaderboards')}
        </label>
        <div class="mb2-actions">
          <button type="button" class="mb2-btn danger" id="mb2-logout">${t('تسجيل الخروج','Sign out')}</button>
          <button type="button" class="mb2-btn primary" id="mb2-p-save">${t('حفظ الإعدادات', 'Save Settings')}</button>
          <button type="button" class="mb2-btn" id="mb2-p-theme">${t('تبديل Dark / Light', 'Toggle Theme')} (${core.esc(prefs.theme)})</button>
          <button type="button" class="mb2-btn" id="mb2-p-lang">${t('تبديل اللغة', 'Toggle Language')} (${core.esc(prefs.lang)})</button>
        </div>
      </div>
    `;
    el.querySelector('#mb2-logout').onclick = () => window.signOut();
    el.querySelector('#mb2-update').onclick = action(async()=>{
      const status=el.querySelector('#mb2-update-status');
      status.textContent=t('جارٍ الفحص…','Checking…');
      try {
        const latest=await window.checkStudyRelease();
        status.textContent=latest?t('التحديث متاح. احفظ عملك ثم اضغط تحديث المنصة.','Update ready. Save your work and select Update.'):t('عندك أحدث إصدار.','You are up to date.');
      }catch {status.textContent=t('تعذّر فحص التحديث. راجع الاتصال.','Could not check for updates. Check your connection.');}
    });
    el.querySelector('#mb2-p-save').onclick = () => {
      core.saveProfile({
        displayName: el.querySelector('#mb2-display').value.trim(),
        nickname: el.querySelector('#mb2-alias').value.trim(),
        university: el.querySelector('#mb2-p-uni').value.trim() || 'Default University',
        faculty: el.querySelector('#mb2-p-fac').value,
        academicYear: el.querySelector('#mb2-p-yr').value.trim() || 'Year 2',
        semester: el.querySelector('#mb2-p-sem').value.trim() || 'Semester 3',
        ...(el.querySelector('#mb2-p-week')?{weeklyQuestionsGoal:Math.max(1,Math.floor(Number(el.querySelector('#mb2-p-week').value)||100))}:{}),
        dailyGoalMinutes: Number(el.querySelector('#mb2-p-goal').value) || 120,
        studyIdentityMode: el.querySelector('#mb2-p-id').value,
        hideFromLeaderboard: el.querySelector('#mb2-p-hide').checked
      });
      toast(t('تم حفظ ملفك الأكاديمي وإعداداتك', 'Profile & settings saved'));
      render();
    };
    el.querySelector('#mb2-p-theme').onclick = () => { core.savePrefs({ theme: core.getPrefs().theme === 'dark' ? 'light' : 'dark' }); applyThemeAndLang(); render(); };
    el.querySelector('#mb2-p-lang').onclick = () => { core.savePrefs({ lang: core.getPrefs().lang === 'ar' ? 'en' : 'ar' }); applyThemeAndLang(); render(); };
  }

  async function renderSearch(el) {
    const core = C();
    const results = searchQuery ? await core.globalSearch(searchQuery) : [];
    el.innerHTML = `
      <div class="mb2-panel">
        <h3>${t('البحث الشامل', 'Global Search')}</h3>
        <input class="mb2-field" id="mb2-q-input" placeholder="${t('ابحث في الملاحظات، البطاقات، المهام، الغرف، الموديولات...', 'Search notes, flashcards, tasks, rooms, modules...')}" value="${core.esc(searchQuery)}">
        <div class="mb2-list">
          ${results.length ? results.map(r => `
            <div class="mb2-item" style="cursor:pointer" data-sr="${core.esc(r.view)}">
              <div class="mb2-item-info"><b>${core.esc(r.title)}</b><small>${core.esc(r.sub)}</small></div>
              <span class="mb2-badge">${core.esc(r.type)}</span>
            </div>`).join('') : `<div class="mb2-empty">${searchQuery ? t('لا توجد نتائج مطابقة.', 'No matching results.') : t('اكتب كلمة للبحث.', 'Type to search.')}</div>`}
        </div>
      </div>
    `;
    const inp = el.querySelector('#mb2-q-input');
    inp.focus();
    inp.oninput = () => {
      searchQuery = inp.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(render, 350);
    };
    el.querySelectorAll('[data-sr]').forEach(row => {
      row.onclick = () => { activeView = row.dataset.sr; render(); };
    });
  }

  function renderNotifications(el) {
    const core = C();
    const list = core.getNotifications();
    el.innerHTML = `
      <div class="mb2-panel">
        <h3><span>${t('الإشعارات', 'Notifications')}</span><button type="button" class="mb2-btn sm" id="mb2-ntf-read">${t('تحديد الكل كمقروء', 'Mark all read')}</button></h3>
        ${list.length ? `<div class="mb2-list">${list.map(n => `
          <div class="mb2-item"><div class="mb2-item-info"><b>${n.read ? '' : '● '}${core.esc(n.message)}</b><small>${new Date(n.createdAt).toLocaleString()}</small></div><span class="mb2-badge">${core.esc(n.type)}</span></div>`).join('')}</div>`
          : `<div class="mb2-empty">${t('لا توجد إشعارات حالياً.', 'No notifications yet.')}</div>`}
      </div>
    `;
    el.querySelector('#mb2-ntf-read').onclick = () => { core.markAllNotificationsRead(); render(); };
  }

  async function render() {
    disposeView();
    document.getElementById('mb2-sidebar')?.classList.remove('mobile-open');
    renderNav();
    const previous = document.getElementById('mb2-content');
    if (!previous) return;
    const el = previous.cloneNode(false);
    previous.replaceWith(el);
    el.setAttribute('aria-busy', 'true');
    el.textContent = t('جارٍ التحميل…', 'Loading…');
    const titleEl = document.getElementById('mb2-topbar-title');
    if (!el) return;
    const item = NAV_ITEMS.find(x => x.id === activeView);
    if (titleEl) titleEl.textContent = item ? label(item) : activeView;

    const views = {
      'Dashboard': renderDashboard,
      'Question Bank': el => libraryAccess() ? openLegacyView('modules') : renderPaywall(el),
      'Exam Simulator': el => renderQuestionBankHub(el,'exam'),
      'Learning Hub': renderLearningHub,
      'MedBank AI': renderMedBankAI,
      'Focus Mode': renderFocusMode,
      'Study Planner': renderPlanner,
      'My Workspace': renderWorkspace,
      'PDF Reader': renderBooks,
      'Personal Notes': renderNotes,
      'Flashcards': renderFlashcards,
      'Practical & Oral': renderPracticalCenter,
      'Analytics': renderAnalytics,
      'Study Rooms': renderStudyRooms,
      'Challenges': renderChallenges,
      'Subscription': renderSubscription,
      'Settings': renderSettings,
      'Search': renderSearch,
      'Notifications': renderNotifications
    };
    const fn = views[activeView] || renderDashboard;
    try {
      await fn(el);
      const focusLink=el.querySelector('#mb2-plan-focus');
      if(focusLink)focusLink.onclick=()=>openShell('Focus Mode');
    } catch (error) {
      if (!el.isConnected) return;
      console.warn('Study view unavailable', error.code || error.name);
      el.innerHTML = `<div class="mb2-panel" role="alert">
        <p>${t('تعذّر تحميل بياناتك. راجع الاتصال وصلاحيات الحساب.', 'Unable to load your data. Check connection and account permissions.')}</p>
        <button class="mb2-btn primary" id="mb2-retry">${t('إعادة المحاولة','Retry')}</button>
        <button class="mb2-btn" id="mb2-bank">${t('بنك الأسئلة','Question Bank')}</button></div>`;
      el.querySelector('#mb2-retry').onclick = render;
      el.querySelector('#mb2-bank').onclick = () => openShell('Question Bank');
    } finally {
      el.removeAttribute('aria-busy');
    }
  }

  window.MB2Shell = {
    sessionChanged,
    back() {
      if (!document.getElementById('mb2-shell')?.classList.contains('mb2-open')) return false;
      if (activeView === 'Dashboard') return false;
      openShell('Dashboard');
      return true;
    },
    open: openShell,
    closeToLegacy: closeShellToLegacy,
    go: view => { activeView = view; openShell(view); }
  };
})();
