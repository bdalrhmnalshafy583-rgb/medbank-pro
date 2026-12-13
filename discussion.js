const discussionPanel = document.createElement('dialog');
discussionPanel.className = 'discussion-panel';
discussionPanel.dir = 'rtl';
discussionPanel.innerHTML = `<header><h2>نقاش السؤال</h2><button type="button" aria-label="إغلاق">×</button></header>
<p class="thread-context"></p><section class="thread-messages" aria-live="polite"></section>
<form><label>اسمك في النقاش<input name="alias" required maxlength="32" autocomplete="off"></label>
<label>مشاركتك<textarea name="body" required maxlength="1200" rows="3"></textarea></label>
<button class="btn btn-primary">نشر المشاركة</button><output role="status"></output></form>`;
document.body.append(discussionPanel);
const discussionForm = discussionPanel.querySelector('form');
let threadMessages, stopThread;
discussionPanel.querySelector('header button').onclick = () => discussionPanel.close();
discussionPanel.addEventListener('close', () => { stopThread?.(); threadMessages = null; });
function openQuestionDiscussion(index) {
  const question = ACTIVE_QUESTIONS_LIST[index];
  const user = firebase.auth().currentUser;
  if (!user || !question) return;
  discussionPanel.querySelector('.thread-context').textContent = question.question || question.text || question.q || '';
  const list = discussionPanel.querySelector('section');
  list.textContent = 'جارٍ تحميل المشاركات…';
  discussionForm.reset();
  discussionForm.elements.alias.value = localStorage.getItem('discussion-alias-'+user.uid) || '';
  discussionForm.querySelector('output').textContent = '';
  const key = encodeURIComponent(ACTIVE_MODULE+'|'+question.id);
  threadMessages = firebase.firestore().collection('question_threads').doc(key).collection('messages');
  discussionPanel.showModal();
  stopThread = threadMessages.orderBy('created','desc').limit(50).onSnapshot(snapshot => {
    list.replaceChildren();
    if (snapshot.empty) list.textContent = 'ابدأ النقاش بسؤال أو شرح لزملائك.';
    snapshot.forEach(doc => {
      const data = doc.data(), item = document.createElement('article');
      const author = document.createElement('strong'), body = document.createElement('p');
      author.textContent = data.alias; body.textContent = data.body;
      item.append(author, body);
      const helpful = document.createElement('button');
      helpful.type = 'button';
      helpful.textContent = 'شرح مفيد';
      helpful.disabled = true;
      item.append(helpful);
      const votes = doc.ref.collection('helpful');
      async function refreshVotes() {
        const snapshot = await votes.get();
        const marked = snapshot.docs.some(vote => vote.id === user.uid);
        helpful.setAttribute('aria-pressed', String(marked));
        helpful.textContent = (marked ? '✓ شرح مفيد' : 'شرح مفيد') + ' · ' + snapshot.size;
        helpful.disabled = false;
      }
      refreshVotes().catch(() => { helpful.textContent = 'تعذر تحميل التقييم'; });
      helpful.onclick = async () => {
        helpful.disabled = true;
        try {
          const ref = votes.doc(user.uid);
          if (helpful.getAttribute('aria-pressed') === 'true') await ref.delete();
          else await ref.set({helpful:true});
          await refreshVotes();
        } catch { helpful.disabled = false; alert('تعذر حفظ التقييم. حاول مرة أخرى.'); }
      };
      if (data.author === user.uid) {
        const del = document.createElement('button'); del.textContent = 'حذف مشاركتي';
        del.onclick = async () => { if (confirm('تحذف مشاركتك؟')) try { await doc.ref.delete(); } catch { alert('تعذر الحذف. حاول مرة أخرى.'); } };
        item.append(del);
      }
      list.append(item);
    });
  }, () => { list.textContent = 'تعذر تحميل النقاش. اقفل النافذة وافتحها للمحاولة مرة أخرى.'; });
}
discussionForm.onsubmit = async event => {
  event.preventDefault();
  const user = firebase.auth().currentUser, alias = discussionForm.elements.alias.value.trim(), body = discussionForm.elements.body.value.trim();
  if (!user || !threadMessages || !alias || !body) return;
  const button = discussionForm.querySelector('button'), output = discussionForm.querySelector('output'), target = threadMessages;
  button.disabled = true;
  try {
    await target.add({ author:user.uid, alias, body, created:firebase.firestore.FieldValue.serverTimestamp() });
    localStorage.setItem('discussion-alias-'+user.uid, alias);
    if (target === threadMessages) { discussionForm.elements.body.value=''; output.textContent='تم النشر'; }
  } catch { output.textContent='تعذر النشر. حاول مرة أخرى.'; }
  finally { button.disabled=false; }
};

async function shareStudyQuestion(index) {
  const q = ACTIVE_QUESTIONS_LIST[index];
  if (!q) return;
  const text = [q.q, ...q.options.map((option, i) => String.fromCharCode(65 + i) + '. ' + option)].join('\n');
  try {
    if (navigator.share) await navigator.share({title:'MedBank Pro', text});
    else { await navigator.clipboard.writeText(text); alert('تم نسخ السؤال والاختيارات.'); }
  } catch (error) { if (error.name !== 'AbortError') alert('تعذرت مشاركة السؤال من المتصفح.'); }
}
