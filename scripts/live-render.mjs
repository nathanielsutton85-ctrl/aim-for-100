// SPDX-License-Identifier: MIT
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {modes} from '../catalog.mjs';
import {samples} from '../lessons.mjs';
const base=process.env.PUBLIC_ORIGIN||'http://127.0.0.1:3100';
const dest=process.argv[2]||'proof';
mkdirSync(dest,{recursive:true});
let cookie;
async function request(path,method='GET',data){
  const response=await fetch(base+path,{method,headers:{origin:base,...(cookie?{cookie}:{}),...(data?{'content-type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});
  assert.ok(response.ok,path+' HTTP '+response.status+' '+(response.ok?'':await response.text()));
  return response;
}
cookie=(await request('/api/demo','POST',{})).headers.get('set-cookie').split(';')[0];
const checks=[];
const locale=['en','he','fr','ar','en','en'];
const filler={
  en:['Percent means out of one hundred. Start by identifying the original amount and the rate. The rate tells you how many parts to use out of one hundred. Divide the rate by one hundred, then multiply by the original amount.','For example, twenty-five percent of eighty is twenty. Check that your result makes sense: a quarter of eighty is smaller than half of eighty. To find a discount, subtract the discount amount from the original price.','Try one yourself. A notebook costs forty dollars. The shop offers ten percent off. First calculate ten percent of forty. Then subtract four from forty. The new price is thirty-six dollars.'],
};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function finish(id){
  for(let i=0;i<900;i++){
    const list=await (await request('/api/jobs')).json();
    const job=list.find(j=>j.id===id);
    if(job&&['ready','failed','cancelled'].includes(job.status))return job;
    await wait(1000);
  }
  throw Error('Render timed out.');
}
for(let i=0;i<modes.length;i++){
  const mode=modes[i],lang=locale[i];
  if(process.env.PROOF_FILTER&&!process.env.PROOF_FILTER.split(',').includes(mode.id))continue;
  const p=await (await request('/api/draft','POST',{...samples[lang],lang,mode:mode.id,grade:'8'})).json();
  const templates=['diagram','worked','timeline','comparison'];
  p.scenes.forEach((scene,k)=>{scene.template=templates[k%templates.length];});
  if(i>=4&&process.env.PROOF_SHORT!=='1'){
    const extra=Math.min(i===4?6:8,12-p.scenes.length);
    for(let n=0;n<extra;n++)p.scenes.push({
      title:['How percentages work','Worked example','Try it yourself'][n%3],
      template:templates[n%4],narration:i===5?filler.en[n%3]+' '+filler.en[(n+1)%3]:filler.en[n%3],
    });
    // Samples exercise the full timeline pipeline. These templates still use real narration to determine duration.
  }
  const row=await (await request('/api/jobs','POST',{request:randomUUID(),project:p})).json();
  const done=await finish(row.id);
  if(done.status!=='ready'){
    checks.push({mode:mode.name,lang,status:done.status,error:done.error});
    console.log(JSON.stringify(checks.at(-1)));
    continue;
  }
  const links=await (await request('/api/jobs/'+row.id+'/media')).json();
  const basename=join(dest,mode.id+'-'+lang);
  const video=Buffer.from(await (await request(links.video)).arrayBuffer());
  const vtt=await (await request(links.captions)).text();
  writeFileSync(basename+'.mp4',video);
  writeFileSync(basename+'.vtt',vtt);
  const probe=JSON.parse(execFileSync(process.env.FFPROBE_BIN||'ffprobe',['-v','error','-show_format','-show_streams','-of','json',basename+'.mp4'],{encoding:'utf8'}));
  const duration=Number(probe.format.duration);
  assert.ok(duration>0&&duration<=mode.seconds,duration+' exceeds '+mode.seconds);
  assert.ok(probe.streams.some(s=>s.codec_name==='h264'));
  assert.ok(probe.streams.some(s=>s.codec_name==='aac'));
  assert.match(vtt,/^WEBVTT\n\n00:00:00\.000 -->/);
  assert.ok(vtt.includes(p.scenes[0].narration.split(/\s+/)[0]));
  checks.push({mode:mode.name,lang,status:'ready',...done.metrics,containerSeconds:duration,
    videoCodec:'h264',audioCodec:'aac',sha256:createHash('sha256').update(video).digest('hex')});
  console.log(JSON.stringify(checks.at(-1)));
}
writeFileSync(join(dest,'render-results.json'),JSON.stringify(checks,null,2)+'\n');
if(checks.some(check=>check.status!=='ready'))process.exitCode=1;
if(process.env.CHECK_DURATION==='1'){
  const narration=filler.en.join(' ').slice(0,545);
  for(const mode of modes){
    const project={title:'Duration guard',lang:'en',grade:'8',mode:mode.id,objectives:'',scenes:
      Array.from({length:12},()=>({title:'Percentages',narration,template:'diagram'}))};
    const before=await (await request('/api/billing')).json();
    const row=await (await request('/api/jobs','POST',{request:randomUUID(),project})).json();
    const result=await finish(row.id);
    assert.equal(result.status,'failed');
    assert.equal(result.error,'duration');
    const after=await (await request('/api/billing')).json();
    assert.deepEqual(after.used,before.used);
    console.log(JSON.stringify({mode:mode.name,durationLimit:true,creditReleased:true}));
  }
}
