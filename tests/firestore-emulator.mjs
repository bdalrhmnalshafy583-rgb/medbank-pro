// Run exclusively under the local Auth and Firestore emulators.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
function local(name) {
  const host=process.env[name];
  assert.match(host || '', /^(localhost|127\.0\.0\.1):\d+$/, 'Missing local '+name);
  return 'http://'+host;
}
const auth=local('FIREBASE_AUTH_EMULATOR_HOST');
const store=local('FIRESTORE_EMULATOR_HOST')+'/v1/projects/demo-medbank/databases/(default)/documents/';
async function student(){
  const res=await fetch(auth+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo',{
    method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({returnSecureToken:true})
  });
  assert.equal(res.status,200);
  const {localId,idToken}=await res.json();
  assert.ok(localId && idToken);
  return {uid:localId,token:idToken};
}
function field(v){
  if(Array.isArray(v))return {arrayValue:{values:v.map(field)}};
  if(typeof v==='object')return {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,field(x)]))}};
  return typeof v==='string'?{stringValue:v}:{integerValue:String(v)};
}
async function send(user,path,data){
  const res=await fetch(store+path,{
    method:data?'PATCH':'GET',redirect:'error',
    headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+user.token}:{})},
    body:data?JSON.stringify(field(data).mapValue):undefined
  });
  return res;
}
async function check(user,path,status,data){
  const res=await send(user,path,data);
  assert.equal(res.status,status,path+' returned '+res.status+' instead of '+status);
}
const [a,b,c]=await Promise.all([student(),student(),student()]);
const id=randomUUID().replaceAll('-','').slice(0,20);
const profile='users/'+a.uid;
const pending={uid:a.uid,status:'pending',package:'BUNDLE',devices:['DEV-AAAA-1234'],maxDevices:1};
await check(b,profile,403,pending);
await check(a,profile,403,{...pending,status:'active'});
await check(a,profile,200,pending);
await check(a,profile,200);
await check(b,profile,403);
await check(null,profile,403);
await check(a,profile,200,{...pending,lastLogin:10});
for(const change of [
  {status:'active'}, {maxDevices:2}, {devices:[]}, {devices:['DEV-2222-1111']},
  {devices:[...pending.devices,'DEV-2222-1111']}, {package:'CVS'}, {visibleModules:['renal']}
])await check(a,profile,403,{...pending,lastLogin:10,...change});
await check(a,'activation_codes',403);
await check(a,'activation_codes/'+id,403,{package:'CVS'});
await check(a,'live_questions/'+id,403,{title:'Sample'});
await check(a,'curriculum_overrides/'+id,403,{title:'Sample'});
for(const collection of ['notes','decks','workspace','exams','tasks','examResults']){
  const path=collection+'/'+id;
  await check(a,path,200,{owner:a.uid});
  await check(a,path,200);
  await check(null,path,403);
  await check(b,path,403);
  await check(a,path,403,{owner:b.uid});
  await check(b,path,403,{owner:b.uid});
}
const card='decks/'+id+'/cards/sample';
await check(b,card,403,{owner:b.uid});
await check(a,card,200,{owner:a.uid});
await check(b,card,403);
const prefs='users/'+a.uid+'/settings/prefs';
await check(a,prefs,200,{theme:'dark'});
await check(b,prefs,403);
await check(b,prefs,403,{theme:'light'});
await check(a,prefs,403,{theme:'dark',status:'active'});
const focus='users/'+a.uid+'/focus/'+id;
const record={id,mode:'focus',durationMinutes:15,completedAt:1};
await check(a,focus,403,{...record,durationMinutes:0});
await check(a,focus,200,record);
await check(a,focus,200,record);
await check(a,focus,403,{...record,durationMinutes:30});
await check(b,focus,403);
const plan='users/'+a.uid+'/schedules/'+id;
const schedule={id,blocks:['Test'],updatedAt:1,createdAt:1,activeIndex:0};
await check(a,plan,403,{...schedule,activeIndex:1});
await check(a,plan,200,schedule);
await check(b,plan,403);
const room='rooms/'+id;
const members=(...users)=>({
  name:'Study',topic:'Test',owner:a.uid,visibility:'private',maxCapacity:2,createdAt:1,
  memberIds:users.map(u=>u.uid),
  members:Object.fromEntries(users.map(u=>[u.uid,{name:'Student',joinedAt:1}]))
});
await check(a,room,403,{...members(a),maxCapacity:21});
await check(a,room,200,members(a));
await check(null,room,403);
await check(b,'rooms',403);
await check(b,room,200,members(a,b));
await check(c,room,403,members(a,b,c));
await check(b,room,200,members(a));
await check(b,room,403,members(a));
const joins=await Promise.all([b,c].map(u=>send(u,room,members(a,u))));
assert.deepEqual(joins.map(r=>r.status).sort(),[200,403]);
const saved=await (await send(a,room)).json();
const winner=joins[0].ok?b:c;
assert.deepEqual(saved.fields.memberIds.arrayValue.values.map(v=>v.stringValue),[a.uid,winner.uid]);
console.log('Emulator profile, device, personal data, schedule, focus and room checks passed');
const setGroup=(student,group,status)=>check(student,'users/'+student.uid+'/settings/roomGroup',status,{group});
await setGroup(a,'women',200);
await setGroup(a,'men',403);
await setGroup(b,'men',200);
await setGroup(c,'women',200);
const restricted='rooms/'+randomUUID().replaceAll('-','').slice(0,20);
await check(a,restricted,403,{...members(a),audience:'men'});
await check(a,restricted,200,{...members(a),audience:'women'});
await check(b,restricted,403);
await check(c,restricted,200);
await check(b,restricted,403,{...members(a,b),audience:'women'});
await check(b,restricted,403,{...members(a,b),audience:'all'});
await check(c,restricted,200,{...members(a,c),audience:'women'});
console.log('Group restrictions passed');
