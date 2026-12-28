const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync('public/js/study-bank.js','utf8');
function transport(sequence) {
  const user={uid:'one', getIdToken:async force=>{ refresh.push(force);return 'test'; }};
  const calls=[],refresh=[];
  const ctx={navigator:{onLine:true},setTimeout,clearTimeout,AbortController,fetch:async (url,request)=>{
    calls.push(url);
    assert.equal(request.cache,'no-store');
    assert.equal(request.method,'POST');
    assert.equal(request.headers['X-Device-Id'],'device');
    const next=sequence.shift();
    if(next instanceof Error) throw next;
    if(typeof next==='function') return next(user);
    return typeof next==='number'?new Response(null,{status:next}):Response.json(next);
  }};
  vm.runInNewContext(source,ctx);
  return {calls,refresh,ctx, load:()=>ctx.StudyBank.readBank('cvs',()=>user,'device',async()=>{})};
}
const bank={questions:[{id:1}],written:[]};
test('temporary errors recover without permanent caching',async()=>{
  const t=transport([new TypeError('offline'),503,bank]);
  assert.deepEqual(await t.load(),bank);
  assert.equal(t.calls.length,3);
});
test('401 requests one forced refresh and then stops',async()=>{
  const t=transport([401,401]);
  await assert.rejects(t.load(),{code:401});
  assert.deepEqual(t.refresh,[false,true]);
});
test('no automatic retries for rejected, unauthorized, missing or throttled content',async()=>{
  for(const code of [400,403,404,405,429]){
    const t=transport([code]);
    await assert.rejects(t.load(),{code});
    assert.equal(t.calls.length,1);
  }
});
test('an invalid payload is not a loaded question bank',async()=>{
  for(const data of [{questions:[],written:[]},{questions:[{}]},{}]){
    const t=transport([data]);
    await assert.rejects(t.load(),{code:'format'});
  }
});
test('cancels delivery after account switch and avoids requests offline',async()=>{
  const t=transport([user=>{user.uid='other';return Response.json(bank)}]);
  await assert.rejects(t.load(),{code:401});
  const u=transport([]);
  u.ctx.navigator.onLine=false;
  await assert.rejects(u.load(),{code:'offline'});
  assert.equal(u.calls.length,0);
});
