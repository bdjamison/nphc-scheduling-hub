// Uses in-memory Azure Tables and captured email, never real credentials or Azure.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { createHmac } from 'node:crypto';
const handlers={},tables=new Map(),emails=[];
const error=(statusCode)=>Object.assign(Error('Mock '+statusCode),{statusCode});
const client=n=>{
 if(!tables.has(n))tables.set(n,new Map());const map=tables.get(n);
 const key=(p,r)=>p+'|'+r;
 return {createTable:async()=>{},listEntities:async function*(){for(const r of map.values())yield {...r}},
 getEntity:async(p,r)=>{const v=map.get(key(p,r));if(!v)throw error(404);return {...v}},
 createEntity:async(v)=>{const k=key(v.partitionKey,v.rowKey);if(map.has(k))throw error(409);map.set(k,{...v,etag:'1'})},
 updateEntity:async(v,mode)=>{const k=key(v.partitionKey,v.rowKey),old=map.get(k);if(!old)throw error(404);map.set(k,{...(mode==='Merge'?old:{}),...v,etag:String(Number(old.etag)+1)})},
 deleteEntity:async(p,r)=>{if(!map.delete(key(p,r)))throw error(404)},
 submitTransaction:async(actions)=>{for(const [,v] of actions)if(map.has(key(v.partitionKey,v.rowKey)))throw error(409);for(const [,v] of actions)map.set(key(v.partitionKey,v.rowKey),{...v,etag:'1'})}};
};
mock.module('@azure/functions',{namedExports:{app:{http:(n,opts)=>handlers[n]=opts.handler}}});
mock.module('@azure/data-tables',{namedExports:{TableClient:{fromConnectionString:(_,n)=>client(n)}}});
mock.module('@azure/communication-email',{namedExports:{EmailClient:class{async beginSend(m){emails.push(m);return {pollUntilDone:async()=>({status:'Succeeded'})}}}}});
process.env.EMAIL_VERIFY_SECRET='test-secret';process.env.ACS_CONNECTION_STRING='mock';process.env.MAIL_FROM='test@example.com';process.env.APPROVER_EMAILS='approver@example.com';process.env.PUBLIC_BASE_URL='https://example.com';
await import('../src/functions/app.js');
const {jsonBody:{resources}}=await handlers.resources();
const [main,kitchen,dance,legacy,lab,gym,room257,room258,room259,room260,room261]=resources;
const first=DateTime.now().setZone('America/New_York').plus({months:2}).startOf('month');
const monday=first.plus({days:(8-first.weekday)%7});
const day=(n=0)=>monday.plus({days:n}).toISODate();
const org='Alpha Phi Alpha Fraternity, Inc.';
const token=email=>{const payload=Buffer.from(JSON.stringify({email,exp:Date.now()+86400000})).toString('base64url');return payload+'.'+createHmac('sha256','test-secret').update(payload).digest('hex')};
const body=(extra={})=>{const b={resource:legacy,date:day(),start:'18:00',end:'20:00',participants:20,name:'Test <Requester>',email:'requester@example.com',phone:'410-555-1234',organization:org,organizationChoice:org,description:'Meeting & games',seniorActivity:'Senior chess and mentorship',legacyAcknowledged:true,...extra};b.verificationToken=token(b.email);return b};
const call=(name,b,admin=false)=>handlers[name]({method:'POST',json:async()=>b,headers:{get:()=>admin?Buffer.from(JSON.stringify({userRoles:['approver'],userDetails:'Admin'})).toString('base64'):null}});
test('capacity, restrictions and admin min exception checked server side',async()=>{
 assert.equal((await call('availability',body({resource:main,participants:30}))).status,400);
 assert.equal((await call('availability',body({resource:main,participants:30}),true)).jsonBody.available,true);
 assert.equal((await call('availability',body({resource:main,participants:71}),true)).status,400);
 assert.equal((await call('availability',body({resource:room258,start:'17:30'}),true)).status,400);
 assert.equal((await call('availability',body({resource:room258}),true)).jsonBody.available,true);
 assert.equal((await call('availability',body({resource:room259}),true)).status,400);
 assert.equal((await call('availability',body({resource:room261}),false)).status,400);
});
test('public legacy submit stores policy, sends full escaped admin email, blocks second organization occurrence even with different email',async()=>{
 assert.equal((await call('requests',body({seniorActivity:''}))).status,400);
 assert.equal((await call('requests',body())).status,201);
 const mail=emails.find(x=>x.recipients.to[0].address==='approver@example.com');
 assert.ok(mail.content.html.includes('Test &lt;Requester&gt;'));
 for(const v of ['Senior chess','410-555-1234','mailto:requester@example.com','Monday','6:00 PM','75','https://example.com/?admin=1'])assert.ok((mail.content.html+mail.content.plainText).includes(v),v);
 const second=body({date:day(1),email:'another@example.com'});
 assert.equal((await call('availability',second)).jsonBody.available,false);
 assert.equal((await call('requests',second)).status,409);
 const r=[...tables.get('NphcReservations').values()].find(x=>x.email==='requester@example.com');
 assert.equal(r.seniorActivity,'Senior chess and mentorship');
 assert.equal((await call('decision',{partitionKey:r.partitionKey,id:r.rowKey,decision:'approved'},true)).status,200);
 assert.equal((await call('requests',body({date:day(1),email:'admin@example.com',seniorActivity:'',legacyAcknowledged:false}),true)).status,201);
});
test('recurring check identifies quota dates, allows monthly series, approval email lists dates',async()=>{
 const b=body({organization:'Delta Sigma Theta Sorority, Inc.',organizationChoice:'Delta Sigma Theta Sorority, Inc.',email:'series@example.com',rangeStart:first.toISODate(),rangeEnd:first.plus({months:2}).minus({days:1}).toISODate(),recurrenceType:'weekly',days:[{day:'mon',start:'16:00',end:'17:00'}]});
 const check=await call('seriesAvailability',b);
 assert.equal(check.status,200);assert.ok(check.jsonBody.conflicts.length>0);
 const r=await call('seriesRequests',{...b,excludeDates:check.jsonBody.conflicts.map(x=>x.date)});
 assert.equal(r.status,201,JSON.stringify(r));assert.equal(r.jsonBody.count,2);
 assert.equal((await call('seriesDecision',{seriesId:r.jsonBody.seriesId,decision:'approved'},true)).status,200);
 const mail=emails.find(x=>x.content.subject.includes('Recurring request'));
 assert.ok(mail.content.plainText.includes('Skipped dates'));
});
test('priority request remains authenticated, disallows Room 258 and unavailable rooms, includes per-room figures',async()=>{
 const b=body({organization:'NPHC-HC',organizationChoice:'NPHC-HC',email:'priority@example.com',date:day(4),participants:40,resources:[main,legacy],roomCounts:{[main]:40,[legacy]:20},seniorActivity:'',legacyAcknowledged:false});
 assert.equal((await call('priorityRequest',b)).status,403);
 assert.equal((await call('priorityRequest',{...b,resources:[room258],roomCounts:{[room258]:20}},true)).status,400);
 assert.equal((await call('priorityRequest',{...b,resources:[room261],roomCounts:{[room261]:20}},true)).status,400);
 const r=await call('priorityRequest',b,true);assert.equal(r.status,201,JSON.stringify(r));
 const mail=emails.find(x=>x.content.subject.includes('priority multi-room'));
 assert.ok(mail.content.plainText.includes('40 anticipated / 70 capacity'));assert.ok(mail.content.plainText.includes('20 anticipated / 75 capacity'));
 const check=await call('priorityCheck',b,true);
 const row=[...tables.get('NphcReservations').values()].find(x=>x.rowKey===r.jsonBody.id);
 const approved=await call('priorityDecision',{partitionKey:row.partitionKey,id:row.rowKey,decision:'approved',fingerprint:check.jsonBody.fingerprint},true);
 assert.equal(approved.status,200,JSON.stringify(approved));
});
test('concurrent public Legacy Lounge requests cannot both pass the monthly limit',async()=>{
 const org='Zeta Phi Beta Sorority, Inc.';
 const common={organization:org,organizationChoice:org,start:'10:00',end:'11:00'};
 const results=await Promise.all([call('requests',body({...common,date:day(2),email:'concurrent1@example.com'})),call('requests',body({...common,date:day(3),email:'concurrent2@example.com'}))]);
 assert.equal(results.filter(r=>r.status===201).length,1,JSON.stringify(results));
 const rows=[...tables.get('NphcReservations').values()].filter(r=>r.organization===org);
 assert.equal(rows.length,1);
});
test('admin edit cannot move an approved booking to a restricted date or unavailable room',async()=>{
 const row=[...tables.get('NphcReservations').values()].find(x=>x.email==='requester@example.com');
 const b={...row,partitionKey:row.partitionKey,id:row.rowKey,scope:'single'};
 assert.equal((await call('editReservation',{...b,resource:room259},true)).status,400);
 assert.equal((await call('editReservation',{...b,resource:room258,start:'14:00',end:'15:00'},true)).status,400);
 assert.equal((await call('editReservation',{...b,resource:main,participants:71},true)).status,400);
 assert.equal((await call('editReservation',{...b,description:'Updated safely'},true)).status,200);
});
