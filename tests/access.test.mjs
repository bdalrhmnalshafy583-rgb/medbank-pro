import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {access} from '../cloudflare/access.mjs';
import worker from '../cloudflare/worker.mjs';
import pages from '../cloudflare/pages-worker.mjs';

const origin='https://example.test';
test('tutor requires active access and a registered device',async t=>{
  const fields={status:{stringValue:'pending'}};
  t.mock.method(globalThis,'fetch',async()=>Response.json({fields}));
  const env={TUTOR_LIMIT:{limit:async()=>({success:true})},AI:{run:async()=>({response:'ok'})}};
  const req=path=>worker.fetch(new Request(origin+'/api/'+path,{method:'POST',
    headers:{Authorization:'Bearer x.'+Buffer.from(JSON.stringify({sub:'example'})).toString('base64url')+'.x','Content-Type':'application/json','X-Device-Id':'DEV-1234-5678'},
    body:JSON.stringify({message:'Plan a review',history:[],context:{module:'cvs',question:'test',options:[]}})}),env);
  assert.equal((await req('study-tutor')).status,403);
  fields.status.stringValue='active';
  fields.package={stringValue:'RENAL'};
  assert.equal((await req('study-tutor')).status,403);
  fields.devices={arrayValue:{values:[{stringValue:'DEV-1234-5678'}]}};
  assert.equal((await req('study-tutor')).status,200);
  fields.status.stringValue='expired';
  assert.equal((await req('study-tutor')).status,403);
  assert.equal((await req('question-tutor')).status,403);
  fields.status.stringValue='blocked';
  assert.equal((await req('study-tutor')).status,403);
});
test('book catalog files agree with the manifest and module mapping',()=>{
  const books=JSON.parse(readFileSync('public/books_chunks/manifest.json'));
  for(const [name,meta] of Object.entries(books)){
    assert.ok(['cvs','renal'].includes(name.split('_')[1]));
    let sum=0;
    for(let i=0;i<meta.chunks;i++){
      const bytes=statSync('public/books_chunks/'+name+'/c_'+i+'.chk').size;
      assert.equal(bytes,Math.min(meta.chunkSize,meta.bytes-sum));
      sum+=bytes;
    }
    assert.equal(sum,meta.bytes);
  }
});
test('direct educational assets are unavailable and API requires authentication',async()=>{
  const env={ASSETS:{fetch:()=>assert.fail('unexpected asset request')}};
  for(const service of [worker,pages]) {
    for(const path of ['/books_chunks/anatomy_cvs/c_0.chk','/books/test.pdf','/data/vault_cvs.enc']){
      assert.equal((await service.fetch(new Request(origin+path),env)).status,404);
    }
  }
  const req=new Request(origin+'/api/book/anatomy_cvs/0',{method:'POST',headers:{'Content-Type':'application/json'}});
  assert.equal((await worker.fetch(req,env)).status,401);
});
test('account, trial expiry, package and device enforced before book delivery',async t=>{
  const fields={status:{stringValue:'active'},package:{stringValue:'CVS'},
    devices:{arrayValue:{values:[{stringValue:'DEV-1234-5678'}]}}};
  t.mock.method(globalThis,'fetch',async()=>Response.json({fields}));
  let reads=0;
  const env={ASSETS:{fetch:async req=>{
    reads++;
    assert.equal(req.headers.get('Authorization'),null);
    assert.equal(req.url,origin+'/books_chunks/anatomy_cvs/c_0.chk');
    return new Response(new Uint8Array([1,2,3]));
  }}};
  const get=(book='anatomy_cvs',device='DEV-1234-5678')=>access(new Request(origin+'/api/book/'+book+'/0',
    {method:'POST',headers:{'X-Device-Id':device}}),env,'fixture','fixture');
  assert.equal((await get('anatomy_renal')).status,403);
  assert.equal((await get('anatomy_cvs','DEV-0000-0000')).status,403);
  fields.status.stringValue='pending';
  assert.equal((await get()).status,403);
  fields.status.stringValue='active';
  fields.isTrial={booleanValue:true};
  fields.trialEndsAtTimestamp={integerValue:'1'};
  assert.equal((await get()).status,403);
  assert.equal(reads,0);
  fields.isTrial.booleanValue=false;
  const response=await get();
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');
  assert.equal((await response.arrayBuffer()).byteLength,3);
  assert.equal(reads,1);
});
test('Android bytes and resume across part boundaries, Windows browser only',async()=>{
 const data=Buffer.from('abcdefghij');
 const env={ASSETS:{fetch:async req=>{
 const path=new URL(req.url).pathname;
 if(path==='/releases.json')return Response.json({android:6017,bytes:10,partSize:4,sha256:'example'});
 const i=Number(path.match(/part-(\d+)/)[1]);
 const chunk=data.subarray(i*4,i*4+4);
 return new Response(chunk);
 }}};
 const get=(range,method='GET')=>pages.fetch(new Request(origin+'/MedBank-Pro.apk',{method,headers:range?{Range:range}:{}}),env);
 assert.equal(await (await get()).text(),'abcdefghij');
 assert.equal(await (await get('bytes=2-7')).text(),'cdefgh');
 assert.equal(await (await get('bytes=-3')).text(),'hij');
 assert.equal((await get('bytes=10-')).status,416);
 assert.equal((await get(null,'HEAD')).headers.get('Content-Length'),'10');
 assert.equal((await pages.fetch(new Request(origin+'/MedBank-Pro-Windows.exe'),env)).headers.get('location'),origin+'/apps#desktop');
});
