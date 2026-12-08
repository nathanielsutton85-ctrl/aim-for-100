// SPDX-License-Identifier: MIT
import {translate,rtl,order} from './locale.mjs';
const app=document.querySelector('#app');
const student=location.pathname==='/student';
function savedLanguage(){
  try{return localStorage.getItem('aim-lang');}catch{return null;}
}
const savedLang=savedLanguage();
const focus=(selector)=>document.querySelector(selector)?.focus();
const $=(selector)=>document.querySelector(selector);
const esc=(value)=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const fmt=(value)=>new Intl.NumberFormat(state.lang).format(value);
const date=(value)=>new Intl.DateTimeFormat(state.lang,{dateStyle:'medium'}).format(new Date(value*1000));
const cash=(value)=>new Intl.NumberFormat(state.lang,{style:'currency',currency:'USD',currencyDisplay:'code'}).format(value/100);
const icons={brand:'M4 7l8-4 8 4v5c0 4-3 7-8 9-5-2-8-5-8-9zm5 5 2 2 4-5',create:'M12 5v14M5 12h14',library:'M4 6h16v13H4z M4 9h16M9 6l2 3m4-3 2 3',billing:'M3 6h18v12H3zm0 4h18m-14 4h4',settings:'M12 8a4 4 0 1 0 .01 0M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',lesson:'M5 3h10l4 4v14H5z M14 3v5h5M8 12h8m-8 4h6',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v5l3 2',globe:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-4 4-4 14 0 18 4-4 4-14 0-18',lock:'M6 10h12v10H6zm3 0V7a3 3 0 0 1 6 0v3',spark:'M12 2l2.7 7.3L22 12l-7.3 2.7L12 22l-2.7-7.3L2 12l7.3-2.7z',arrow:'M5 12h14m-5-5 5 5-5 5',play:'M8 5l11 7-11 7z',check:'M5 12l4 4L19 6'};
const icon=(name)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
const state={lang:order.includes(savedLang)?savedLang:'en',
  page:new URLSearchParams(location.search).get('page')==='billing'?'billing':'create',
  user:null,config:null,project:null,request:null,promptRequest:null,jobs:[],libraryFilter:'all',libraryGrouping:'none',guide:'offer',bill:null,stage:'lesson',
  form:{topic:'',notes:'',grade:'8',objectives:'',mode:'aes1'},showRegister:false,authEmail:'',player:null,link:null,notice:null};
state.form.lang=state.lang;
const t=(key)=>translate(state.lang,key);
const attr=(lang)=>'lang="'+esc(lang)+'" dir="'+(rtl(lang)?'rtl':'ltr')+'"';
const bdi=(value)=>'<bdi>'+esc(value)+'</bdi>';
const active=(job)=>['queued','narrating','rendering'].includes(job.status);
const log=(key,kind='error')=>{state.notice={key,kind};updateNotice();};
function updateNotice(){
  const pane=$('#notice');
  if(pane){pane.className='notice '+(state.notice?.kind||'');pane.textContent=state.notice?t(state.notice.key):'';}
}
async function api(path,method='GET',data){
  const timeout=AbortSignal.timeout(path==='/draft'||path==='/prompt-video'?105_000:25_000);
  try{
    const response=await fetch('/api'+path,{method,signal:timeout,headers:method==='GET'?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
    const value=await response.json();
    if(!response.ok)throw Error(value.error||'internal');
    return value;
  }catch(error){
    if(timeout.aborted)throw Error('requestTimeout');
    if(error instanceof TypeError)throw Error('connectionError');
    throw error;
  }
}
function button(label,action,id='',cls='button',glyph=''){
  return '<button type="button" class="'+cls+'" data-action="'+action+'" data-id="'+esc(id)+'">'+(glyph?icon(glyph):'')+t(label)+'</button>';
}
const field=(name,html)=>'<label class="field"><span>'+t(name)+'</span>'+html+'</label>';
const dropdown=(name,options,value,attrs='')=>'<select name="'+name+'" '+attrs+'>'+Object.entries(options).map(([key,label])=>'<option value="'+esc(key)+'" '+(key===value?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>';
const language=()=>'<label class="language">'+icon('globe')+dropdown('ui-lang',state.config.languages,state.lang,'aria-label="'+esc(t('interface'))+'"')+'</label>';
const brand=()=>'<div class="brand"><img class="brand-logo" src="/brand.svg" alt="" width="52" height="52"><span><strong>Aim for <em>100</em></strong><small>'+t('studio')+'</small></span></div>';
const foot=()=>'<footer><span>Aim for 100</span>'+[['terms','termsLink'],['privacy','privacyLink'],['accessibility','accessLink'],['','policies']].map(([id,key])=>'<a href="/legal'+(id?'#'+id:'')+'">'+t(key)+'</a>').join('')+(state.config.contact?'<a href="mailto:'+esc(state.config.contact)+'">'+t('contact')+'</a>':'')+'</footer>';
const notice=()=>'<div id="notice" role="status" aria-atomic="true"></div>';
function frame(content){
  const pages=state.config.noncommercial?['create','library','settings']:['create','library','billing','settings'];
  app.innerHTML='<a class="skip-link" href="#main-content">'+t('skipContent')+'</a><div class="workspace"><aside>'+brand()+'<nav aria-label="'+t('studio')+'">'+pages.map(page=>
    '<button class="nav '+(page===state.page?'selected':'')+'" '+(page===state.page?'aria-current="page"':'')+' data-action="page" data-id="'+page+'">'+icon(page)+'<span>'+t(page)+'</span></button>').join('')+'</nav><div class="aside-bottom">'+icon('lock')+'<span>'+t('private')+'</span></div></aside><main id="main-content" tabindex="-1"><header class="top"><div class="crumb">'+t(state.page)+'</div>'+language()+'</header><div class="content">'+notice()+content+foot()+'</div></main></div>';
  updateNotice();
}
function heading(title,subtitle=''){
  return '<div class="heading"><h1 tabindex="-1">'+t(title)+'</h1>'+(subtitle?'<p>'+t(subtitle)+'</p>':'')+'</div>';
}
function auth(){
  app.innerHTML='<div class="entry"><header>'+brand()+language()+'</header><main class="entry-grid"><section class="intro"><span class="illustration" aria-hidden="true"><span class="paper">'+icon('play')+'</span><span class="star">'+icon('spark')+'</span></span><h1>'+t('welcome')+'</h1><p>'+t('promise')+'</p></section><section class="card auth"><h2>'+t(state.showRegister?'register':'signin')+'</h2>'+notice()+'<form id="auth-form">'+
    field('email','<input name="email" type="email" autocomplete="username" value="'+esc(state.authEmail)+'" required>')+
    field('password','<input name="password" type="password" autocomplete="'+(state.showRegister?'new-password':'current-password')+'" minlength="12" maxlength="128" required>')+
    (state.showRegister&&state.config.invite?field('invite','<input name="invite" type="password" required>'):'')+
    '<button class="button primary">'+t(state.showRegister?'register':'signin')+'</button></form>'+'<div class="auth-switch"><span>'+t(state.showRegister?'existingAccount':'newTeacher')+'</span>'+button(state.showRegister?'signin':'register','register','','button plain')+'</div>'+
    (state.config.demo?button('demo','demo','','button soft'):'')+'</section></main>'+foot()+'</div>';
  updateNotice();
}
function lesson(){
  const f=state.form;
  const modes=state.config.modes;
  return '<div class="editor-grid"><section class="card lesson"><div class="lesson-header"><h2>'+icon('lesson')+t('promptTitle')+'</h2>'+button('loadSample','sample','','button plain','spark')+'</div>'+
    '<label class="field"><span>'+t('prompt')+'</span><textarea required name="notes" maxlength="4800" rows="7" dir="auto" aria-describedby="lesson-privacy" placeholder="'+esc(t('promptExample'))+'">'+esc(f.notes)+'</textarea></label>'+
    '<div class="lesson-note"><p id="lesson-privacy" class="subtle helper">'+icon('lock')+t('privacy')+'</p><output id="note-length" class="character-count" aria-label="'+esc(t('noteLength'))+'">'+fmt(f.notes.length)+' / '+fmt(4800)+'</output></div>'+
    '<div class="two">'+field('grade',dropdown('grade',Object.fromEntries(Array.from({length:12},(_,i)=>[String(i+1),fmt(i+1)])),f.grade))+
    field('language',dropdown('lang',state.config.languages,f.lang))+'</div>'+
    '</section><div class="side"><section class="card mode"><h2>'+icon('clock')+t('mode')+'</h2><p class="subtle">'+t('modeHelp')+'</p><fieldset aria-label="'+t('mode')+'">'+modes.map(mode=>'<label class="mode-row"><input type="radio" name="mode" value="'+mode.id+'" '+(mode.id===f.mode?'checked':'')+'><bdi>'+mode.name+'</bdi><span>'+t('upTo')+' '+new Intl.NumberFormat(state.lang,{style:'unit',unit:mode.seconds>=60?'minute':'second',unitDisplay:'short'}).format(mode.seconds>=60?mode.seconds/60:mode.seconds)+'</span></label>').join('')+'</fieldset></section></div></div>'+
    '<div class="toolbar"><span class="subtle">'+t(state.config.ai?'promptCredit':'promptOffline')+'</span><div class="actions"><button class="button soft" type="submit" data-intent="draft">'+t('draft')+'</button><button class="button primary" type="submit" data-intent="video"'+(!state.config.ai&&!state.config.previewQueue?' disabled':'')+'>'+icon('play')+t('promptVideo')+'</button></div></div>';
}
function steps(){
  const stages=['lesson','storyboard','render'];
  const current=stages.indexOf(state.stage);
  return '<ol class="steps">'+stages.map((key,i)=>{
    const marker=i<current?icon('check'):fmt(i+1);
    return '<li class="'+(i===current?'current':i<current?'completed':'')+'" '+(i===current?'aria-current="step"':'')+'><span aria-hidden="true">'+marker+'</span>'+t(key)+'</li>';
  }).join('')+'</ol>';
}
function storyboard(){
  const p=state.project;
  if(!p)return '';
  return '<div class="card draft-head"><h2>'+t('storyboard')+'</h2><p>'+t('review')+'</p><p class="subtle">'+t(p.source==='ai'?'aiDraft':'notesDraft')+'</p>'+(p.needsMaterial?'<p class="warning">'+t('needNotes')+'</p>':'')+
    field('title','<input name="project-title" required maxlength="100" value="'+esc(p.title)+'" dir="auto">')+'</div>'+
    '<div class="scenes">'+p.scenes.map((scene,i)=>'<article class="card scene"><div id="scene-preview-'+i+'" class="scene-art '+scene.template+'" '+attr(p.lang)+'><strong>'+esc(scene.visual||scene.title)+'</strong><ol id="scene-labels-'+i+'">'+(scene.items||[]).map(item=>'<li>'+esc(item)+'</li>').join('')+'</ol></div>'+
    '<div class="scene-edit"><div class="scene-top"><h3>'+t('scene')+' '+fmt(i+1)+'</h3>'+(p.scenes.length>1?button('remove','remove',i,'button plain'):'')+'</div>'+
    field('title','<input data-index="'+i+'" data-key="title" required maxlength="100" value="'+esc(scene.title)+'" dir="auto">')+
    field('sceneLayout',dropdown('template',Object.fromEntries(state.config.templates.map(x=>[x,t(x)])),scene.template,'data-index="'+i+'" data-key="template"'))+
    field('visual','<input data-index="'+i+'" data-key="visual" maxlength="90" value="'+esc(scene.visual)+'" dir="auto">')+
    field('sceneItems','<textarea rows="3" data-index="'+i+'" data-key="items" maxlength="139" '+attr(p.lang)+'>'+esc((scene.items||[]).join('\n'))+'</textarea>')+
    field('narration','<textarea rows="3" data-index="'+i+'" data-key="narration" required maxlength="560" '+attr(p.lang)+'>'+esc(scene.narration)+'</textarea>')+'</div></article>').join('')+'</div>'+
    (p.scenes.length<12?button('add','add','','button soft','create'):'')+
    '<div class="toolbar"><div>'+button('back','back','','button plain')+'</div><div class="finalize"><label><input type="checkbox" name="review" required '+(state.review?'checked':'')+'> '+t('confirm')+'</label><button class="button primary">'+icon('play')+t('render')+'</button></div></div>';
}
function guideStorageKey(){
  return 'aim-guide:'+state.user.email;
}
function restoreGuide(){
  try{return localStorage.getItem(guideStorageKey())==='done'?'off':'offer';}
  catch{return 'offer';}
}
function finishGuide(){
  state.guide='off';
  try{localStorage.setItem(guideStorageKey(),'done');}catch{}
}
function firstLessonGuide(){
  if(state.guide==='off'||(state.guide==='offer'&&state.stage!=='lesson'))return '';
  const offering=state.guide==='offer';
  return '<section class="card first-lesson"><div><h2>'+t('firstLesson')+'</h2><p>'+
    t(offering?'firstLessonHelp':state.stage==='lesson'?'guideDraft':'guideRender')+'</p></div><div class="actions">'+
    (offering?button('startGuide','startGuide','','button soft','spark'):'')+
    button('skipGuide','skipGuide','','button plain')+'</div></section>';
}
function create(){
  frame(heading('welcome','promise')+firstLessonGuide()+steps()+'<form id="editor">'+(state.stage==='lesson'?lesson():storyboard())+'</form>');
}
function videoPane(item){
  return '<section class="card playback"><h2 '+attr(item.lang)+'>'+esc(item.title)+'</h2><video controls playsinline preload="metadata" src="'+esc(item.video)+'"><track kind="captions" src="'+esc(item.captions)+'" srclang="'+esc(item.lang)+'" label="'+esc(state.config.languages[item.lang])+'"></video><div class="actions"><a class="button soft" href="'+esc(item.video)+'&amp;download=1">'+t('download')+'</a><a class="button plain" href="'+esc(item.captions)+'&amp;download=1">'+t('captions')+'</a></div></section>';
}
const libraryFilters={
  all:{label:'allVideos',matches:()=>true},
  working:{label:'workingVideos',matches:active},
  ready:{label:'ready',matches:job=>job.status==='ready'},
  attention:{label:'attentionVideos',matches:job=>['failed','cancelled'].includes(job.status)}
};
function libraryFilterBar(){
  return '<div class="library-filters" role="group" aria-label="'+esc(t('libraryStatus'))+'">'+
    Object.entries(libraryFilters).map(([id,{label}])=>'<button type="button" class="button plain" data-action="libraryFilter" data-id="'+id+
      '" aria-controls="jobs" aria-pressed="'+(state.libraryFilter===id)+'">'+t(label)+'</button>').join('')+'</div>';
}
function libraryTools(){
  return '<div class="library-tools">'+libraryFilterBar()+field('groupVideos',dropdown('library-grouping',
    {none:t('noGrouping'),grade:t('groupGrade')},state.libraryGrouping,'aria-controls="jobs"'))+'</div>';
}
function jobList(ready=new Set()){
  const jobs=state.jobs.filter(libraryFilters[state.libraryFilter].matches);
  if(!jobs.length)return '<div class="card empty">'+icon('library')+'<p>'+t(state.jobs.length?'filteredEmpty':'empty')+'</p></div>';
  if(state.libraryGrouping!=='grade')return jobs.map(job=>jobCard(job,ready.has(job.id))).join('');
  const byGrade=new Map();
  for(const job of jobs){
    const grade=Number(job.project.grade);
    const group=Number.isInteger(grade)&&grade>=1&&grade<=12?grade:13;
    if(!byGrade.has(group))byGrade.set(group,[]);
    byGrade.get(group).push(job);
  }
  return [...byGrade].sort(([a],[b])=>a-b).map(([grade,group])=>
    '<section class="job-group" aria-labelledby="grade-group-'+grade+'"><h2 class="job-group-heading" id="grade-group-'+grade+'">'+
    (grade===13?t('unknownGrade'):t('grade')+' '+fmt(grade))+'</h2>'+
    group.map(job=>jobCard(job,ready.has(job.id),'h3')).join('')+'</section>').join('');
}
function jobCard(j,justReady,titleTag='h2'){
  return '<article class="card job"><div class="job-thumb">'+icon('play')+'</div><div class="job-info"><'+titleTag+' '+attr(j.project.lang)+'>'+esc(j.project.title)+'</'+titleTag+'><p><bdi>'+esc(state.config.modes.find(m=>m.id===j.project.mode)?.name)+'</bdi> · '+date(j.created)+' · '+t(j.shared?'shared':'private')+'</p>'+
    '<div class="status '+j.status+(justReady?' just-ready':'')+'">'+t(j.status)+'</div>'+(j.error?'<p class="warning" role="status">'+t(j.error)+'</p>':'')+'</div><div class="job-actions">'+
    (j.status==='ready'?button('watch','watch',j.id,'button primary','play')+button('openDraft','openDraft',j.id,'button plain')+
      (j.shared?button('revoke','revoke',j.id,'button plain'):'')+button('share','share',j.id,'button soft'):
      active(j)?button('openDraft','openDraft',j.id,'button soft')+button('cancel','cancel',j.id,'button plain'):
      button('retry','retry',j.id,'button soft')+button('openDraft','openDraft',j.id,'button plain'))+'</div></article>';
}
function libraryRenderHint(){return t('next');}
function library(){
  frame('<div class="page-entry">'+heading('library')+button('create','page','create','button primary','create')+'</div><p id="library-hint" class="subtle library-hint">'+(state.jobs.some(active)?libraryRenderHint():'')+'</p>'+
    (state.link?'<div class="card share"><label class="field"><span>'+t('shared')+'</span><input id="share-url" readonly value="'+esc(state.link)+'" dir="ltr"></label>'+button('copy','copy','','button soft')+'</div>':'')+
    (state.player?videoPane(state.player):'')+libraryTools()+'<div id="jobs" class="job-list" aria-live="polite">'+jobList()+'</div>');
}
function billing(){
  const b=state.bill;
  frame(heading('billing')+'<div class="card bill"><h2>'+t('sandbox')+'</h2><p>'+t('renewal')+'</p>'+
    (!state.config.billing?'<p class="warning">'+t('noBilling')+'</p>':'')+
    '<p><strong>'+t('status')+'</strong> · '+(b?.sub?(b.active?t('active'):t(b.sub.status))+' '+bdi(b.sub.plan||''):t('noSub'))+'</p>'+
    (b?.sub?.ends?'<p>'+t('periodEnd')+' · '+date(b.sub.ends)+'</p>':'')+
    (b?.sub?.cancel?'<p>'+t('ends')+'</p>':b?.sub?.stripe_id&&!['canceled','incomplete_expired'].includes(b.sub.status)?button('cancelPlan','cancelPlan','','button soft'):'')+'</div>'+
    '<div class="plans">'+Object.values(state.config.plans).map(p=>'<section class="card plan"><h2>'+bdi(p.name)+'</h2><p class="plan-price"><strong class="price">'+bdi(cash(p.cents))+'</strong><span class="subtle">'+t('monthlyPrice')+'</span></p><p class="subtle plan-allowance">'+t('monthlyVideos')+'</p><dl>'+
      state.config.modes.map(mode=>'<div><dt><bdi>'+mode.name+'</bdi></dt><dd>'+fmt(p.quotas[mode.id])+(b?.active&&b.sub.plan===p.name&&b.used[mode.id]?' <small>(' +fmt(p.quotas[mode.id]-b.used[mode.id])+' / '+fmt(p.quotas[mode.id])+')</small>':'')+'</dd></div>').join('')+'</dl>'+
      (state.config.billing?button('checkout','checkout',p.name,'button primary'):'')+'</section>').join('')+'</div>'+
    '<section class="card bill"><h2>'+t('history')+'</h2>'+(b?.invoices?.length?'<ul class="invoices">'+b.invoices.map(i=>'<li>'+date(i.stamp)+' · '+bdi(cash(i.cents))+' · '+t(i.status)+'</li>').join('')+'</ul>':'<p>'+t('noInvoices')+'</p>')+'</section>');
}
function settings(){
  frame(heading('settings')+'<section class="card account"><h2>'+bdi(state.user.email)+'</h2><div class="actions"><a class="button soft" href="/api/export">'+t('export')+'</a>'+button('signout','signout','','button plain')+'</div></section>'+
  '<section class="card account danger"><h2>'+t('delete')+'</h2><p>'+t('deleteHelp')+'</p><form id="delete-form">'+
    (state.user.email.endsWith('@demo.invalid')?'':field('password','<input name="password" type="password" autocomplete="current-password" required>'))+
    field('deleteWord','<input name="confirm" required pattern="DELETE" dir="ltr">')+'<button class="button danger-button">'+t('delete')+'</button></form></section>');
}
function paint(){
  document.documentElement.lang=state.lang;
  document.documentElement.dir=rtl(state.lang)?'rtl':'ltr';
  if(student){
    app.innerHTML='<div class="student"><header>'+brand()+language()+'</header><main>'+heading('guest')+notice()+(state.player?videoPane(state.player):'')+'</main>'+foot()+'</div>';
    updateNotice();
  }else if(!state.user?.email)auth();
  else ({create,library,billing,settings})[state.page]();
}
let jobsRequest=0;
async function refreshJobs(render=true,background=false){
  const request=++jobsRequest;
  const list=await api('/jobs');
  if(request!==jobsRequest||!state.user?.email)return;
  if(background&&(state.page!=='library'||state.submitting||state.actionPending||$('#jobs')?.contains(document.activeElement)))return;
  if(JSON.stringify(list)===JSON.stringify(state.jobs))return;
  const previouslyActive=new Set(state.jobs.filter(active).map(job=>job.id));
  const ready=new Set(list.filter(job=>job.status==='ready'&&previouslyActive.has(job.id)).map(job=>job.id));
  state.jobs=list;
  if(render&&state.page==='library'&&$('#jobs')){
    $('#jobs').innerHTML=jobList(ready);
    if(ready.size)log('renderReady','success');
    const hint=$('#library-hint');
    if(hint)hint.textContent=state.jobs.some(active)?libraryRenderHint():'';
  }
}
let pollTimer;
function schedulePoll(delay=3000){
  clearTimeout(pollTimer);
  if(!state.user?.email||state.page!=='library'||document.hidden||!state.jobs.some(active))return;
  pollTimer=setTimeout(async()=>{
    if(state.page!=='library'||document.hidden)return;
    if(state.actionPending||state.submitting||$('#jobs')?.contains(document.activeElement)){schedulePoll();return;}
    try{await refreshJobs(true,true);}
    catch{schedulePoll(12_000);return;}
    schedulePoll();
  },delay);
}
async function go(page,moveFocus=true,loadJobs=true){
  if(page==='billing'&&state.config.noncommercial)page='create';
  if(page==='library'&&loadJobs)await refreshJobs(false);
  if(page==='billing')state.bill=await api('/billing');
  state.page=page;
  state.notice=null;
  state.player=null;
  state.link=null;
  paint();
  schedulePoll();
  if(moveFocus)focus('h1');
}
function cleared(){
  state.user=null;
  clearTimeout(pollTimer);
  state.authEmail='';
  state.jobs=[];
  state.libraryFilter='all';
  state.libraryGrouping='none';
  state.guide='offer';
  state.bill=null;
  state.project=null;
  state.promptRequest=null;
  state.review=false;
  state.page='create';
  state.stage='lesson';
  state.form={topic:'',notes:'',objectives:'',grade:'8',lang:state.lang,mode:'aes1'};
  paint();
}
const job=(id)=>state.jobs.find(x=>x.id===id);
function recordJob(row){
  ++jobsRequest;
  state.jobs=[row,...state.jobs.filter(item=>item.id!==row.id)];
}
async function showQueued(row){
  recordJob(row);
  if(state.guide!=='off')finishGuide();
  state.libraryFilter='all';
  state.stage='lesson';
  await go('library',true,false);
  log('sent','success');
}
const actions={
  startGuide:()=>{
    state.guide='running';
    if(!state.form.notes.trim())Object.assign(state.form,state.config.samples[state.form.lang]);
    state.promptRequest=null;
    paint();
    focus('[data-intent="draft"]');
  },
  skipGuide:()=>{
    finishGuide();
    paint();
    focus(state.stage==='lesson'?'[name="notes"]':'[name="project-title"]');
  },
  libraryFilter:(id)=>{
    if(!Object.hasOwn(libraryFilters,id)||state.libraryFilter===id)return;
    state.libraryFilter=id;
    for(const control of document.querySelectorAll('.library-filters button'))
      control.setAttribute('aria-pressed',String(control.dataset.id===id));
    $('#jobs').innerHTML=jobList();
  },
  page:(page)=>go(page),register:()=>{state.showRegister=!state.showRegister;state.notice=null;paint();focus('#auth-form [name="email"]');},
  demo:async()=>{await api('/demo','POST',{}); state.user=await api('/me');state.guide=restoreGuide();await go(state.page);},
  sample:()=>{Object.assign(state.form,state.config.samples[state.form.lang]);state.promptRequest=null;paint();focus('[name="notes"]');},
  back:()=>{state.stage='lesson';paint();focus('[name="notes"]');},
  add:()=>{state.project.scenes.push({title:'',narration:'',template:'diagram',visual:''});state.request=null;state.review=false;paint();},
  remove:(id)=>{state.project.scenes.splice(Number(id),1);state.request=null;state.review=false;paint();},
  watch:async(id)=>{const row=job(id);state.player={title:row.project.title,lang:row.project.lang,...await api('/jobs/'+id+'/media')};paint();focus('.playback video');},
  share:async(id)=>{state.link=(await api('/jobs/'+id+'/share','POST',{})).url;await refreshJobs();paint();focus('#share-url');$('#share-url').select();},
  revoke:async(id)=>{await api('/jobs/'+id+'/share','DELETE');state.link=null;await refreshJobs();paint();},
  copy:async()=>{
    try{await navigator.clipboard.writeText(state.link);log('copied','success');}
    catch{focus('#share-url');$('#share-url').select();log('copyManually','info');}
  },
  cancel:async(id)=>{await api('/jobs/'+id+'/cancel','POST',{});await refreshJobs();},
  retry:async(id)=>{const row=job(id);row.retryRequest||=crypto.randomUUID();const queued=await api('/jobs/'+id+'/retry','POST',{request:row.retryRequest});await showQueued(queued);},
  openDraft:(id)=>{state.project=structuredClone(job(id).project);state.stage='storyboard';state.request=null;state.review=false;return go('create');},
  checkout:async(plan)=>{const u=new URL((await api('/checkout','POST',{plan})).url);if(u.protocol!=='https:'||u.hostname!=='checkout.stripe.com')throw Error('billingUnavailable');location.assign(u);},
  cancelPlan:async()=>{await api('/billing/cancel','POST',{});await go('billing');},
  signout:async()=>{await api('/logout','POST',{});cleared();},
};
function busy(button,active){
  button.toggleAttribute('data-busy',active);
}
app.addEventListener('click',async event=>{
  if(event.target.closest('.skip-link')){
    event.preventDefault();
    focus('#main-content');
    return;
  }
  const trigger=event.target.closest('button[data-action]');
  if(!trigger||state.actionPending||state.submitting)return;
  const {action,id}=trigger.dataset;
  state.actionPending=true;
  trigger.setAttribute('aria-disabled','true');
  busy(trigger,true);
  try{await actions[action](id);}
  catch(error){log(error.message);}
  finally{
    state.actionPending=false;
    trigger.removeAttribute('aria-disabled');
    busy(trigger,false);
  }
});
app.addEventListener('input',event=>{
  const node=event.target;
  if(node.name==='email'&&node.form?.id==='auth-form')state.authEmail=node.value;
  if(node.name==='ui-lang')return;
  if(node.closest('#editor')){
    if(state.stage==='lesson'){
      state.form[node.name]=node.value;
      if(node.name==='notes'){
        state.form.topic='';
        state.form.objectives='';
        const count=$('#note-length');
        if(count)count.textContent=fmt(node.value.length)+' / '+fmt(4800);
      }
      state.promptRequest=null;
      return;
    }
    if(node.name==='review'){state.review=node.checked;return;}
    if(node.name==='project-title')state.project.title=node.value;
    if(node.dataset.key){
      const scene=state.project.scenes[node.dataset.index];
      scene[node.dataset.key]=node.dataset.key==='items'?node.value.split(/\r?\n/).map(text=>text.trim()).filter(Boolean):node.value;
      const preview=$('#scene-preview-'+node.dataset.index);
      if(preview&&node.dataset.key==='template')preview.className='scene-art '+scene.template;
      if(preview&&['title','visual'].includes(node.dataset.key))preview.querySelector('strong').textContent=scene.visual||scene.title;
      if(node.dataset.key==='items'){
        const labels=$('#scene-labels-'+node.dataset.index);
        if(labels)labels.innerHTML=scene.items.map(item=>'<li>'+esc(item)+'</li>').join('');
      }
      if(node.dataset.key==='items'||node.dataset.key==='template'){
        const field=$('[data-key=items][data-index="'+node.dataset.index+'"]');
        const max=scene.template==='comparison'?2:4;
        const items=scene.items||[];
        field?.setCustomValidity(items.length>max||items.some(item=>item.length>34)?t('sceneItemsLimit'):'');
      }
    }
    state.request=null;
  }
});
app.addEventListener('change',event=>{
  if(event.target.name==='library-grouping'){
    state.libraryGrouping=event.target.value==='grade'?'grade':'none';
    $('#jobs').innerHTML=jobList();
    return;
  }
  if(event.target.name==='ui-lang'){
    if(state.submitting||state.actionPending){event.target.value=state.lang;return;}
    state.lang=event.target.value;
    try{localStorage.setItem('aim-lang',state.lang);}catch{}
    paint();
    focus('[name="ui-lang"]');
  }
});
app.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.target;
  if(state.submitting||state.actionPending)return;
  state.submitting=true;
  const submit=event.submitter;
  const values=Object.fromEntries(new FormData(form));
  const controls=[...form.elements].filter(control=>!control.disabled);
  for(const control of controls)control.disabled=true;
  form.setAttribute('aria-busy','true');
  if(submit)busy(submit,true);
  state.notice=null;updateNotice();
  try{
    if(form.id==='auth-form'){
      await api(state.showRegister?'/register':'/login','POST',values);
      state.user=await api('/me');
      state.guide=restoreGuide();
      return await go(state.page);
    }
    if(form.id==='delete-form'){
      if(values.confirm!=='DELETE')throw Error('invalid');
      await api('/account','DELETE',values);cleared();return;
    }
    if(form.id==='editor'&&state.stage==='lesson'){
      log('planning','info');
      if(submit?.dataset?.intent==='video'){
        state.promptRequest||=crypto.randomUUID();
        const {notes,lang,mode,grade}=state.form;
        const row=await api('/prompt-video','POST',{request:state.promptRequest,prompt:notes,lang,mode,grade});
        state.promptRequest=null;
        await showQueued(row);
        return;
      }
      state.project=await api('/draft','POST',state.form);
      state.stage='storyboard';state.review=false;state.request=null;state.notice=null;paint();$('.draft-head')?.classList.add('storyboard-arrived');focus('[name="project-title"]');return;
    }
    if(form.id==='editor'&&state.review){
      state.request||=crypto.randomUUID();
      const row=await api('/jobs','POST',{request:state.request,project:state.project});
      await showQueued(row);
    }
  }catch(error){log(error.message);}
  finally{
    state.submitting=false;
    form.removeAttribute('aria-busy');
    for(const control of controls)control.disabled=false;
    if(submit)busy(submit,false);
    if(form.isConnected&&submit)submit.focus();
  }
});
async function init(){
  document.documentElement.lang=state.lang;
  document.documentElement.dir=rtl(state.lang)?'rtl':'ltr';
  app.innerHTML='<main class="startup"><p role="status">'+t('loadingStudio')+'</p><div class="startup-lines" aria-hidden="true"><span></span><span></span></div></main>';
  try{
    if(student){
      const key=location.hash.slice(1);
      const player=api('/shared?key='+encodeURIComponent(key)).catch(error=>{state.notice={key:error.message,kind:'error'};return null;});
      [state.config,state.player]=await Promise.all([api('/config'),player]);
      if(!savedLang&&state.player)state.lang=state.player.lang;
      paint();
      return;
    }
    [state.config,state.user]=await Promise.all([api('/config'),api('/me')]);
    if(state.user?.email){state.guide=restoreGuide();await go(state.page,false);}else paint();
  }catch(error){
    app.innerHTML='<main class="startup"><p role="status">'+esc(t(error.message))+'</p><button type="button" class="button primary">'+t('retry')+'</button></main>';
    $('.startup button').addEventListener('click',init,{once:true});
  }
}
document.addEventListener('visibilitychange',()=>schedulePoll(0));
init();

