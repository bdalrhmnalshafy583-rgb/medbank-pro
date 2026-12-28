/* MedBank Pro 2.0 — Core State, SM-2, Schedule Generator, Analytics & Search
 * Firestore-backed study rooms (zero localStorage), zero fabricated stats,
 * zero paid dependencies, Firestore-sync-ready schema.
 */
(function (root) {
  'use strict';

  let auth, db;
  function initialize(firebase) {
    auth = firebase.auth();
    db = firebase.firestore();
  }

  function owner() {
    const id = auth?.currentUser?.uid;
    if (!id || !db) throw new Error('Authentication required');
    return id;
  }

  function checkSession(id) {
    if (id !== owner()) throw new Error('Session changed');
  }

  function scoped(key) {
    return key + ':' + (auth?.currentUser?.uid || 'guest');
  }

  const KEYS = {
    profile: 'medbank_profile_v1',
    prefs: 'medbank_prefs_v1',
    focusSessions: 'medbank_focus_sessions_v1',
    timerState: 'medbank_timer_state_v1',
    schedules: 'medbank_schedules_v1',
    tasks: 'medbank_tasks_v1',
    exams: 'medbank_exams_v1',
    notes: 'medbank_notes_v1',
    decks: 'medbank_decks_v1',
    workspace: 'medbank_workspace_v1',
    notifications: 'medbank_notifications_v1'
  };

  async function records(col, id) {
    const result = await col.where('owner', '==', id).get();
    checkSession(id);
    return result.docs.map(doc => ({ ...doc.data(), id: doc.id }));
  }

  function saveRow(batch, col, row, id) {
    if (row.owner != null && row.owner !== id) throw new Error('Owner mismatch');
    const { id: key, cards, ...fields } = row;
    if (!key || key.includes('/')) throw new Error('Invalid record ID');
    const ref = col.doc(key);
    batch.set(ref, { ...fields, owner: id }, { merge: true });
    return ref;
  }

  async function saveRows(name, rows, id = owner()) {
    checkSession(id);
    const batch = db.batch();
    for (const row of rows) {
      const ref = saveRow(batch, db.collection(name), row, id);
      if (name === 'decks') {
        for (const card of row.cards || []) saveRow(batch, ref.collection('cards'), card, id);
      }
    }
    await batch.commit();
    checkSession(id);
    return true;
  }

  async function removeRow(name, row) {
    const id = owner();
    if (row.owner !== id || !row.id || row.id.includes('/')) throw new Error('Invalid record');
    await db.collection(name).doc(row.id).delete();
    checkSession(id);
  }

  function safeRead(key, fallback) {
    try {
      const raw = localStorage.getItem(scoped(key));
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function safeWrite(key, value) {
    try {
      localStorage.setItem(scoped(key), JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  // Store pending writes per account. Never infer ownership from unscoped legacy storage.
  const pendingKey = 'mb2_pending_v1';
  const syncing = new Map();
  function queueStudyWrite(type, key, data) {
    const id = owner();
    const pending = safeRead(pendingKey, {});
    const path = type + '/' + key;
    pending[path] = { type, key, data: { ...pending[path]?.data, ...data }, revision: uid('rev') };
    if (!safeWrite(pendingKey, pending)) throw new Error('Storage unavailable');
    void syncPending().catch(() => root.dispatchEvent?.(new Event('study-sync-pending')));
  }

  async function syncPending() {
    const id = owner();
    if (syncing.has(id)) return syncing.get(id);
    const work = async () => {
      while (true) {
        checkSession(id);
        const entry = Object.entries(safeRead(pendingKey, {}))[0];
        if (!entry) return;
        const [path, { type, key, data, revision }] = entry;
        if (!['settings','focus','schedules'].includes(type) || !key || key.includes('/')) throw new Error('Invalid sync record');
        await db.collection('users').doc(id).collection(type).doc(key).set(data, { merge: true });
        checkSession(id);
        const pending = safeRead(pendingKey, {});
        if (pending[path]?.revision === revision) {
          delete pending[path];
          if (!safeWrite(pendingKey, pending)) throw new Error('Storage unavailable');
        }
      }
    };
    const result = work().finally(() => syncing.delete(id));
    syncing.set(id, result);
    return result;
  }

  async function restoreStudyState() {
    const id = owner();
    await syncPending();
    checkSession(id);
    const ref = db.collection('users').doc(id);
    const [prefs, profile, focus, schedules] = await Promise.all([
      ref.collection('settings').doc('prefs').get(),
      ref.collection('settings').doc('profile').get(),
      ref.collection('focus').orderBy('completedAt','desc').limit(500).get(),
      ref.collection('schedules').orderBy('createdAt','desc').limit(30).get()
    ]);
    checkSession(id);
    const pending = safeRead(pendingKey, {});
    for (const [key, doc] of [['prefs', prefs], ['profile', profile]]) {
      if (doc.exists && !pending['settings/' + key]) safeWrite(KEYS[key], doc.data());
    }
    const plans = new Map(getSchedules().map(s => [s.id,s]));
    for (const doc of schedules.docs) {
      const plan = doc.data();
      if (Array.isArray(plan.blocks) && !pending['schedules/' + doc.id] &&
          (!plans.has(doc.id) || plan.updatedAt > plans.get(doc.id).updatedAt)) {
        plans.set(doc.id,{...plan,id:doc.id});
      }
    }
    safeWrite(KEYS.schedules,[...plans.values()].sort((a,b)=>b.createdAt-a.createdAt).slice(0,30));
    const all = new Map(getFocusSessions().map(s => [s.id,s]));
    for (const doc of focus.docs) {
      const data = doc.data();
      if (Number.isFinite(data.durationMinutes)) all.set(doc.id,{...data,id:doc.id});
    }
    safeWrite(KEYS.focusSessions, [...all.values()].sort((a,b)=>b.completedAt-a.completedAt).slice(0,500));
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function todayKey(ts = Date.now()) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Default multi-university profile (backward compatible with existing accounts)
  function getProfile() {
    return Object.assign({
      displayName: '',
      university: 'Default University',
      faculty: 'Medicine',
      program: 'MBBCh / MD',
      academicYear: 'Year 2',
      semester: 'Semester 3',
      dailyGoalMinutes: 120,
      weeklyQuestionsGoal: 100,
      hideFromLeaderboard: false,
      studyIdentityMode: 'name', // 'name' | 'nickname' | 'anonymous'
      nickname: '',
      history: []
    }, safeRead(KEYS.profile, {}));
  }

  function saveProfile(patch) {
    const next = Object.assign(getProfile(), patch);
    safeWrite(KEYS.profile, next);
    queueStudyWrite('settings', 'profile', patch);
    return next;
  }

  function getPrefs() {
    return Object.assign({
      theme: 'dark', // 'dark' | 'light'
      lang: 'ar',    // 'ar' | 'en'
      notificationsEnabled: true,
      soundEnabled: true,
      sidebarCollapsed: false
    }, safeRead(KEYS.prefs, {}));
  }

  function savePrefs(patch) {
    const next = Object.assign(getPrefs(), patch);
    safeWrite(KEYS.prefs, next);
    queueStudyWrite('settings', 'prefs', patch);
    return next;
  }

  // Safe localStorage cache refresh (preserves ALL mb2_* and user data!)
  function safeUpdateBuildId(newBuildId) {
    try {
      const stored = localStorage.getItem('medbank_build_id');
      if (stored && stored !== newBuildId) {
        if ('caches' in window) {
          caches.keys().then(names => names.forEach(n => {
            if (n.startsWith('medbank-pro-v') && n !== newBuildId) caches.delete(n);
          }));
        }
      }
      localStorage.setItem('medbank_build_id', newBuildId);
      localStorage.setItem('medbank_app_version', newBuildId);
    } catch {}
  }

  // ---- Focus Mode / Pomodoro (timestamp-based, duplicate-safe) ----
  function getFocusSessions() { return safeRead(KEYS.focusSessions, []); }

  function recordFocusSession({ id, mode, durationMinutes, subject, lecture, completedAt }) {
    if (!durationMinutes || durationMinutes < 1) return null; // anti-abuse minimum
    const sessions = getFocusSessions();
    const sid = id || uid('foc');
    if (sessions.some(s => s.id === sid)) return null; // prevent duplicates
    const entry = {
      id: sid,
      mode: mode || 'focus',
      durationMinutes: Math.round(durationMinutes),
      subject: subject || 'General',
      lecture: lecture || '',
      completedAt: completedAt || Date.now(),
      day: todayKey(completedAt || Date.now())
    };
    queueStudyWrite('focus', sid, entry);
    sessions.unshift(entry);
    safeWrite(KEYS.focusSessions, sessions.slice(0, 500));
    addNotification(`Focus session completed: ${entry.durationMinutes} min (${entry.subject})`, 'focus');
    return entry;
  }

  function elapsedFocusMinutes(state, now = Date.now()) {
    const remaining = state.running ? Math.max(0, Math.ceil((state.endTimeMs - now) / 1000)) : state.remainingSeconds;
    return Math.floor(Math.max(0, state.durationSeconds - remaining) / 60);
  }

  function getTimerState() { return safeRead(KEYS.timerState, null); }
  function saveTimerState(state) { safeWrite(KEYS.timerState, state); }
  function clearTimerState() { try { localStorage.removeItem(scoped(KEYS.timerState)); } catch {} }

  // ---- Deterministic Automatic Study Schedule Generator ----
  // Generates a full timed plan (e.g., 6h) with focus blocks, short/long breaks,
  // revision periods, lecture assignments, and flexible buffer. Zero paid AI!
  function generateStudySchedule({
    totalMinutes = 360,
    lectures = [],
    subjects = [],
    focusMinutes = 50,
    shortBreakMinutes = 10,
    longBreakMinutes = 20,
    longBreakEvery = 3,
    includeRevision = true,
    startTimeMs = Date.now(),
    netStudy = false
  } = {}) {
    const target = Math.round(Math.max(25, Math.min(960, Number(totalMinutes) || 360)));
    let total = target;
    const focus = Math.max(15, Math.min(total, 120, Number(focusMinutes) || 50));
    const sBreak = Math.max(5, Math.min(30, Number(shortBreakMinutes) || 10));
    const lBreak = Math.max(10, Math.min(60, Number(longBreakMinutes) || 20));
    const revisionTarget = includeRevision && total >= 125 ? Math.min(60, Math.floor(total * 0.12)) : 0;

    const cleanLectures = lectures.map(s => String(s).trim()).filter(Boolean);
    const cleanSubjects = subjects.map(s => String(s).trim()).filter(Boolean);

    // For a study goal, breaks extend the clock without reducing study time.
    if (netStudy) {
      const blocks = [];
      let clock = 0, remaining = target - revisionTarget, count = 0;
      const topics = cleanLectures.length ? cleanLectures : cleanSubjects;
      function add(type,title,durationMinutes) {
        blocks.push({id:uid('blk'),type,title,durationMinutes,startOffsetMin:clock,
          endOffsetMin:clock+durationMinutes,completed:false});
        clock += durationMinutes;
      }
      while (remaining > 0) {
        const minutes = Math.min(remaining, Math.floor(focus));
        add('focus',topics[count % topics.length] || 'Study Block ' + (count+1),minutes);
        remaining -= minutes;
        count++;
        if (remaining || revisionTarget) {
          const long = count % longBreakEvery === 0;
          add('break',long ? 'Long Break' : 'Short Break',Math.round(long ? lBreak : sBreak));
        }
      }
      if (revisionTarget) add('revision','Active Recall & Question Revision',revisionTarget);
      return {id:uid('sch'),createdAt:Date.now(),startTimeMs,totalScheduleMinutes:clock,
        totalFocusMinutes:target-revisionTarget,totalBreakMinutes:clock-target,
        totalRevisionMinutes:revisionTarget,flexibleMinutes:0,activeIndex:0,status:'ready',blocks};
    }

    const blocks = [];
    let elapsed = 0;
    let focusCount = 0;
    let lectureIdx = 0;

    while (elapsed + focus <= total - revisionTarget) {
      const label = cleanLectures.length
        ? cleanLectures[lectureIdx % cleanLectures.length]
        : (cleanSubjects.length ? cleanSubjects[lectureIdx % cleanSubjects.length] : `Study Block ${focusCount + 1}`);
      lectureIdx++;
      focusCount++;

      blocks.push({
        id: uid('blk'),
        type: 'focus',
        title: label,
        durationMinutes: focus,
        startOffsetMin: elapsed,
        endOffsetMin: elapsed + focus,
        completed: false
      });
      elapsed += focus;

      const breakDur = (focusCount % longBreakEvery === 0) ? lBreak : sBreak;
      if (elapsed + breakDur <= total - revisionTarget) {
        blocks.push({
          id: uid('blk'),
          type: 'break',
          title: (focusCount % longBreakEvery === 0) ? 'Long Break' : 'Short Break',
          durationMinutes: breakDur,
          startOffsetMin: elapsed,
          endOffsetMin: elapsed + breakDur,
          completed: false
        });
        elapsed += breakDur;
      }
    }

    if (includeRevision && revisionTarget >= 15 && elapsed + revisionTarget <= total) {
      blocks.push({
        id: uid('blk'),
        type: 'revision',
        title: 'Active Recall & Question Revision',
        durationMinutes: revisionTarget,
        startOffsetMin: elapsed,
        endOffsetMin: elapsed + revisionTarget,
        completed: false
      });
      elapsed += revisionTarget;
    }

    const remainingFlex = total - elapsed;
    if (remainingFlex > 0) {
      blocks.push({
        id: uid('blk'),
        type: 'flex',
        title: 'Flexible Buffer / Review',
        durationMinutes: remainingFlex,
        startOffsetMin: elapsed,
        endOffsetMin: total,
        completed: false
      });
    }

    const totalFocusMinutes = blocks.filter(b => b.type === 'focus').reduce((s, b) => s + b.durationMinutes, 0);
    const totalBreakMinutes = blocks.filter(b => b.type === 'break').reduce((s, b) => s + b.durationMinutes, 0);
    const totalRevisionMinutes = blocks.filter(b => b.type === 'revision').reduce((s, b) => s + b.durationMinutes, 0);

    return {
      id: uid('sch'),
      createdAt: Date.now(),
      startTimeMs,
      totalScheduleMinutes: total,
      totalFocusMinutes,
      totalBreakMinutes,
      totalRevisionMinutes,
      flexibleMinutes: remainingFlex,
      activeIndex: 0,
      status: 'ready', // ready | active | paused | completed
      blocks
    };
  }

  function getSchedules() { return safeRead(KEYS.schedules, []); }
  function saveSchedule(schedule) {
    schedule.updatedAt = Date.now();
    queueStudyWrite('schedules', schedule.id, schedule);
    const list = getSchedules();
    const idx = list.findIndex(s => s.id === schedule.id);
    if (idx >= 0) list[idx] = schedule; else list.unshift(schedule);
    safeWrite(KEYS.schedules, list.slice(0, 30));
    return schedule;
  }

  // ---- Study Planner (Tasks & Exams) ----
  async function getTasks() {
    const tasks = await records(db.collection('tasks'), owner());
    return tasks.sort((a,b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  }
  const saveTasks = (rows, id) => saveRows('tasks', rows, id);
  const deleteTask = row => removeRow('tasks', row);

  function recordAnswer(correct) {
    const stats = safeRead('medbank_stats_v1', {});
    safeWrite('medbank_stats_v1', { answered: (Number(stats.answered) || 0) + 1,
      correct: (Number(stats.correct) || 0) + Number(correct === true) });
  }

  async function recordResult(moduleId, correct, total) {
    if (!Number.isInteger(total) || total < 1 || !Number.isInteger(correct) || correct < 0 || correct > total)
      throw new Error('Invalid exam score');
    await saveRows('examResults', [{ id: uid('result'), moduleId, correct, total, completedAt: Date.now() }]);
  }

  async function getResults() {
    const results = await records(db.collection('examResults'), owner());
    return results.sort((a,b) => b.completedAt - a.completedAt);
  }

  async function addTask(task) {
    const item = {
      id: uid('tsk'),
      title: String(task.title || '').trim(),
      subject: task.subject || 'General',
      dueDate: task.dueDate || todayKey(),
      priority: task.priority || 'medium', // high | medium | low
      durationMinutes: Number(task.durationMinutes) || 30,
      recurrence: task.recurrence || 'none', // none | daily | weekly
      done: false,
      createdAt: Date.now()
    };
    if (!item.title) return null;
    item.owner = owner();
    await saveTasks([item]);
    return item;
  }

  async function getExams() {
    const rows = await records(db.collection('exams'), owner());
    return rows.sort((a, b) => a.date.localeCompare(b.date));
  }
  const saveExams = (rows, id) => saveRows('exams', rows, id);
  async function addExam(exam) {
    const title = String(exam.title || '').trim();
    if (!title || !exam.date) return null;
    const item = { id: uid('exm'), title, subject: exam.subject || 'General',
      date: exam.date, owner: owner(), createdAt: Date.now() };
    await saveExams([item]);
    return item;
  }

  const getNotes = () => records(db.collection('notes'), owner());
  const saveNotes = (rows, id) => saveRows('notes', rows, id);
  const deleteNote = note => removeRow('notes', note);

  async function upsertNote(note) {
    const id = owner();
    const now = Date.now();
    const data = { ...note, id: note.id || uid('nte'), updatedAt: now,
      title: String(note.title || '').trim(), body: String(note.body || ''),
      folder: note.folder || 'General' };
    if (!note.id) {
      data.createdAt = now;
      await saveNotes([data]);
    } else {
      const ref = db.collection('notes').doc(note.id);
      await db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        checkSession(id);
        if (!snap.exists || snap.data().owner !== id ||
            snap.data().updatedAt !== note.updatedAt) throw new Error('Note changed');
        tx.update(ref, { title: data.title, body: data.body, folder: data.folder, updatedAt: now });
      });
    }
    checkSession(id);
    return { ...data, owner: id };
  }

  // ---- Flashcards & SM-2 Spaced Repetition ----
  function sm2Review(card, quality) {
    // quality: 0 (Again), 3 (Hard), 4 (Good), 5 (Easy)
    const q = Number(quality);
    let reps = card.reps || 0;
    let interval = card.interval || 0;
    let ease = card.ease || 2.5;

    if (q < 3) {
      reps = 0;
      interval = 1;
    } else {
      if (reps === 0) interval = 1;
      else if (reps === 1) interval = 6;
      else interval = Math.round(interval * ease);
      reps += 1;
    }
    ease = Math.max(1.3, Number((ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2)));
    const dueAt = Date.now() + interval * 86400000;
    return Object.assign({}, card, {
      reps,
      interval,
      ease,
      dueAt,
      lastReviewedAt: Date.now(),
      reviews: (card.reviews || 0) + 1
    });
  }

  async function getDecks() {
    const id = owner();
    const decks = await records(db.collection('decks'), id);
    return Promise.all(decks.map(async deck => ({
      ...deck, cards: await records(db.collection('decks').doc(deck.id).collection('cards'), id)
    })));
  }
  const saveDecks = (rows, id) => saveRows('decks', rows, id);

  async function addDeck(name, moduleId = 'general') {
    const clean = String(name || '').trim();
    if (!clean) return null;
    const deck = { id: uid('dck'), owner: owner(), name: clean, moduleId, cards: [], createdAt: Date.now() };
    await saveDecks([deck]);
    return deck;
  }

  async function reviewCard(deckId, card, quality) {
    const id = owner();
    const ref = db.collection('decks').doc(deckId).collection('cards').doc(card.id);
    await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      checkSession(id);
      if (!snap.exists || snap.data().owner !== id || snap.data().reviews !== card.reviews)
        throw new Error('Card changed');
      tx.update(ref, sm2Review(snap.data(), quality));
    });
    checkSession(id);
  }

  async function addCard(deckId, front, back, source = 'manual') {
    if (!deckId || !front.trim() || !back.trim()) return null;
    const id = owner();
    const card = {
      id: uid('crd'),
      front: front.trim(),
      back: back.trim(),
      source, // 'manual' | 'ai-draft'
      reps: 0,
      interval: 0,
      ease: 2.5,
      dueAt: Date.now(),
      reviews: 0,
      createdAt: Date.now()
    };
    const batch = db.batch();
    saveRow(batch, db.collection('decks').doc(deckId).collection('cards'), card, id);
    await batch.commit();
    checkSession(id);
    return { ...card, owner: id };
  }

  const getWorkspaceItems = () => records(db.collection('workspace'), owner());
  const saveWorkspaceItems = (rows, id) => saveRows('workspace', rows, id);
  const deleteWorkspaceItem = row => removeRow('workspace', row);

  async function addWorkspaceItem(item) {
    const entry = {
      id: uid('wsp'),
      title: String(item.title || '').trim(),
      type: item.type || 'link', // folder | link | bookmark
      folder: item.folder || 'Root',
      url: item.url || '',
      tags: Array.isArray(item.tags) ? item.tags : [],
      favorite: false,
      createdAt: Date.now()
    };
    if (!entry.title) return null;
    entry.owner = owner();
    await saveWorkspaceItems([entry]);
    return entry;
  }

  // ---- Study Rooms (Firestore-backed, zero localStorage) ----
  function roomQueries(id, group) {
    const rooms = db.collection('rooms');
    const publicRooms = audience => rooms.where('visibility','==','public')
      .where('audience','==',audience).limit(60);
    return [publicRooms('all'), rooms.where('memberIds','array-contains',id),
      ...(group ? [publicRooms(group)] : [])];
  }

  function roomRows(snapshots) {
    const rooms = new Map();
    for (const snap of snapshots) for (const doc of snap.docs) {
      const data = doc.data();
      if (!Array.isArray(data.memberIds) || !data.members || Array.isArray(data.members)) continue;
      rooms.set(doc.id, { ...data, members: Object.values(data.members), id: doc.id, joined: data.memberIds.includes(owner()) });
    }
    return [...rooms.values()].sort((a,b) => b.createdAt - a.createdAt);
  }

  async function getRooms() {
    const id = owner();
    const snapshots = await Promise.all(roomQueries(id, await getRoomGroup()).map(q => q.get()));
    checkSession(id);
    return roomRows(snapshots);
  }

  function watchRooms(next, fail, group = '') {
    const id = owner();
    const snapshots = [];
    let live = true;
    const queries = roomQueries(id, group);
    const stops = queries.map((q, i) => q.onSnapshot(snap => {
      if (!live || auth.currentUser?.uid !== id) return;
      snapshots[i] = snap;
      if (queries.every((_, n) => snapshots[n])) next(roomRows(snapshots));
    }, fail));
    return () => { live = false; stops.forEach(stop => stop()); };
  }

  function member(label) {
    const name = String(label || 'Doctor').trim().slice(0, 32);
    return { name: !name || /@|[0-9]{7}/.test(name) ? 'Doctor' : name, joinedAt: Date.now() };
  }

  const groupRef = id => db.collection('users').doc(id).collection('settings').doc('roomGroup');
  async function getRoomGroup() {
    const id = owner();
    const snap = await groupRef(id).get();
    checkSession(id);
    return snap.data()?.group || '';
  }
  async function setRoomGroup(group) {
    if (!['men','women'].includes(group)) throw Error('Invalid group');
    const id = owner();
    await db.runTransaction(async tx => {
      const ref = groupRef(id);
      const snap = await tx.get(ref);
      checkSession(id);
      if (snap.exists && snap.data().group !== group) throw Error('Group already selected');
      if (!snap.exists) tx.set(ref,{group});
    });
    checkSession(id);
  }
  // A shared ID per group, day and seat block makes simultaneous joins atomic.
  function dailyRoomPrefix(group) {
    const date = new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).split('/').reverse().join('');
    return 'Daily' + (group==='women'?'W':'M') + date;
  }
  async function joinDailyRoom(displayLabel) {
    const id = owner();
    const group = await getRoomGroup();
    if (!['women','men'].includes(group)) throw Error('Select a group first');
    const prefix = dailyRoomPrefix(group);
    const joined = (await getRooms()).find(r=>r.joined && r.id.startsWith(prefix));
    checkSession(id);
    if (joined) return joined.id;
    for (let n=1;n<=1000;n++) {
      const ref = db.collection('rooms').doc(prefix+String(n).padStart(6,'0'));
      const placed = await db.runTransaction(async tx=>{
        const snap = await tx.get(ref);
        checkSession(id);
        if (!snap.exists) {
          tx.set(ref,{name:(group==='women'?'غرفة الطالبات':'غرفة الطلاب')+' · '+n,
            topic:'مذاكرة اليوم',owner:id,visibility:'public',audience:group,maxCapacity:20,
            members:{[id]:member(displayLabel)},memberIds:[id],createdAt:Date.now()});
          return true;
        }
        const room=snap.data();
        if(room.audience!==group || room.visibility!=='public')return false;
        if(room.memberIds.includes(id))return true;
        if(room.memberIds.length>=room.maxCapacity)return false;
        tx.update(ref,{memberIds:[...room.memberIds,id],members:{...room.members,[id]:member(displayLabel)}});
        return true;
      });
      checkSession(id);
      if(placed)return ref.id;
    }
    throw Error('All rooms full');
  }

  async function createRoom({ name, topic, visibility, displayLabel, maxCapacity = 20, audience = 'all' }) {
    const id = owner();
    if (!name.trim()) return null;
    if (!['all','men','women'].includes(audience) ||
        (audience !== 'all' && (await getRoomGroup()) !== audience)) throw Error('Room group mismatch');
    checkSession(id);
    const ref = db.collection('rooms').doc();
    const room = { name: name.trim().slice(0,80), topic: topic.trim().slice(0,120) || 'General Study',
      owner: id, audience, visibility: visibility === 'private' ? 'private' : 'public',
      maxCapacity: Math.max(2, Math.min(20, Math.floor(Number(maxCapacity) || 20))),
      members: { [id]: member(displayLabel) }, memberIds: [id], createdAt: Date.now() };
    await ref.set(room);
    checkSession(id);
    return { ...room, id: ref.id };
  }

  async function joinRoom(roomId, displayLabel, leave = false) {
    const id = owner();
    if (!/^[a-zA-Z0-9]{20}$/.test(roomId)) return { ok: false, reason: 'Invalid room code' };
    const ref = db.collection('rooms').doc(roomId);
    const result = await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      checkSession(id);
      if (!snap.exists) return { ok: false, reason: 'Room not found' };
      const room = snap.data();
      const index = room.memberIds.indexOf(id);
      if (leave && index >= 0) {
        tx.update(ref, { memberIds: room.memberIds.filter(x => x !== id),
          members: Object.fromEntries(Object.entries(room.members).filter(([key]) => key !== id)) });
      } else if (!leave && index < 0) {
        if (room.audience && room.audience !== 'all') {
          const group = await tx.get(groupRef(id));
          checkSession(id);
          if (group.data()?.group !== room.audience) return {ok:false,reason:'group'};
        }
        if (room.memberIds.length >= room.maxCapacity) return { ok: false, reason: 'Room full' };
        tx.update(ref, { memberIds: [...room.memberIds, id], members: { ...room.members, [id]: member(displayLabel) } });
      }
      return { ok: true };
    });
    checkSession(id);
    return result;
  }

  // ---- Notifications ----
  function getNotifications() { return safeRead(KEYS.notifications, []); }
  function addNotification(message, type = 'info') {
    const list = getNotifications();
    list.unshift({ id: uid('ntf'), message: String(message), type, read: false, createdAt: Date.now() });
    safeWrite(KEYS.notifications, list.slice(0, 50));
  }
  function markAllNotificationsRead() {
    const list = getNotifications().map(n => Object.assign({}, n, { read: true }));
    safeWrite(KEYS.notifications, list);
  }

  // ---- Real Student Analytics & Streak (ZERO fabricated values) ----
  async function getAnalytics() {
    const sessions = getFocusSessions();
    const now = Date.now();
    const today = todayKey(now);
    const weekAgo = now - 7 * 86400000;
    const monthAgo = now - 30 * 86400000;

    const focusOnly = sessions.filter(s => s.mode === 'focus' || s.mode === 'revision');
    const todayMinutes = focusOnly.filter(s => s.day === today).reduce((s, e) => s + e.durationMinutes, 0);
    const weekMinutes = focusOnly.filter(s => s.completedAt >= weekAgo).reduce((sum, e) => sum + e.durationMinutes, 0);
    const monthMinutes = focusOnly.filter(s => s.completedAt >= monthAgo).reduce((sum, e) => sum + e.durationMinutes, 0);

    // Study streak from distinct recorded days
    const days = new Set(focusOnly.map(s => s.day));
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const k = todayKey(now - i * 86400000);
      if (days.has(k)) streak++;
      else if (i === 0) continue; // allow streak even if student hasn't finished today's session yet
      else break;
    }

    const [decks, notes, tasks] = await Promise.all([getDecks(), getNotes(), getTasks()]);
    const totalCards = decks.reduce((s, d) => s + d.cards.length, 0);
    const dueCards = decks.reduce((s, d) => s + d.cards.filter(c => (c.dueAt || 0) <= now).length, 0);
    const totalReviews = decks.reduce((s, d) => s + d.cards.reduce((a, c) => a + (c.reviews || 0), 0), 0);

    const completedTasks = tasks.filter(t => t.done).length;
    const openTasks = tasks.filter(t => !t.done).length;
    const overdueTasks = tasks.filter(t => !t.done && t.dueDate < today).length;

    const notesCount = notes.length;

    // Pull real accuracy from legacy MedBank Pro stats if available
    let qAnswered = 0;
    let qCorrect = 0;
    try {
      const rawStats = localStorage.getItem(scoped('medbank_stats_v1'));
      if (rawStats) {
        const parsed = JSON.parse(rawStats);
        if (typeof parsed.answered === 'number') qAnswered = parsed.answered;
        if (typeof parsed.correct === 'number') qCorrect = parsed.correct;
      }
    } catch {}

    return {
      todayMinutes,
      weekMinutes,
      monthMinutes,
      totalSessions: focusOnly.length,
      streak,
      totalCards,
      dueCards,
      totalReviews,
      todayTasks: tasks.filter(task => !task.done && task.dueDate <= today),
      completedTasks,
      openTasks,
      overdueTasks,
      notesCount,
      qAnswered,
      qCorrect,
      accuracy: qAnswered > 0 ? Math.round((qCorrect / qAnswered) * 100) : null
    };
  }

  // ---- Challenges & Achievements (real activity only) ----
  async function getChallengesStatus() {
    const a = await getAnalytics();
    return [
      { id: 'c_focus_5h', title: 'Complete 5 hours of recorded focus', ar: 'أكمل 5 ساعات تركيز مسجلة', current: a.weekMinutes, target: 300, unit: 'min', xp: 200 },
      { id: 'c_cards_50', title: 'Review 50 flashcards', ar: 'راجع 50 بطاقة مراجعة', current: a.totalReviews, target: 50, unit: 'cards', xp: 150 },
      { id: 'c_streak_7', title: '7-day study streak', ar: 'سلسلة مذاكرة 7 أيام متتالية', current: a.streak, target: 7, unit: 'days', xp: 300 },
      { id: 'c_tasks_10', title: 'Complete 10 planner tasks', ar: 'أكمل 10 مهام في خطتك', current: a.completedTasks, target: 10, unit: 'tasks', xp: 120 },
      { id: 'c_q_100', title: 'Solve 100 questions', ar: 'حل 100 سؤال', current: a.qAnswered, target: 100, unit: 'Q', xp: 250 }
    ].map(c => Object.assign(c, { done: c.current >= c.target, pct: Math.min(100, Math.round((c.current / c.target) * 100)) }));
  }

  // ---- Unified Global Search ----
  async function globalSearch(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const results = [];

    const [notes, decks, items, rooms] = await Promise.all([getNotes(), getDecks(), getWorkspaceItems(), getRooms()]);
    notes.forEach(n => {
      if ((n.title + ' ' + n.body + ' ' + (n.tags || []).join(' ')).toLowerCase().includes(q)) {
        results.push({ type: 'note', title: n.title, sub: `Note • ${n.folder}`, view: 'Personal Notes' });
      }
    });
    decks.forEach(d => {
      if (d.name.toLowerCase().includes(q)) {
        results.push({ type: 'deck', title: d.name, sub: `Flashcard Deck • ${d.cards.length} cards`, view: 'Flashcards' });
      }
      d.cards.forEach(c => {
        if ((c.front + ' ' + c.back).toLowerCase().includes(q)) {
          results.push({ type: 'card', title: c.front.slice(0, 60), sub: `Card • ${d.name}`, view: 'Flashcards' });
        }
      });
    });
    (await getTasks()).forEach(t => {
      if ((t.title + ' ' + t.subject).toLowerCase().includes(q)) {
        results.push({ type: 'task', title: t.title, sub: `Task • Due ${t.dueDate}`, view: 'Study Planner' });
      }
    });
    items.forEach(w => {
      if ((w.title + ' ' + w.folder).toLowerCase().includes(q)) {
        results.push({ type: 'workspace', title: w.title, sub: `Workspace • ${w.type}`, view: 'My Workspace' });
      }
    });
    rooms.forEach(r => {
      if ((r.name + ' ' + r.topic).toLowerCase().includes(q)) {
        results.push({ type: 'room', title: r.name, sub: `Study Room • ${r.members.length}/${r.maxCapacity}`, view: 'Study Rooms' });
      }
    });

    for (const mod of root.studyModules?.() || []) {
      if (mod.name.toLowerCase().includes(q)) {
        results.push({ type: 'module', title: mod.name, sub: 'Question Bank Module', view: 'Learning Hub' });
      }
    }

    return results.slice(0, 30);
  }

  root.MB2Core = {
    KEYS,
    uid,
    todayKey,
    esc,
    safeUpdateBuildId,
    getProfile,
    saveProfile,
    getPrefs,
    savePrefs,
    getFocusSessions,
    recordFocusSession,
    elapsedFocusMinutes, getTimerState,
    saveTimerState,
    clearTimerState,
    generateStudySchedule,
    getSchedules,
    saveSchedule,
    getTasks,
    saveTasks, deleteTask, scoped, recordAnswer, recordResult, getResults,
    addTask,
    getExams,
    saveExams,
    addExam,
    initialize, restoreStudyState, syncPending, deleteNote, deleteWorkspaceItem, reviewCard,
    getNotes,
    saveNotes,
    upsertNote,
    sm2Review,
    getDecks,
    saveDecks,
    addDeck,
    addCard,
    getWorkspaceItems,
    saveWorkspaceItems,
    addWorkspaceItem,
    getRooms,
    watchRooms,
    getRoomGroup,
    setRoomGroup,
    dailyRoomPrefix,
    joinDailyRoom,
    createRoom,
    joinRoom,
    getNotifications,
    addNotification,
    markAllNotificationsRead,
    getAnalytics,
    getChallengesStatus,
    globalSearch
  };
})(typeof window !== 'undefined' ? window : globalThis);
