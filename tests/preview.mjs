// Local synthetic browser integration fixture. Keep generated preview outside public/.
import fs from 'node:fs';
const template=fs.readFileSync('public/index.html','utf8');
const preview=template.replaceAll('src="/','src="../public/').replaceAll('href="/','href="../public/')
  .replace(/<script defer src="[^"]*firebase-[^"]*"><\/script>/g,'')
  .replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="connect-src 'none'; frame-src 'none'; object-src 'none'; img-src 'self' file: data:; font-src 'self' file: data:">
    <script src="study-fixture.js"></script>
    <script>
    const failTest = message => document.documentElement.dataset.result='FAIL '+message;
    window.addEventListener('error',e=>failTest(e.message+' at '+e.lineno));
    window.addEventListener('unhandledrejection',e=>failTest(String(e.reason.stack || e.reason).slice(0,240)));
    if (location.search) window.alert = text => failTest('unexpected alert '+text);
    </script>`)
  .replace("if ('serviceWorker' in navigator) {\n      window.addEventListener('load'", "if (false) {\n      window.addEventListener('load'")
  .replace('      initFirebaseClient();',`      runStudentPreview();`)
  .replace('</body>',`<script>
async function runStudentPreview(){
  const fixture=studyFixture();
  const params=new URLSearchParams(location.search);
  const byId=id=>document.getElementById(id);
  const wait=()=>new Promise(r=>setTimeout(r,80));
  const check=(ok,label)=>{if(!ok)throw Error(label)};
  window.firebase=fixture.firebase;
  auth=fixture.auth;
  db=fixture.db;
  auth.currentUser.getIdToken=async()=> 'fixture-only';
  currentUser=auth.currentUser;
  currentUserDoc={status:'active',displayName:'Doctor',devices:[getDeviceId()],package:params.get('pkg')||'BUNDLE'};
  if(params.has('only'))currentUserDoc.visibleModules=[params.get('only')];
  MB2Core.initialize(firebase);
  let attempts=0, lastPath='';
  window.fetch=async path=>{
    if(!/^\\/api\\/bank\\/(cvs|renal)$/.test(path)) throw Error('unhandled test route');
    attempts++;
    lastPath=path;
    if(params.has('offline') || (params.has('retry') && attempts===1)) return new Response(null,{status:503});
    const sample={questions:[
      {id:1,subject:'physio',lectureId:'phys_L1',q:'Which chamber pumps blood into the aorta?',options:['Right atrium','Left ventricle','Left atrium','Right ventricle'],correct:1,explanation:'The left ventricle ejects blood through the aortic valve into the aorta.'},
      {id:2,subject:'physio',lectureId:'phys_L1',q:'Which valve lies between the left atrium and left ventricle?',options:['Mitral valve','Aortic valve','Tricuspid valve','Pulmonary valve'],correct:0}
    ],written:[{id:3,subject:'physio',lectureId:'phys_L1',title:'Describe the pathway of blood through the heart.',modelAnswer:'Practice prompt'}]};
    if(params.has('tablet')){
      const renal=path.endsWith('/renal');
      for(let i=2;i<(renal?1980:2696);i++)sample.questions.push({...sample.questions[0],id:100+i,q:'Test '+i+' '+'.'.repeat(500)});
      for(let i=1;i<(renal?332:333);i++)sample.written.push({...sample.written[0],id:5000+i});
    }
    sample.questions.forEach(q=>q.examName='Final 2025');
    return Response.json(sample);
  };
  MB2Core.savePrefs({lang:params.get('lang')||'ar',theme:params.get('theme')||'dark'});
  if(params.has('free')){
    currentUserDoc.status='pending';
    handleUserDocState(currentUserDoc);
    await wait();
    check(!PLATFORM_UNLOCKED && byId('mb2-go-focus'),'free dashboard');
    for (const view of ['Question Bank','PDF Reader','Subscription']){
      MB2Shell.open(view);await wait();check(byId('mb2-activation')&&!attempts,'protected '+view);
    }
    for(const [view,id] of [['Focus Mode','t-start'],['Exam Simulator','content'],['MedBank AI','ask'],['Study Rooms','group']]){
      MB2Shell.open(view);await wait();check(byId('mb2-'+id)&&!byId('mb2-retry')&&!byId('mb2-activation'),view);
    }
    byId('mb2-group').value='women';byId('mb2-group-save').click();await wait();
    byId('mb2-room-alias').value='Sample';
    byId('mb2-auto-room').click();await wait();
    check(byId('mb2-rooms').textContent.includes('Sample'),'quick room');
    check(!attempts,'unexpected bank request');
    currentUserDoc.status='active';currentUserDoc.subscriptionEndsAt=1;
    handleUserDocState(currentUserDoc);await wait();
    check(!PLATFORM_UNLOCKED && byId('mb2-go-focus'),'expired dashboard');
    document.documentElement.dataset.result='PASS';return;
  }
  unlockPlatform();
  await wait();
  check(byId('mb2-go-qbank'),'dashboard');
  check(document.elementFromPoint(40,25)?.closest('#mb2-shell'),'hidden header');
  check(getComputedStyle(document.querySelector('.mb2-hero h1')).color !== 'rgb(26, 29, 34)','contrast');
  const screen = params.get('view');
  if(!screen && !params.has('retry') && !params.has('smoke')){
    const badge=document.createElement('strong');
    badge.textContent='معاينة محلية • بيانات تجريبية';
    badge.style.cssText='position:fixed;bottom:0;left:0;background:#59328a;color:white;padding:3px 10px;z-index:2147483647;font:13px Arial;pointer-events:none';
    document.body.append(badge);
    return;
  }
  if(screen==='Dashboard') return;
  if(screen==='Exam') MB2Shell.open('Exam Simulator');
  else if(screen==='Books') MB2Shell.open('PDF Reader');
  else byId('mb2-go-qbank').click();
  await new Promise(r=>setTimeout(r,params.has('retry')?950:120));
  if(screen==='Books'){check(document.querySelectorAll('#mb2-content .mb2-tile').length===16,'book count');return;}
  if(screen==='Bank')return;
  if(screen!=='Exam'){
    const ids=params.has('only')?[params.get('only')]:currentUserDoc.package==='BUNDLE'?['cvs','renal']:[currentUserDoc.package.toLowerCase()];
    const folders=Array.from(document.querySelectorAll('#main-workspace .student-options button'));
    check(folders.map(b=>b.textContent.trim().toLowerCase().replace(/[^a-z]/g,'')).join()===ids.join(),'module entitlement');
    check(!attempts,'no early bank load');
    const id=ids.at(-1);
    folders.at(-1).click();await wait();
    if(screen==='Menu')return;
    const options=document.querySelectorAll('#main-workspace .student-options button');
    check(options.length===10 && options[0].textContent.includes('امتحانات السنين السابقة'),'legacy menu');
    options[0].click();await new Promise(r=>setTimeout(r,params.has('retry')?1100:120));
    check(lastPath==='/api/bank/'+id,'wrong module');
    check(byId('main-workspace').textContent.includes('2025'),'past exam folder');
    check(document.documentElement.scrollWidth<=innerWidth+1,'overflow');
    if(screen==='Archive')return;
    document.querySelector('#main-workspace .master-folder-card').click();await wait();
    document.querySelector('#study-modes-modal .study-mode-card').click();await wait();
  } else {
  check(byId('mb2-start') && !byId('mb2-filters').hidden,'bank loading');
  if(params.has('tablet')){
    check(lastPath==='/api/bank/cvs','CVS request');
    check(document.documentElement.scrollWidth<=innerWidth+1,'tablet bank overflow');
    if(params.has('renal')){
      byId('mb2-module').value='renal';
      byId('mb2-module').dispatchEvent(new Event('change'));
      await wait();
      check(lastPath==='/api/bank/renal' && !byId('mb2-filters').hidden,'renal request');
    }
  }
  byId('mb2-start').click();await wait();
  }
  check(byId('qcard-0') && !byId('mb2-shell').classList.contains('mb2-open'),'session');
  if(screen==='Question'||screen==='Exam'){document.documentElement.dataset.result='PASS';return;}
  byId('opt-btn-0-1').click();
  check(byId('opt-btn-0-1').classList.contains('correct'),'grade');
  nextQuestion();
  check(byId('qcard-1'),'next');
  prevQuestion();
  check(byId('opt-btn-0-1').disabled,'restore');
  check(attempts===1+Number(params.has('retry'))+Number(params.has('renal')),'request count');
  if(params.has('tablet'))check(document.documentElement.scrollWidth<=innerWidth+1,'tablet player overflow');
  if(!document.documentElement.dataset.result)document.documentElement.dataset.result='PASS';
}
</script></body>`);
fs.writeFileSync('tests/student-preview.local.html',preview);

