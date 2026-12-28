const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const fixture = require('./study-fixture');
function setup() {
  const f = fixture(), storage = new Map();
  const context = { localStorage: { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v), removeItem: k => storage.delete(k) } };
  vm.runInNewContext(fs.readFileSync('public/js/medbank-v2-core.js','utf8'), context);
  const core = context.MB2Core;
  core.initialize(f.firebase);
  return { ...f, core, storage };
}
test('daily room fills 20 seats, separates groups and reuses vacant seats',async()=>{
  const {core:c,auth}=setup();
  await assert.rejects(c.joinDailyRoom('First'));
  const seats=[];
  for(let n=0;n<=20;n++){
    auth.currentUser.uid='member'+n;
    await c.setRoomGroup('women');
    seats.push(await c.joinDailyRoom('Alias'+n));
  }
  assert.equal(seats[0].length,20);
  assert.equal(seats[5],seats[0]);
  assert.equal(seats[19],seats[0]);
  assert.notEqual(seats[20],seats[0]);
  assert.equal(await c.joinDailyRoom('again'),seats[20]);
  auth.currentUser.uid='member1';
  await c.joinRoom(seats[0],'Alias1',true);
  auth.currentUser.uid='next';
  await c.setRoomGroup('women');
  assert.equal(await c.joinDailyRoom('Other'),seats[0]);
  auth.currentUser.uid='another';
  await c.setRoomGroup('men');
  assert.equal((await c.getRooms()).length,0);
  assert.notEqual(await c.joinDailyRoom('Other'),seats[0]);
});
test('notes: create, update, conflict, delete and account isolation', async () => {
  const { core:c, auth } = setup();
  const note = await c.upsertNote({ title:'A', body:'old' });
  await c.upsertNote({ ...note, body:'new' });
  await assert.rejects(c.upsertNote({ ...note, updatedAt:0 }), /changed/);
  assert.equal((await c.getNotes())[0].body, 'new');
  auth.currentUser.uid='student-b';
  assert.equal((await c.getNotes()).length,0);
  await assert.rejects(c.deleteNote(note));
  await assert.rejects(c.saveNotes([note]));
  auth.currentUser.uid='student-a';
  await c.deleteNote(note);
  assert.equal((await c.getNotes()).length,0);
});
test('failed writes, signout and in-flight account changes never report success', async () => {
  const { db, core:c, auth } = setup();
  db.fail = true;
  await assert.rejects(c.addDeck('test'), /offline/);
  const pending = c.getNotes();
  auth.currentUser = null;
  await assert.rejects(pending);
  await assert.rejects(c.addExam({ title:'X',date:'2027-01-01' }));
});
test('deck hydration, single card review and asynchronous analytics, challenges and search', async () => {
  const { core:c } = setup();
  const d = await c.addDeck('Renal');
  const card = await c.addCard(d.id,'Clearance','Review');
  assert.equal((await c.getAnalytics()).dueCards,1);
  await c.reviewCard(d.id,card,4);
  await assert.rejects(c.reviewCard(d.id,card,4));
  assert.equal((await c.getDecks())[0].cards[0].reviews,1);
  assert.equal((await c.getAnalytics()).dueCards,0);
  assert.equal((await c.getChallengesStatus()).find(i=>i.id==='c_cards_50').current,1);
  assert.equal((await c.globalSearch('clearance'))[0].type,'card');
  await c.upsertNote({title:'Heart'});
  assert.equal((await c.globalSearch('heart'))[0].view,'Personal Notes');
});
test('workspace deletion and exam ordering',async()=>{
  const {core:c} = setup();
  const w = await c.addWorkspaceItem({title:'Study'});
  await c.deleteWorkspaceItem(w);
  assert.equal((await c.getWorkspaceItems()).length,0);
  for(const date of ['2027-02-02','2027-01-01']) await c.addExam({title:'Test',date});
  assert.equal((await c.getExams())[0].date,'2027-01-01');
});
test('private invite, duplicate aliases, capacity, leave and listener cleanup',async()=>{
  const {core:c,auth,listeners} = setup();
  const r = await c.createRoom({name:'Test',topic:'CVS',visibility:'private',maxCapacity:2,displayLabel:'Anonymous'});
  auth.currentUser.uid='student-b';
  assert.equal((await c.getRooms()).length,0);
  for(let i=0;i<2;i++) assert.ok((await c.joinRoom(r.id,'Anonymous')).ok);
  assert.equal((await c.getRooms())[0].members.length,2);
  auth.currentUser.uid='student-c';
  assert.equal((await c.joinRoom(r.id,'C')).ok,false);
  auth.currentUser.uid='student-a';
  await c.joinRoom(r.id,'Anonymous',true);
  auth.currentUser.uid='student-c';
  assert.ok((await c.joinRoom(r.id,'C')).ok);
  const stop=c.watchRooms(()=>{},assert.fail);
  assert.equal(listeners.size,2);
  stop();
  assert.equal(listeners.size,0);
});
test('legacy storage preserved, tasks and timer isolated',async()=>{
  const {core:c,auth,storage}=setup();
  storage.set(c.KEYS.tasks,'[{"title":"unassigned"}]');
  await c.addTask({title:'Test'});
  c.saveTimerState({running:true});
  assert.equal((await c.getTasks()).length,1);
  auth.currentUser.uid='student-b';
  assert.equal((await c.getTasks()).length,0);
  assert.equal(c.getTimerState(),null);
  assert.match(storage.get(c.KEYS.tasks),/unassigned/);
});
test('inline scripts parse and service worker preserves current and unrelated caches',async()=>{
  const html=fs.readFileSync('public/index.html','utf8');
  for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/src=|application\/|type="module"/.test(m[1])) new vm.Script(m[2]);
  }
  const active=html.match(/const BUILD_ID = '([^']+)'/)[1];
  const hooks={}, removed=[];
  const self={addEventListener:(name,fn)=>hooks[name]=fn,clients:{claim(){}},location:{origin:'https://example.test'},registration:{scope:'https://example.test/'}};
  vm.runInNewContext(fs.readFileSync('public/sw.js','utf8'),{self,URL,caches:{keys:async()=>[active,'unrelated','medbank-pro-v1'],delete:key=>removed.push(key)}});
  let done;
  hooks.activate({waitUntil:p=>done=p});
  await done;
  assert.deepEqual(removed,['medbank-pro-v1']);
  for(const path of ['/api/user','/data/vault_cvs.enc','/admin.html','/books/a.pdf','/index.html?token=test','/books_chunks/1.chk']) {
    hooks.fetch({request:new Request('https://example.test'+path), respondWith:()=>assert.fail(path)});
  }
});

test('offline preferences and focus records retry only under the original account',async()=>{
  const {core:c,auth,storage,rows,db}=setup();
  db.fail=true;
  c.savePrefs({lang:'en'});
  c.saveProfile({nickname:'First'});
  c.saveSchedule(c.generateStudySchedule({totalMinutes:120}));
  c.recordFocusSession({id:'sample',mode:'focus',durationMinutes:25});
  await assert.rejects(c.syncPending());
  db.fail=false;
  auth.currentUser.uid='student-b';
  await c.restoreStudyState();
  assert.equal(c.getFocusSessions().length,0);
  assert.equal(rows.size,0);
  auth.currentUser.uid='student-a';
  await c.syncPending();
  await c.syncPending();
  assert.equal(rows.size,4);
  storage.clear(); // disposable fixture only
  await c.restoreStudyState();
  assert.equal(c.getFocusSessions()[0].durationMinutes,25);
  assert.equal(c.getPrefs().lang,'en');
  assert.equal(c.getProfile().nickname,'First');
  assert.equal(c.getSchedules()[0].totalScheduleMinutes,120);
  assert.equal(c.recordFocusSession({id:'sample',mode:'focus',durationMinutes:25}),null);
});

test('ending a timer early counts only elapsed full minutes and excludes paused time',()=>{
  const {core:c}=setup();
  const state={durationSeconds:1500,endTimeMs:1500000,running:true};
  assert.equal(c.elapsedFocusMinutes(state,5000),0);
  assert.equal(c.elapsedFocusMinutes(state,125000),2);
  assert.equal(c.elapsedFocusMinutes({...state,running:false,remainingSeconds:1200},1600000),5);
  assert.equal(c.elapsedFocusMinutes(state,1600000),25);
});
test('5h and 6h net plans include review and add rest outside the target',()=>{
  const {core:c}=setup();
  for(const totalMinutes of [300,360]){
    const plan=c.generateStudySchedule({totalMinutes,netStudy:true,lectures:['CVS','Renal']});
    assert.equal(plan.totalFocusMinutes+plan.totalRevisionMinutes,totalMinutes);
    assert.equal(plan.totalScheduleMinutes,totalMinutes+plan.totalBreakMinutes);
    assert.equal(plan.blocks.at(-1).type,'revision');
    let end=0;
    for(const b of plan.blocks){assert.equal(b.startOffsetMin,end);end+=b.durationMinutes;assert.equal(end,b.endOffsetMin);}
    assert.equal(end,plan.totalScheduleMinutes);
  }
});
test('room group persists across aliases, restricted membership and leave',async()=>{
  const {core:c,auth}=setup();
  await c.setRoomGroup('women');
  const room=await c.createRoom({name:'Study',topic:'CVS',audience:'women',displayLabel:'One'});
  await assert.rejects(c.setRoomGroup('men'));
  auth.currentUser.uid='student-b';
  await c.setRoomGroup('men');
  assert.equal((await c.getRooms()).length,0);
  assert.equal((await c.joinRoom(room.id,'Two')).reason,'group');
  await assert.rejects(c.createRoom({name:'Wrong',topic:'CVS',audience:'women'}));
  auth.currentUser.uid='student-c';
  await c.setRoomGroup('women');
  assert.ok((await c.joinRoom(room.id,'Three')).ok);
  await c.joinRoom(room.id,'Three',true);
  await c.joinRoom(room.id,'Different');
  assert.deepEqual(Array.from((await c.getRooms())[0].members,m=>m.name),['One','Different']);
});
