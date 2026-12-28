import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {access} from '../cloudflare/access.mjs';

const device='DEV-ABCD-1234';
const profile=()=>({
  name:'projects/demo-medbank/databases/(default)/documents/users/sample',
  updateTime:'2026-10-01T00:00:00Z',
  fields:{status:{stringValue:'active'},package:{stringValue:'BUNDLE'},
    devices:{arrayValue:{values:[{stringValue:device}]}},maxDevices:{integerValue:'2'}}
});
function request(path,id=device){
  return new Request('https://example.test/api/'+path,{method:'POST',headers:{'X-Device-Id':id}});
}
const headers={Authorization:'Bearer fixture','Content-Type':'application/json'};
test('Firestore profile errors retain their meaning and never read bank content',async t=>{
  let reply;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.ok(url.endsWith('/users/sample'));
    assert.deepEqual(options.headers,headers);
    return reply();
  });
  for(const [status,expected] of [[401,401],[403,403],[404,403],[408,503],[429,429],[500,503],[503,503],[504,503],[200,503],[0,503]]){
    reply=()=>{if(!status)throw Error('offline');return new Response('invalid',{status})};
    const result=await access(request('bank/cvs'),{},'sample','fixture');
    assert.equal(result.status,expected);
    assert.equal(result.headers.get('Cache-Control'),'private, no-store');
  }
});
test('tablet client through Worker retries temporary Firestore failure and stops on denial',async t=>{
  let attempts=0,reads=0,denied=false;
  const env={MEDBANK_BANKS:{get(key){
    assert.equal(key,'bank-cvs');reads++;
    return JSON.stringify({questions:[{id:1}],written:[]});
  }}};
  t.mock.method(globalThis,'fetch',async()=>{
    attempts++;
    if(denied)return new Response(null,{status:403});
    return attempts===1?new Response(null,{status:503}):Response.json(profile());
  });
  const browser={AbortController,setTimeout,clearTimeout,navigator:{onLine:true},
    fetch:(url,opts)=>access(new Request('https://example.test'+url,opts),env,'sample','fixture')};
  vm.runInNewContext(readFileSync('public/js/study-bank.js','utf8'),browser);
  const load=()=>browser.StudyBank.readBank('cvs',()=>({uid:'sample',getIdToken:async()=>'fixture'}),device,async()=>{});
  assert.equal((await load()).questions.length,1);
  assert.equal(attempts,2);
  denied=true;
  await assert.rejects(load(),{code:403});
  assert.equal(attempts,3);
  assert.equal(reads,1);
});
test('already registered device does not write, second device uses a conditional update, quota is preserved',async t=>{
  const user=profile(),writes=[];
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.endsWith(':commit')){
      writes.push(...JSON.parse(opts.body).writes);
      return Response.json({});
    }
    return Response.json(user);
  });
  const bind=id=>access(request('bind-device',id),{},'sample','fixture');
  assert.equal((await bind(device)).status,200);
  assert.equal(writes.length,0);
  assert.equal((await bind('DEV-AAAA-0001')).status,200);
  const [write]=writes;
  assert.deepEqual(write.currentDocument,{updateTime:user.updateTime});
  assert.deepEqual(write.updateMask.fieldPaths,['devices']);
  user.fields.devices=write.update.fields.devices;
  assert.deepEqual(user.fields.devices.arrayValue.values.map(v=>v.stringValue),[device,'DEV-AAAA-0001']);
  assert.equal((await bind('DEV-AAAA-0002')).status,409);
  assert.equal(writes.length,1);
});
test('activation commits profile and coupon in one conditional write, preserving conflict response',async t=>{
  const user=profile();
  user.fields.status.stringValue='pending';
  const coupon={name:'projects/demo-medbank/databases/(default)/documents/activation_codes/TEST-123',
    updateTime:'2026-11-01T00:00:00Z',fields:{package:{stringValue:'CVS'},expiry:{stringValue:'20270930'},
      isUsed:{booleanValue:false},maxDevices:{integerValue:'1'}}};
  const commits=[];
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.endsWith(':commit')){
      commits.push(JSON.parse(opts.body).writes);
      return new Response(null,{status:409});
    }
    return Response.json(url.endsWith('/users/sample')?user:coupon);
  });
  const req=request('activate');
  req.headers.set('X-Activation-Code','TEST-123');
  const result=await access(req,{ACTIVATION_LIMIT:{limit:async()=>({success:true})}},'sample','fixture');
  assert.equal(result.status,409);
  assert.equal(commits.length,1);
  assert.equal(commits[0].length,2);
  const [activate,consume]=commits[0];
  assert.equal(activate.currentDocument.updateTime,user.updateTime);
  assert.equal(consume.currentDocument.updateTime,coupon.updateTime);
  assert.equal(activate.update.fields.subscriptionEndsAt.integerValue,'1822348800000');
  assert.equal(consume.update.fields.usedBy.stringValue,'sample');
  assert.equal(consume.updateTransforms[0].setToServerValue,'REQUEST_TIME');
});
