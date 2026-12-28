const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('public/index.html','utf8');
const source = (a,b) => html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function player() {
  let now=0;
  const els = {};
  for (const key of ['qcard-0','q-pill-0','opt-btn-0-0','opt-btn-0-1','questions-container','exam-timer']){
    const classes = new Set();
    els[key]={classList:classes,dataset:{},style:{}};
    classes.contains=classes.has;
  }
  const results=[], answers=[];
  const state = {ACTIVE_MODULE:'cvs',ACTIVE_QUESTIONS_LIST:[{id:1,correct:1,options:['x','y']}],
    CURRENT_Q_INDEX:0,EXAM_REMAINING_SECS:90,EXAM_TIMER:null,customAnswers:null,
    Date:{now:()=>now},setInterval:fn=>state.tick=fn,clearInterval(){},studentBack(){},alert(){},
    MB2Core:{recordAnswer:ok=>answers.push(ok),recordResult:async(...args)=>results.push(args)},
    document:{getElementById:id=>els[id],querySelector:()=>null},
    window:{addEventListener:(name,fn)=>state.key=fn},
    saveMistake(){},removeMistake(){}};
  vm.runInNewContext(source('function handleAnswer(qIdx','function updateCounters()')+
    source("window.addEventListener('keydown', (e) =>", '    // Auto-run platform adaptation').trim().slice(0,-1),state);
  return {state,answers,results,els,advance:t=>{now+=t;state.tick();}};
}
test('typing, modifiers and repeated input cannot submit answers',()=>{
  const {state:s,answers}=player();
  for(const extra of [{ctrlKey:true},{repeat:true},{target:{isContentEditable:true}},{target:{closest:()=>true}}]){
    s.key({key:'B',...extra});
  }
  assert.equal(answers.length,0);
  s.key({key:'B'});
  s.key({key:'1'});
  assert.deepEqual(answers,[true]);
});
test('timed grading uses elapsed time even when ticks are delayed',()=>{
  const {state:s,results,els,advance}=player();
  s.startExamTimer();
  advance(65000);
  assert.match(els['exam-timer'].textContent,/00:25/);
  s.handleAnswer(0,1);
  advance(30000);
  assert.deepEqual(results,[['cvs',1,1]]);
});
test('restoring a submitted answer never increments attempts',()=>{
  const {state:s,answers}=player();
  s.handleAnswer(0,0,true);
  assert.equal(answers.length,0);
});
test('practice history, dashboard accuracy and short focus schedule',async()=>{
  const fixture=require('./study-fixture')();
  const map=new Map();
  const env={localStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}};
  vm.runInNewContext(fs.readFileSync('public/js/medbank-v2-core.js','utf8'),env);
  const c=env.MB2Core;
  c.initialize(fixture.firebase);
  c.recordAnswer(true);c.recordAnswer(false);
  assert.equal((await c.getAnalytics()).accuracy,50);
  await c.recordResult('cvs',1,2);
  assert.equal((await c.getResults())[0].correct,1);
  fixture.auth.currentUser.uid='student-b';
  assert.equal((await c.getResults()).length,0);
  assert.equal((await c.getAnalytics()).accuracy,null);
  for(const totalMinutes of [25,50,120,360,960]){
    const s=c.generateStudySchedule({totalMinutes});
    assert.ok(s.totalFocusMinutes>0);
    assert.equal(s.blocks.reduce((n,b)=>n+b.durationMinutes,0),totalMinutes);
  }
});
