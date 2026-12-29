/* Bank transport is read-only. Never replay activation, binding or admin requests. */
(function (root) {
  'use strict';
  const messages = {
    400: 'بيانات الجهاز غير مكتملة. افتح المنصة في المتصفح الذي سجّلت منه.',
    401: 'انتهت جلسة الدخول. سجّل الدخول من جديد.',
    403: 'راجع صلاحية الاشتراك والجهاز المسجل لهذا الموديول.',
    404: 'مسار بنك الأسئلة غير متاح على هذا الإصدار.',
    405: 'خدمة الأسئلة غير متصلة بهذا الإصدار من المنصة.',
    429: 'طلبات كثيرة. انتظر دقيقة ثم أعد المحاولة.',
    503: 'خدمة بنك الأسئلة غير متاحة مؤقتًا.',
    format: 'وصلت بيانات غير مكتملة من خدمة الأسئلة.',
    offline: 'الاتصال بالإنترنت مقطوع. سنحاول عند عودته.',
    timeout: 'استغرق تحميل الأسئلة وقتًا طويلًا.',
    network: 'تعذّر الاتصال بخدمة الأسئلة.'
  };
  function failure(code) {
    return Object.assign(new Error(messages[code] || 'تعذّر تحميل بنك الأسئلة من الخادم.'), { code });
  }
  async function readBank(id, current, device, sleep = ms => new Promise(resolve => setTimeout(resolve, ms))) {
    const user = current();
    if (!user) throw failure(401);
    const uid = user.uid;
    // Transport only: the server decides semester-2 access (admin switches).
    if (!/^(cvs|renal|git|metabolism|endocrine|reproductive|others)$/.test(id)) throw failure(403);
    let refresh = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (current()?.uid !== uid) throw failure(401);
      if (root.navigator?.onLine === false) throw failure('offline');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      try {
        const token = await user.getIdToken(refresh);
        refresh = false;
        if (current()?.uid !== uid) throw failure(401);
        const response = await root.fetch('/api/bank/' + id, {
          method: 'POST', cache: 'no-store', redirect: 'error', signal: controller.signal,
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-Device-Id': device }
        });
        if (!response.ok) throw failure(response.status);
        const bank = await response.json();
        if (current()?.uid !== uid) throw failure(401);
        if (!Array.isArray(bank?.questions) || !Array.isArray(bank.written) ||
            !(bank.questions.length || bank.written.length)) throw failure('format');
        return bank;
      } catch (err) {
        const code = controller.signal.aborted ? 'timeout' : err instanceof SyntaxError ? 'format'
          : typeof err.code === 'number' || err.code === 'format' ? err.code : 'network';
        if (code === 401 && !attempt) { refresh = true; continue; }
        if (attempt === 2 || !['timeout','network',408,500,502,503,504,520,522,524].includes(code)) throw failure(code);
      } finally {
        clearTimeout(timer);
      }
      await sleep(500 * (attempt + 1));
    }
  }

  function status(box, error, retry) {
    box.replaceChildren();
    const text = document.createElement('p');
    text.textContent = error ? error.message + ' (' + String(error.code || 'bank') + ')' : 'جارٍ تحميل بنك الأسئلة…';
    box.setAttribute('role', error ? 'alert' : 'status');
    box.append(text);
    if (!error) return;
    const button = document.createElement('button');
    button.className = 'mb2-btn primary';
    button.textContent = 'إعادة المحاولة';
    button.onclick = () => { button.disabled = true; retry(); };
    box.append(button);
    if (error.code === 'offline') root.addEventListener('online', () => {
      if (button.isConnected && !button.disabled) button.click();
    }, {once:true});
  }
  root.StudyBank = {readBank, status};
})(globalThis);
