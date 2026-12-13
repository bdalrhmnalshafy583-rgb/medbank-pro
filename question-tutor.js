(() => {
  const panel = document.createElement('section');
  panel.id = 'question-tutor';
  panel.className = 'question-tutor';
  panel.dir = 'rtl';
  panel.setAttribute('aria-labelledby', 'question-tutor-title');
  panel.innerHTML = `
    <header>
      <h2 id="question-tutor-title">شات السؤال</h2>
      <button type="button" class="btn btn-secondary" data-close>إغلاق</button>
    </header>
    <div class="tutor-messages" role="log" aria-label="المحادثة" tabindex="0"></div>
    <div class="tutor-prompts">
      <button type="button" class="btn btn-secondary">ليه الإجابة دي صح؟</button>
      <button type="button" class="btn btn-secondary">اشرح المفهوم الطبي</button>
      <button type="button" class="btn btn-secondary">اديني سؤال مشابه</button>
    </div>
    <form>
      <label class="tutor-input-label" for="question-tutor-input">رسالتك</label>
      <div class="tutor-composer">
        <textarea id="question-tutor-input" name="message" rows="2" maxlength="1200" dir="auto"
          placeholder="اسأل عن أي جزء في السؤال" required></textarea>
        <button class="btn btn-primary" type="submit">إرسال</button>
      </div>
      <output role="status"></output>
    </form>
  `;
  const form = panel.querySelector('form');
  const input = form.elements.message;
  const submit = form.querySelector('button');
  const status = form.querySelector('output');
  const messages = panel.querySelector('.tutor-messages');
  const prompts = Array.from(panel.querySelectorAll('.tutor-prompts button'));
  const threads = new WeakMap();
  let active;
  let trigger;

  function plainText(value, limit) {
    const template = document.createElement('template');
    template.innerHTML = String(value ?? '').replace(/<br\s*\/?>/gi, '\n');
    return template.content.textContent.trim().slice(0, limit);
  }

  function render() {
    const turns = active.pending
      ? [...active.history, { role: 'user', content: active.pending }]
      : active.history;
    messages.replaceChildren(...turns.map(turn => {
      const bubble = document.createElement('div');
      bubble.className = turn.role === 'user' ? 'tutor-student' : 'tutor-reply';
      const label = document.createElement('strong');
      label.textContent = turn.role === 'user' ? 'أنت' : 'المساعد';
      const body = document.createElement('div');
      body.dir = 'auto';
      body.textContent = turn.content;
      bubble.append(label, body);
      return bubble;
    }));
    messages.scrollTop = messages.scrollHeight;
    status.textContent = active.pending ? 'المساعد بيكتب…' : active.error;
    submit.disabled = Boolean(active.pending);
    prompts.forEach(button => { button.disabled = submit.disabled; });
  }

  function closeTutor() {
    trigger?.setAttribute('aria-expanded', 'false');
    trigger?.removeAttribute('aria-controls');
    trigger?.focus();
    trigger = null;
    panel.remove();
  }

  panel.querySelector('[data-close]').onclick = closeTutor;
  window.openQuestionTutor = (button, index, written = false) => {
    if (trigger === button && panel.isConnected) {
      closeTutor();
      return;
    }
    const question = (written ? questionTutorWritten : ACTIVE_QUESTIONS_LIST)[index];
    if (!question) return;
    const uid = firebase.auth().currentUser?.uid;
    if (!uid) {
      alert('سجّل دخولك عشان تستخدم شات السؤال.');
      return;
    }
    let thread = threads.get(question);
    if (thread?.uid !== uid) {
      thread = { uid, history: [], draft: '', pending: '', error: '' };
      threads.set(question, thread);
    }
    active = thread;
    thread.context = () => ({
      module: ACTIVE_MODULE,
      question: plainText(written ? question.title || question.q : question.q, 6000),
      options: written ? [] : question.options.map(option => plainText(option, 2000)),
      correct: question.correct,
      explanation: plainText(written ? question.modelAnswer : question.explanation, 6000),
      selected: written ? null : Number(button.closest('.q-card')?.dataset.chosenOption),
    });
    trigger?.setAttribute('aria-expanded', 'false');
    trigger?.removeAttribute('aria-controls');
    trigger = button;
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-controls', panel.id);
    button.parentElement.after(panel);
    input.value = active.draft;
    render();
    input.focus();
  };

  input.addEventListener('input', () => { active.draft = input.value; });
  prompts.forEach(button => {
    button.onclick = () => {
      input.value = button.textContent;
      input.focus();
      form.requestSubmit();
    };
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const thread = active;
    const message = input.value.trim();
    if (!message || thread.pending) return;

    thread.pending = message;
    thread.draft = '';
    thread.error = '';
    input.value = '';
    render();
    try {
      const user = firebase.auth().currentUser;
      if (user?.uid !== thread.uid) throw new Error('401');
      const token = await user.getIdToken();
      const response = await fetch('/api/question-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'X-Device-Id': getDeviceId() },
        body: JSON.stringify({
          context: thread.context(),
          history: thread.history.slice(-8),
          message,
        }),
        signal: AbortSignal.timeout(55_000),
      });
      if (!response.ok) throw new Error(String(response.status));
      const { reply } = await response.json();
      if (typeof reply !== 'string' || !reply.trim()) throw new Error('502');
      thread.history.push({ role: 'user', content: message }, { role: 'assistant', content: reply });
    } catch (error) {
      thread.error = ({
        401: 'سجّل دخولك من جديد وحاول تاني.',
        403: 'الشات متاح للحسابات المفعّلة.',
        429: 'وصلت لحد الاستخدام. جرّب بعد شوية.',
      })[error.message] || 'تعذّر الاتصال بالمساعد. حاول تاني.';
      if (!thread.draft) {
        thread.draft = message;
        if (active === thread) input.value = message;
      }
    } finally {
      thread.pending = '';
      if (active === thread && panel.isConnected) render();
    }
  });
})();
