// SPDX-License-Identifier: MIT
import {createServer} from 'node:http';
import {randomBytes,randomUUID,scrypt,timingSafeEqual,createHmac} from 'node:crypto';
import {createReadStream,readFileSync,statSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {all,changeJob,hash,limit,now,one,openDb,paid,reserve,run,tx,view} from './db.mjs';
import {billing} from './billing.mjs';
import {samples,validateProject,Problem} from './lessons.mjs';
import {createPlanner} from './scene-planner.mjs';
import {legalPage,policyText} from './legal.mjs';
import {languages,modes,plans,templates} from './catalog.mjs';
import {queue} from './queue.mjs';
const root=dirname(fileURLToPath(import.meta.url));
const derive=promisify(scrypt);
const time=12*3600;
const uid=()=>randomBytes(32).toString('hex');
const sessionCookie='aim100';
const json=(res,data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
const type={'/':'text/html','/student':'text/html','/client.mjs':'text/javascript','/locale.mjs':'text/javascript','/studio.css':'text/css','/brand.svg':'image/svg+xml','/policies.md':'text/plain'};
const cookie=(req)=>String(req.headers.cookie||'').split(/;\s*/u).find(v=>v.startsWith(sessionCookie+'='))?.split('=')[1];
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const toHash=async(password,salt)=>(await derive(password,salt,64)).toString('hex');
const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
async function body(req,size=48000){
  const list=[];
  let total=0;
  for await(const chunk of req){
    total+=chunk.length;
    if(total>size)throw new Problem(413,'invalid');
    list.push(chunk);
  }
  return Buffer.concat(list);
}
async function object(req){
  if(!String(req.headers['content-type']).startsWith('application/json'))throw new Problem(415,'invalid');
  try{
    const value=JSON.parse(await body(req));
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error();
    return value;
  }catch(error){if(error instanceof Problem)throw error;throw new Problem(400,'invalid');}
}
export function makeApp(env=process.env,dependencies={}){
  const config={...env,PUBLIC_ORIGIN:env.PUBLIC_ORIGIN||'http://localhost:3100'};
  const origin=new URL(config.PUBLIC_ORIGIN);
  if(origin.origin!==config.PUBLIC_ORIGIN||(!['localhost','127.0.0.1'].includes(origin.hostname)&&origin.protocol!=='https:'))throw Error('Set a canonical HTTPS PUBLIC_ORIGIN.');
  const secure=origin.protocol==='https:';
  const demo=config.DEMO_ENABLED==='1';
  const pilotEmail=config.PILOT_TEACHER_EMAIL?.trim().toLowerCase();
  const pilotDate=config.PILOT_END_DATE;
  const pilotEnds=pilotDate?Date.parse(pilotDate+'T00:00:00Z')/1000:0;
  if(demo&&secure)throw Error('Demo access is restricted to local development.');
  if(secure&&(!config.MEDIA_SECRET||config.MEDIA_SECRET.length<32||!config.REGISTRATION_CODE||config.REGISTRATION_CODE.length<24))throw Error('Set MEDIA_SECRET and REGISTRATION_CODE.');
  if(pilotEmail||pilotDate){
    if(!secure||!pilotEmail||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pilotEmail)||
      !/^\d{4}-\d{2}-\d{2}$/.test(pilotDate||'')||!Number.isSafeInteger(pilotEnds)||
      new Date(pilotEnds*1000).toISOString().slice(0,10)!==pilotDate||pilotEnds>now()+31*86400||
      config.STRIPE_SECRET_KEY||config.STRIPE_WEBHOOK_SECRET)throw Error('Use HTTPS, an invited teacher, a pilot end date within 31 days, and no Stripe credentials.');
  }
  const mediaSecret=config.MEDIA_SECRET||uid();
  const data=resolve(config.DATA_DIR||join(root,'data'));
  const db=openDb(join(data,'aim100.sqlite'));
  const renderer=queue(db,resolve(config.SPOOL_DIR||join(data,'spool')),join(data,'media'));
  const pay=billing(config,db);
  const planner=createPlanner(config,dependencies.inference);
  const promptJobs=new Map();
  const locks=new Map();
  async function lock(id,fn){
    const previous=locks.get(id)||Promise.resolve();
    const operation=previous.catch(()=>{}).then(fn);
    locks.set(id,operation);
    try{return await operation;}
    finally{if(locks.get(id)===operation)locks.delete(id);}
  }
  function lookup(req){
    const token=cookie(req);
    if(!token||!/^[a-f0-9]{64}$/.test(token))return;
    return one(db,`SELECT teachers.* FROM sessions JOIN teachers ON owner=id WHERE token=? AND until>? AND deleted IS NULL`,hash(token),now());
  }
  function setSession(res,user){
    const token=uid();
    run(db,'INSERT INTO sessions VALUES(?,?,?)',hash(token),user.id,now()+time);
    res.setHeader('Set-Cookie',sessionCookie+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+time+(secure?'; Secure':''));
  }
  function clear(req,res){
    if(cookie(req))run(db,'DELETE FROM sessions WHERE token=?',hash(cookie(req)));
    res.setHeader('Set-Cookie',sessionCookie+'=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'+(secure?'; Secure':''));
  }
  const sign=(id,token,until)=>createHmac('sha256',mediaSecret).update([id,token,until].join(':')).digest('hex');
  const mediaURL=(id,ext,token,share='')=>{
    const until=now()+300;
    return '/m/'+id+'.'+ext+'?e='+until+'&s='+sign(id,token,until)+(share?'&k='+share:'');
  };
  function urls(row,req,share){
    const token=share?hash(share):cookie(req);
    return {video:mediaURL(row.id,'mp4',token,share),captions:mediaURL(row.id,'vtt',token,share)};
  }
  const ownerJob=(id,user)=>{
    const row=one(db,'SELECT * FROM jobs WHERE id=? AND owner=?',id,user.id);
    if(!row)throw new Problem(404,'missing');
    return row;
  };
  function stream(req,res,url,id,ext){
    const row=one(db,"SELECT * FROM jobs WHERE id=? AND status='ready'",id);
    const share=url.searchParams.get('k');
    const access=share&&/^[a-f0-9]{64}$/.test(share)&&row?.share===hash(share)?hash(share):
      row&&lookup(req)?.id===row.owner?cookie(req):null;
    const expiry=Number(url.searchParams.get('e'));
    if(!access||!Number.isSafeInteger(expiry)||expiry<now()||expiry>now()+300||!equal(sign(id,access,expiry),url.searchParams.get('s')))throw new Problem(404,'missing');
    const filename=renderer.path(id,ext);
    let size;
    try{size=statSync(filename).size;}catch{throw new Problem(404,'missing');}
    const headers={'Content-Type':ext==='mp4'?'video/mp4':'text/vtt; charset=utf-8','Accept-Ranges':'bytes'};
    if(url.searchParams.has('download'))headers['Content-Disposition']='attachment; filename="aim-for-100.'+ext+'"';
    let start=0,end=size-1;
    if(req.headers.range){
      const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if(!match||(!match[1]&&!match[2])){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();}
      start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
      end=match[1]&&match[2]?Math.min(Number(match[2]),end):end;
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();}
      headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
    }
    headers['Content-Length']=end-start+1;
    res.writeHead(req.headers.range?206:200,headers);
    if(req.method==='HEAD')return res.end();
    const source=createReadStream(filename,{start,end});
    source.on('error',()=>res.destroy());
    res.on('close',()=>source.destroy());
    source.pipe(res);
  }
  async function serve(req,res){
    const url=new URL(req.url,origin);
    const path=url.pathname,method=req.method;
    if(path==='/health'&&method==='GET')return json(res,{ok:true});
    if((path==='/legal'||path==='/policies.md')&&method==='GET'){
      const markdown=policyText(readFileSync(join(root,'POLICIES.md'),'utf8'),Boolean(pilotEmail));
      res.writeHead(200,{'Content-Type':(path==='/legal'?'text/html':'text/plain')+'; charset=utf-8'});
      return res.end(path==='/legal'?legalPage(markdown,config.SUPPORT_EMAIL):markdown);
    }
    if(method==='GET'&&Object.hasOwn(type,path)){
      const name=path==='/'||path==='/student'?'index.html':path.slice(1);
      const filename=join(root,'public',name);
      res.writeHead(200,{'Content-Type':type[path]+'; charset=utf-8'});
      return res.end(readFileSync(filename));
    }
    if(path==='/api/stripe/events'&&method==='POST'){
      await pay.event(await body(req,262144),req.headers['stripe-signature']);
      return json(res,{received:true});
    }
    if(method!=='GET'&&method!=='HEAD'&&req.headers.origin!==origin.origin)throw new Problem(403,'origin');
    const ip=config.TRUST_PROXY==='1'?String(req.headers['x-forwarded-for']||'').split(',').at(-1).trim():req.socket.remoteAddress;
    const media=path.match(/^\/m\/([\da-f-]+)\.(mp4|vtt)$/);
    if(media&&['GET','HEAD'].includes(method))return stream(req,res,url,media[1],media[2]);
    if(path==='/api/config'&&method==='GET')return json(res,{modes,plans:pilotEmail?{}:plans,languages,templates,samples,demo,noncommercial:Boolean(pilotEmail),ai:planner.enabled,billing:pay.enabled,invite:Boolean(config.REGISTRATION_CODE),contact:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.SUPPORT_EMAIL||'')?config.SUPPORT_EMAIL:null});
    if(path==='/api/shared'&&method==='GET'){
      limit(db,'share:'+ip,100,60);
      const token=url.searchParams.get('key');
      if(!token||!/^[a-f0-9]{64}$/.test(token))throw new Problem(404,'missing');
      const row=one(db,`SELECT jobs.* FROM jobs JOIN teachers ON owner=teachers.id WHERE share=? AND status='ready' AND deleted IS NULL`,hash(token));
      if(!row)throw new Problem(404,'missing');
      const {title,lang}=JSON.parse(row.project);
      return json(res,{title,lang,...urls(row,req,token)});
    }
    if(['/api/login','/api/register','/api/demo'].includes(path)&&method==='POST'){
      limit(db,'auth:'+ip,20,900);
      const input=await object(req);
      let user;
      if(path==='/api/demo'){
        if(!demo)throw new Problem(404,'missing');
        const id=randomUUID();
        tx(db,()=>{
          run(db,'INSERT INTO teachers(id,email,password) VALUES(?,?,?)',id,id+'@demo.invalid','');
          run(db,`INSERT INTO subscriptions(owner,status,plan,starts,ends) VALUES(?,'demo','Complete',?,?)`,id,now(),now()+30*86400);
        });
        user={id};
      }else{
        const email=typeof input.email==='string'?input.email.trim().toLowerCase():'';
        if(email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof input.password!=='string'||input.password.length<12||input.password.length>128)throw new Problem(400,'credentials');
        user=one(db,'SELECT * FROM teachers WHERE email=? AND deleted IS NULL',email);
        if(path==='/api/register'){
          if(config.REGISTRATION_CODE&&!equal(config.REGISTRATION_CODE,input.invite))throw new Problem(403,'inviteInvalid');
          if(pilotEmail&&(!equal(pilotEmail,email)||pilotEnds<=now()))throw new Problem(403,'inviteInvalid');
          const salt=uid();
          const stored=salt+':'+await toHash(input.password,salt);
          const id=randomUUID();
          tx(db,()=>{
            if(!run(db,'INSERT OR IGNORE INTO teachers(id,email,password) VALUES(?,?,?)',id,email,stored).changes)throw new Problem(409,'emailInUse');
            if(pilotEmail)run(db,`INSERT INTO subscriptions(owner,status,plan,starts,ends) VALUES(?,'demo','Explore',?,?)`,id,now(),pilotEnds);
          });
          user={id};
        }else{
          const [salt,key]=(user?.password||'').split(':');
          const digest=await toHash(input.password,salt||'aim100-invalid-account-fallback');
          if(!key||!equal(key,digest))throw new Problem(401,'credentials');
        }
      }
      setSession(res,user);
      return json(res,{ok:true});
    }
    const user=lookup(req);
    if(path==='/api/me'&&method==='GET')return json(res,{email:user?.email||null});
    if(!user)throw new Problem(401,'auth');
    if(method!=='GET')limit(db,'mutate:'+user.id,90,60);
    if(path==='/api/logout'&&method==='POST'){clear(req,res);return json(res,{ok:true});}
    if(path==='/api/draft'&&method==='POST'){
      if(planner.enabled)limit(db,'planner:'+user.id,8,60);
      return json(res,await planner.create(await object(req)));
    }
    if(path==='/api/prompt-video'&&method==='POST'){
      const {request,prompt,lang,mode,grade}=await object(req);
      if(typeof request!=='string'||!uuid.test(request)||typeof prompt!=='string'||!prompt.trim()||prompt.length>4800||
        !Object.hasOwn(languages,lang)||!modes.some(item=>item.id===mode)||typeof grade!=='string'||!/^([1-9]|1[0-2])$/.test(grade))throw new Problem(400,'invalid');
      const input={topic:'',notes:prompt.trim(),objectives:'',lang,mode,grade};
      const prefix='prompt:'+request+':';
      const key=prefix+hash(JSON.stringify(input));
      const existing=one(db,'SELECT * FROM jobs WHERE owner=? AND request LIKE ?',user.id,prefix+'%');
      if(existing){
        if(existing.request!==key)throw new Problem(409,'conflict');
        return json(res,view(existing),202);
      }
      if(!planner.enabled)throw new Problem(503,'plannerUnavailable');
      const pendingKey=user.id+':'+prefix;
      let pending=promptJobs.get(pendingKey);
      if(pending&&pending.key!==key)throw new Problem(409,'conflict');
      if(!pending){
        const subscription=paid(db,user.id);
        if(!subscription.active)throw new Problem(402,'subscribe');
        if((subscription.used[mode]||0)>=plans[subscription.sub.plan].quotas[mode])throw new Problem(409,'quota');
        limit(db,'planner:'+user.id,8,60);
        const work=planner.create(input).then(project=>view(reserve(db,user.id,key,validateProject(project))));
        pending={key,work};
        promptJobs.set(pendingKey,pending);
        work.then(()=>promptJobs.delete(pendingKey),()=>promptJobs.delete(pendingKey));
      }
      return json(res,await pending.work,202);
    }
    if(path==='/api/jobs'&&method==='GET')return json(res,all(db,'SELECT * FROM jobs WHERE owner=? ORDER BY created DESC,id DESC LIMIT 500',user.id).map(view));
    if(path==='/api/jobs'&&method==='POST'){
      const data=await object(req);
      if(typeof data.request!=='string'||!uuid.test(data.request))throw new Problem(400,'invalid');
      return json(res,view(reserve(db,user.id,data.request,validateProject(data.project))),202);
    }
    const job=path.match(/^\/api\/jobs\/([\da-f-]+)\/(media|share|cancel|retry)$/);
    if(job){
      const [,id,action]=job,row=ownerJob(id,user);
      if(action==='media'&&method==='GET'&&row.status==='ready')return json(res,urls(row,req,''));
      if(action==='cancel'&&method==='POST'){
        if(changeJob(db,id,'cancelled'))renderer.erase(id);
        return json(res,{ok:true});
      }
      if(action==='share'&&method==='DELETE'){
        run(db,'UPDATE jobs SET share=NULL WHERE id=?',id);
        return json(res,{ok:true});
      }
      if(action==='share'&&method==='POST'&&row.status==='ready'){
        const key=uid();
        run(db,'UPDATE jobs SET share=? WHERE id=?',hash(key),id);
        return json(res,{url:origin.origin+'/student#'+key});
      }
      if(action==='retry'&&method==='POST'&&['failed','cancelled'].includes(row.status)){
        const body=await object(req);
        if(typeof body.request!=='string'||!uuid.test(body.request))throw new Problem(400,'invalid');
        return json(res,view(reserve(db,user.id,body.request,JSON.parse(row.project))),202);
      }
      throw new Problem(409,'conflict');
    }
    if(path==='/api/billing'&&method==='GET')return json(res,{...paid(db,user.id),invoices:all(db,'SELECT stamp,cents,status FROM invoices WHERE owner=? ORDER BY stamp DESC',user.id)});
    if(path==='/api/checkout'&&method==='POST'){
      const {plan}=await object(req);
      const url=await lock(user.id,()=>{
        const current=one(db,'SELECT * FROM teachers WHERE id=? AND deleted IS NULL',user.id);
        if(!current)throw new Problem(401,'auth');
        return pay.checkout(current,plan);
      });
      return json(res,{url});
    }
    if(path==='/api/billing/cancel'&&method==='POST'){
      await lock(user.id,()=>pay.cancel(user));
      return json(res,{ok:true});
    }
    if(path==='/api/export'&&method==='GET'){
      res.setHeader('Content-Disposition','attachment; filename="aim-for-100-data.json"');
      return json(res,{email:user.email,billing:paid(db,user.id),invoices:all(db,'SELECT stamp,cents,status FROM invoices WHERE owner=?',user.id),jobs:all(db,'SELECT * FROM jobs WHERE owner=? ORDER BY created DESC',user.id).map(view)});
    }
    if(path==='/api/account'&&method==='DELETE')return lock(user.id,async()=>{
      const data=await object(req);
      const [salt,key]=(user.password||'').split(':');
      if(key&&(typeof data.password!=='string'||data.password.length>128||!equal(await toHash(data.password,salt),key)))throw new Problem(401,'credentials');
      const current=one(db,'SELECT * FROM teachers WHERE id=? AND deleted IS NULL',user.id);
      if(!current)throw new Problem(401,'auth');
      if(current.customer)await pay.cancel(current,true);
      const records=all(db,'SELECT id FROM jobs WHERE owner=?',user.id);
      // Hide content and revoke links before removing media. A restart can resume a pending deletion.
      tx(db,()=>{
        run(db,'UPDATE teachers SET deleted=? WHERE id=?',now(),user.id);
        run(db,'UPDATE jobs SET share=NULL WHERE owner=?',user.id);
        run(db,'DELETE FROM sessions WHERE owner=?',user.id);
        for(const row of records)changeJob(db,row.id,'cancelled');
      });
      for(const row of records)renderer.erase(row.id);
      run(db,'DELETE FROM teachers WHERE id=?',user.id);
      clear(req,res);
      return json(res,{ok:true});
    });
    throw new Problem(404,'missing');
  }
  function tick(){
    for(const {id} of all(db,'SELECT id FROM teachers WHERE deleted IS NOT NULL')){
      for(const job of all(db,'SELECT id FROM jobs WHERE owner=?',id))renderer.erase(job.id);
      run(db,'DELETE FROM teachers WHERE id=?',id);
    }
    renderer.tick();
  }
  const interval=setInterval(()=>{try{tick();}catch(error){console.error('queue',error.code||error.name);}},500);
  interval.unref();
  const server=createServer((req,res)=>{
    for(const [name,value] of Object.entries({
      'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
      'X-Robots-Tag':'noindex, nofollow','Permissions-Policy':'camera=(), microphone=(), geolocation=()',
      'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'",
      ...(secure?{'Strict-Transport-Security':'max-age=31536000'}:{}),
    }))res.setHeader(name,value);
    serve(req,res).catch(error=>{
      if(res.headersSent)return res.destroy();
      if(!(error instanceof Problem))console.error('request',error.code||error.name);
      json(res,{error:error instanceof Problem?error.code:'internal'},error.status||500);
    });
  });
  server.requestTimeout=20000;
  server.on('close',()=>{clearInterval(interval);db.close();});
  return {server,db,tick};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {server}=makeApp();
  server.listen(Number(process.env.PORT)||3100,process.env.HOST||'127.0.0.1',()=>console.log('Aim for 100 is listening.'));
}
