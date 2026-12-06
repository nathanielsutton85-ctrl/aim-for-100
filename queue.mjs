// SPDX-License-Identifier: MIT
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync,unlinkSync,readdirSync,statSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {all,changeJob,now,run} from './db.mjs';
const idPattern=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
const remove=path=>{try{unlinkSync(path);}catch(error){if(error.code!=='ENOENT')throw error;}};
const publicErrors=new Set(['duration','voice','voiceHebrew','voiceArabic','renderer','caption','timeout','workerOffline']);
export function queue(db,root,media){
  const inbox=join(root,'inbox'),outbox=join(root,'outbox');
  for(const dir of [inbox,outbox,media])mkdirSync(dir,{recursive:true});
  const path=(id,ext)=>join(media,id+'.'+ext);
  function erase(id){
    stop(id);
    for(const ext of ['mp4','vtt'])remove(path(id,ext));
    remove(join(inbox,id+'.json'));
  }
  function stop(id){writeFileSync(join(inbox,id+'.stop'),'');}
  function tick(){
    const stamp=now();
    let online=false;
    try{online=stamp-Math.floor(statSync(join(outbox,'heartbeat')).mtimeMs/1000)<30;}catch(error){if(error.code!=='ENOENT')throw error;}
    for(const row of all(db,`SELECT id,status,project,created FROM jobs WHERE status IN ('queued','narrating','rendering') ORDER BY created LIMIT 60`)){
      const {id}=row;
      const result=join(outbox,id+'.result');
      const pending=join(inbox,id+'.json');
      if(existsSync(result)){
        const data=JSON.parse(readFileSync(result,'utf8'));
        if(data.status==='ready'){
          for(const ext of ['mp4','vtt']){
            const src=join(outbox,id+'.'+ext),dest=path(id,ext);
            if(existsSync(src)){
              copyFileSync(src,dest+'.partial');
              renameSync(dest+'.partial',dest);
              remove(src);
            }
            if(!existsSync(dest))throw Error('Incomplete render output');
          }
          changeJob(db,id,'ready',null,JSON.stringify(data.metrics));
        }else changeJob(db,id,'failed',publicErrors.has(data.error)?data.error:'renderer');
        remove(result);
        remove(join(outbox,id+'.phase'));
      }else if(stamp-row.created>2700||(!online&&stamp-row.created>90)){
        changeJob(db,id,'failed',online?'timeout':'workerOffline');
        erase(id);
      }else if(online){
        const phase=join(outbox,id+'.phase');
        if(existsSync(phase)){
          const next=readFileSync(phase,'utf8').trim();
          if(['narrating','rendering'].includes(next)&&next!==row.status)changeJob(db,id,next);
        }else if(!existsSync(pending)){
          writeFileSync(pending+'.tmp',row.project,{mode:0o640});
          renameSync(pending+'.tmp',pending);
        }
      }
    }
    // Remove outputs from cancelled/deleted jobs and expired stop markers.
    for(const file of readdirSync(outbox)){
      const [id,ext]=file.split('.');
      if(!idPattern.test(id)||!['mp4','vtt','phase','result'].includes(ext))continue;
      const status=db.prepare('SELECT status FROM jobs WHERE id=?').get(id)?.status;
      if(!status||['failed','cancelled','ready'].includes(status))remove(join(outbox,file));
    }
    for(const file of readdirSync(inbox)){
      if(!file.endsWith('.stop'))continue;
      const location=join(inbox,file);
      if(stamp-statSync(location).mtimeMs/1000>3000)remove(location);
    }
    run(db,'DELETE FROM sessions WHERE until<=?',stamp);
    if(stamp%300===0)run(db,'DELETE FROM limits WHERE slot<?',Math.floor((stamp-604800)/60));
  }
  return {tick,path,erase,stop};
}
