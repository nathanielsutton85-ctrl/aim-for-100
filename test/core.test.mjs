// SPDX-License-Identifier: MIT
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,mkdirSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHmac,randomUUID} from 'node:crypto';
import {Readable,Writable} from 'node:stream';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {openDb,now,one,run,paid,reserve,changeJob,tx} from '../db.mjs';
import {billing,verifyEvent,recordSnapshot} from '../billing.mjs';
import {draft,samples,validateProject} from '../lessons.mjs';
import {makeApp} from '../server.mjs';
import {modes,plans} from '../catalog.mjs';
import {rtl} from '../public/locale.mjs';

const project=draft({lang:'en',mode:'aes1',grade:'8',...samples.en});
const inv=(sub,period=0,status='paid')=>({id:'in_'+period,created:100+period,paid:status==='paid',status,subscription:sub.id,
  amount_paid:status==='paid'?200:0,currency:'usd',lines:{data:[{period:{start:sub.current_period_start,end:sub.current_period_end},price:{unit_amount:200}}]}});
const fixture=()=>{
  const db=openDb(':memory:'),owner='teacher',time=now();
  run(db,'INSERT INTO teachers(id,email,password) VALUES(?,?,?)',owner,'teacher@example.invalid','');
  const sub={id:'sub_fixture',status:'active',metadata:{plan:'Explore'},current_period_start:time-15,current_period_end:time+60,
    items:{data:[{quantity:1,price:{currency:'usd',unit_amount:200,recurring:{interval:'month'}}}]}};
  return {db,owner,sub};
};

test('server catalog is the exact price and per-mode allowance matrix',()=>{
  assert.deepEqual(Object.values(plans).map(p=>[p.cents,...modes.map(m=>p.quotas[m.id])]),[
    [200,10,3,0,0,0,0],[750,25,8,2,0,0,0],[800,35,12,3,2,0,0],
    [2000,100,30,8,5,2,0],[5000,300,80,20,12,6,2]
  ]);
  assert.deepEqual(modes.map(x=>x.seconds),[20,40,60,120,180,240]);
});
test('paid period, count once, reconcile failure, cancel and renew',()=>{
  const {db,owner,sub}=fixture();
  assert.throws(()=>reserve(db,owner,'first',project),{code:'subscribe'});
  recordSnapshot(db,owner,sub,inv(sub));
  assert.throws(()=>reserve(db,owner,'long',{...project,mode:'aurum1'}),{code:'quota'});
  const first=reserve(db,owner,'first',project);
  assert.equal(reserve(db,owner,'first',project).id,first.id);
  assert.throws(()=>reserve(db,owner,'first',{...project,title:'Changed'}),{code:'conflict'});
  assert.equal(paid(db,owner).used.aes1,1);
  changeJob(db,first.id,'failed','renderer');
  assert.equal(paid(db,owner).used.aes1,undefined);
  const second=reserve(db,owner,'second',project);
  changeJob(db,second.id,'ready');
  assert.equal(changeJob(db,second.id,'cancelled'),0);
  assert.equal(paid(db,owner).used.aes1,1);
  recordSnapshot(db,owner,{...sub,cancel_at_period_end:true},inv(sub));
  assert.equal(paid(db,owner).sub.cancel,1);
  assert.equal(paid(db,owner).active,true);
  const renewal={...sub,current_period_start:now()-1,current_period_end:now()+120};
  recordSnapshot(db,owner,{...renewal,status:'past_due'},inv(renewal,1,'open'));
  assert.throws(()=>reserve(db,owner,'failed-payment',project),{code:'subscribe'});
  recordSnapshot(db,owner,renewal,inv(renewal,1));
  assert.equal(paid(db,owner).used.aes1,undefined);
  assert.equal(paid(db,owner).active,true);
  recordSnapshot(db,owner,{...renewal,status:'canceled'},inv(renewal,1));
  assert.equal(paid(db,owner).active,false);
  db.close();
});
test('a payment outside the current period, wrong prices and an unpaid invoice grant zero credits',()=>{
  const {db,owner,sub}=fixture();
  for(const invoice of [{...inv(sub),lines:{data:[]}},{...inv(sub),amount_paid:199},inv(sub,0,'open')]){
    recordSnapshot(db,owner,sub,invoice);
    assert.equal(paid(db,owner).active,false);
  }
  db.close();
});
test('signature replay window and live event guard',()=>{
  const secret='whsec_fixture',time=now();
  const make=livemode=>Buffer.from(JSON.stringify({id:'evt_test1',created:time,livemode,type:'invoice.paid',data:{object:{}}}));
  const sign=(raw,stamp)=>'t='+stamp+',v1='+createHmac('sha256',secret).update(stamp+'.').update(raw).digest('hex');
  assert.equal(verifyEvent(make(false),sign(make(false),time),secret,time).id,'evt_test1');
  assert.throws(()=>verifyEvent(make(false),sign(make(false),time-301),secret,time),{code:'signature'});
  assert.throws(()=>verifyEvent(make(false),sign(make(false),time)+'f',secret,time),{code:'signature'});
  assert.throws(()=>verifyEvent(make(true),sign(make(true),time),secret,time),{code:'invalid'});
});
test('billing event deduplication is persisted atomically',()=>{
  const {db,owner,sub}=fixture();
  for(let i=0;i<2;i++)tx(db,()=>{
    if(run(db,'INSERT OR IGNORE INTO events VALUES(?,?)','evt_test',now()).changes)recordSnapshot(db,owner,sub,inv(sub));
  });
  assert.equal(one(db,'SELECT count(*) n FROM events').n,1);
  assert.equal(one(db,'SELECT count(*) n FROM invoices').n,1);
  db.close();
});
test('verified webhook fetches the current invoice and duplicate delivery does not read or mutate twice',async()=>{
  const {db,owner,sub}=fixture();
  const secret='whsec_fixture', customer='cus_fixture', stamp=now();
  run(db,'UPDATE teachers SET customer=? WHERE id=?',customer,owner);
  let snapshot={...sub,customer,latest_invoice:inv(sub)},calls=0;
  const pay=billing({STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:secret},db,async url=>{
    assert.equal(url,'https://api.stripe.com/v1/subscriptions/sub_fixture?expand[]=latest_invoice');
    calls++;
    return Response.json(snapshot);
  });
  const deliver=(id,type,object)=>{
    const raw=Buffer.from(JSON.stringify({id,created:stamp,livemode:false,type,data:{object:{...object,customer}}}));
    const mac=createHmac('sha256',secret).update(stamp+'.').update(raw).digest('hex');
    return pay.event(raw,'t='+stamp+',v1='+mac);
  };
  await Promise.all([1,2].map(()=>deliver('evt_paid','invoice.paid',{...inv(sub)})));
  assert.equal(calls,1);
  assert.equal(paid(db,owner).active,true);
  const renewal={...sub,current_period_start:stamp-1,current_period_end:stamp+120};
  snapshot={...renewal,customer,status:'past_due',latest_invoice:inv(renewal,1,'open')};
  await deliver('evt_failed','invoice.payment_failed',inv(renewal,1,'open'));
  assert.equal(paid(db,owner).active,false);
  snapshot={...renewal,customer,latest_invoice:inv(renewal,1)};
  await deliver('evt_retry','invoice.paid',inv(renewal,1));
  assert.equal(paid(db,owner).active,true);
  await deliver('evt_old','invoice.payment_failed',inv(sub,0,'open'));
  assert.equal(paid(db,owner).sub.starts,renewal.current_period_start);
  assert.equal(paid(db,owner).active,true);
  db.close();
});
test('four local drafts retain source language and RTL locales resolve correctly',()=>{
  for(const lang of Object.keys(samples)){
    const p=draft({lang,grade:'8',mode:'agrentum1',...samples[lang]});
    assert.equal(p.lang,lang);
    assert.equal(p.scenes.length>=3,true);
    assert.ok(p.scenes.every(s=>s.narration.length>0));
    assert.equal(rtl(lang),['ar','he'].includes(lang));
    assert.doesNotThrow(()=>validateProject(p));
  }
  assert.throws(()=>validateProject({...project,scenes:[{title:'Title',narration:'x',template:'../../x'}]}),{code:'invalid'});
  assert.throws(()=>validateProject({...project,title:'a\u202eb'}),{code:'invalid'});
  assert.throws(()=>draft({lang:'en',grade:'13',mode:'aes1',topic:'x',notes:'',objectives:''}),{code:'invalid'});
});
test('HTTP session isolation, concurrent quotas, mock handoff, sharing, range and deletion',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'aim100-test-'));
  const origin='http://localhost:3100';
  const {server,db,tick}=makeApp({PUBLIC_ORIGIN:origin,DATA_DIR:dir,DEMO_ENABLED:'1'});
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    async function request(path,method='GET',data,token,headers={}){
      const requestHeaders={origin,...(token?{cookie:token}:{}),...headers,...(data?{'content-type':'application/json'}:{})};
      const requestBody=data?JSON.stringify(data):undefined;
      if(process.env.AIM_TEST_IN_PROCESS==='1'){
        const pairs=Object.fromEntries(Object.entries(requestHeaders).map(([key,value])=>[key.toLowerCase(),value]));
        return directRequest(server,path,method,pairs,requestBody);
      }
      return fetch(base+path,{method,headers:requestHeaders,body:requestBody});
    }
    async function login(){
      const res=await request('/api/demo','POST',{});
      assert.equal(res.status,200);
      return res.headers.get('set-cookie').split(';')[0];
    }
    const A=await login(),B=await login();
    const legal=await request('/legal');
    assert.match(legal.headers.get('Content-Type'),/text\/html/);
    assert.match(await legal.text(),/id="privacy"/);
    assert.equal((await request('/api/jobs','POST',{request:randomUUID(),project},A,{Origin:'https://bad.invalid'})).status,403);
    const owner=one(db,'SELECT owner FROM sessions WHERE token=(SELECT token FROM sessions LIMIT 1)').owner;
    assert.ok(owner);
    const requestId=randomUUID();
    const pair=await Promise.all([1,2].map(()=>request('/api/jobs','POST',{request:requestId,project},A)));
    const pairJobs=await Promise.all(pair.map(async res=>{assert.equal(res.status,202);return res.json();}));
    const id=pairJobs[0].id;
    assert.equal(pairJobs[1].id,id);
    const remaining=await Promise.all([1,2,3].map(()=>request('/api/jobs','POST',{request:randomUUID(),project},A)));
    assert.deepEqual(remaining.map(x=>x.status).sort(),[202,202,409]);
    assert.deepEqual(await (await request('/api/jobs','GET',undefined,B)).json(),[]);
    assert.equal((await request('/api/jobs/'+id+'/share','POST',{},B)).status,404);
    assert.equal((await request('/api/jobs/'+id+'/share','POST',{},A)).status,409);
    changeJob(db,id,'failed','renderer');
    const retry=await request('/api/jobs/'+id+'/retry','POST',{request:randomUUID()},A);
    assert.equal(retry.status,202);
    const retryId=(await retry.json()).id;
    const spool=join(dir,'spool','outbox');
    mkdirSync(spool,{recursive:true});
    writeFileSync(join(spool,retryId+'.mp4'),'testfixture');
    writeFileSync(join(spool,retryId+'.vtt'),'WEBVTT\n');
    writeFileSync(join(spool,retryId+'.result'),JSON.stringify({status:'ready',metrics:{seconds:1}}));
    tick();
    const media=await (await request('/api/jobs/'+retryId+'/media','GET',undefined,A)).json();
    assert.equal((await request(media.video,'GET',undefined,B)).status,404);
    const range=await request(media.video,'GET',undefined,A,{Range:'bytes=0-3'});
    assert.equal(range.status,206);
    assert.equal(await range.text(),'test');
    const shared=await (await request('/api/jobs/'+retryId+'/share','POST',{},A)).json();
    const link='/api/shared?key='+new URL(shared.url).hash.slice(1);
    const student=await (await request(link)).json();
    assert.equal((await request(student.video)).status,200);
    assert.equal((await request('/api/jobs/'+retryId+'/share','DELETE',undefined,A)).status,200);
    assert.equal((await request(link)).status,404);
    assert.equal((await request(student.video)).status,404);
    assert.equal((await request('/api/export','GET',undefined,A)).status,200);
    assert.equal((await request('/api/account','DELETE',{},A)).status,200);
    assert.equal((await request(media.video,'GET',undefined,A)).status,404);
    assert.equal((await request('/api/jobs','GET',undefined,A)).status,401);
  }finally{
    await new Promise(resolve=>server.close(resolve));
    rmSync(dir,{recursive:true,force:true});
  }
});
async function directRequest(server,url,method,headers,body){
  const req=Object.assign(Readable.from(body===undefined?[]:[Buffer.from(body)]),{url,method,headers,socket:{remoteAddress:'127.0.0.1'}});
  const chunks=[], responseHeaders=new Headers();
  const res=new Writable({write(chunk,encoding,callback){chunks.push(Buffer.from(chunk));callback();}});
  res.setHeader=(key,value)=>responseHeaders.set(key,value);
  res.writeHead=(code,values={})=>{
    res.statusCode=code;res.headersSent=true;
    for(const [key,value] of Object.entries(values))res.setHeader(key,value);
  };
  return new Promise((resolve,reject)=>{
    res.on('error',reject);
    res.on('finish',()=>resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:responseHeaders})));
    server.emit('request',req,res);
  });
}

test('prompt-to-video queues one private AI storyboard for concurrent retries',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'aim100-prompt-'));
  const origin='http://localhost:3100';
  let calls=0;
  const {server}=makeApp({PUBLIC_ORIGIN:origin,DATA_DIR:dir,DEMO_ENABLED:'1',AI_ORIGIN:'http://inference.internal',AI_MODEL:'test'},
    {inference:async(url,request)=>{
      calls++;
      const input=JSON.parse(JSON.parse(request.body).messages[1].content);
      assert.match(input.notes,/Earth/);
      return Response.json({message:{content:JSON.stringify({title:'Why seasons change',scenes:[
        {title:'Earth’s tilt',template:'comparison',visual:'Tilt changes sunlight',items:['Direct light','Angled light'],narration:'Earth’s tilt changes how directly sunlight reaches each hemisphere.'},
      ]})}});
    }});
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const headers={origin,'content-type':'application/json'};
    const login=await directRequest(server,'/api/demo','POST',headers,'{}');
    headers.cookie=login.headers.get('set-cookie').split(';')[0];
    const body=JSON.stringify({request:randomUUID(),prompt:'Explain how Earth experiences seasons.',lang:'en',grade:'8',mode:'aes1'});
    const jobs=await Promise.all([1,2].map(()=>directRequest(server,'/api/prompt-video','POST',headers,body)));
    assert.deepEqual(jobs.map(job=>job.status),[202,202]);
    const [a,b]=await Promise.all(jobs.map(job=>job.json()));
    assert.equal(a.id,b.id);
    assert.equal(a.shared,false);
    assert.equal(a.status,'queued');
    assert.deepEqual(a.project.scenes[0].items,['Direct light','Angled light']);
    assert.equal(calls,1);
    const conflict=await directRequest(server,'/api/prompt-video','POST',headers,body.replace('experiences','has'));
    assert.equal(conflict.status,409);
    const logo=await directRequest(server,'/brand.svg','GET',headers);
    assert.match(logo.headers.get('Content-Type'),/image\/svg\+xml/);
  }finally{
    await new Promise(resolve=>server.close(resolve));
    rmSync(dir,{recursive:true,force:true});
  }
});

test('the hosted pilot grants a bounded allowance to the invited teacher without billing',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'aim100-pilot-'));
  const origin='https://pilot.example.test';
  const invite=randomUUID();
  const config={PUBLIC_ORIGIN:origin,DATA_DIR:dir,MEDIA_SECRET:randomUUID(),REGISTRATION_CODE:invite,
    PILOT_TEACHER_EMAIL:'teacher@example.test',PILOT_END_DATE:new Date(Date.now()+86400000*7).toISOString().slice(0,10)};
  assert.throws(()=>makeApp({...config,STRIPE_SECRET_KEY:'sk_test_example'}),/no Stripe credentials/);
  const {server}=makeApp(config);
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const headers={origin,'content-type':'application/json'};
    const catalogue=await (await directRequest(server,'/api/config','GET',headers)).json();
    assert.equal(catalogue.noncommercial,true);
    assert.deepEqual(catalogue.plans,{});
    assert.equal(catalogue.billing,false);
    for(const path of ['/legal','/policies.md']){
      const policy=await (await directRequest(server,path,'GET',headers)).text();
      assert.doesNotMatch(policy,/subscription and refund|renews monthly|recurring USD price/i);
      assert.match(policy,/payments are disabled/);
      assert.match(policy,/Acceptable Use/);
    }
    const register=email=>directRequest(server,'/api/register','POST',headers,JSON.stringify({email,invite,password:'a sufficiently long password'}));
    assert.equal((await register('other@example.test')).status,403);
    const result=await register('teacher@example.test');
    assert.equal(result.status,200);
    assert.match(result.headers.get('set-cookie'),/; Secure/);
    headers.cookie=result.headers.get('set-cookie').split(';')[0];
    const subscription=await (await directRequest(server,'/api/billing','GET',headers)).json();
    assert.equal(subscription.active,true);
    assert.equal(subscription.sub.plan,'Explore');
    assert.equal(subscription.sub.ends,Date.parse(config.PILOT_END_DATE+'T00:00:00Z')/1000);
    const checkout=await directRequest(server,'/api/checkout','POST',headers,JSON.stringify({plan:'Explore'}));
    assert.equal(checkout.status,503);
  }finally{
    await new Promise(resolve=>server.close(resolve));
    rmSync(dir,{recursive:true,force:true});
  }
});
test('backup restore checks hashes, preserves media and invalidates former access',()=>{
  const dir=mkdtempSync(join(tmpdir(),'aim100-restore-'));
  const data=join(dir,'db'),sealed=join(dir,'backup'),out=join(dir,'restored');
  const helper=fileURLToPath(new URL('../backup.mjs',import.meta.url));
  const db=openDb(join(data,'aim100.sqlite'));
  try{
    run(db,'INSERT INTO teachers(id,email,password) VALUES(?,?,?)','test','offline@example.invalid','');
    run(db,"INSERT INTO subscriptions(owner,status,plan,starts,ends) VALUES('test','demo','Complete',?,?)",now()-2,now()+60);
    run(db,"INSERT INTO sessions VALUES('old','test',?)",now()+60);
    const item=reserve(db,'test','first',project);
    const pending=reserve(db,'test','second',project);
    changeJob(db,item.id,'ready');
    run(db,"UPDATE jobs SET share='old' WHERE id=?",item.id);
    mkdirSync(join(data,'media'));
    writeFileSync(join(data,'media',item.id+'.mp4'),'offline fixture');
    writeFileSync(join(data,'media',item.id+'.vtt'),'WEBVTT\n');
    execFileSync(process.execPath,[helper,'create',data,sealed],{stdio:'pipe'});
    execFileSync(process.execPath,[helper,'restore',sealed,out],{stdio:'pipe'});
    const recovered=openDb(join(out,'aim100.sqlite'));
    try{
      assert.equal(readFileSync(join(out,'media',item.id+'.mp4'),'utf8'),'offline fixture');
      assert.equal(one(recovered,'SELECT count(*) n FROM sessions').n,0);
      assert.equal(one(recovered,'SELECT share FROM jobs WHERE id=?',item.id).share,null);
      assert.equal(one(recovered,'SELECT status FROM jobs WHERE id=?',pending.id).status,'failed');
    }finally{recovered.close();}
  }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
