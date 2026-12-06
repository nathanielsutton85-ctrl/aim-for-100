// SPDX-License-Identifier: MIT
import {backup,DatabaseSync} from 'node:sqlite';
import {mkdirSync,existsSync,copyFileSync,writeFileSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
const [operation,first,second]=process.argv.slice(2);
if(!['create','restore'].includes(operation)||!first||!second)throw Error('Usage: node backup.mjs create DATA NEW_BACKUP | restore BACKUP NEW_DATA');
const [source,dest]=[resolve(first),resolve(second)];
if(existsSync(dest))throw Error('Destination must be a new directory.');
const stage=dest+'.stage-'+randomUUID();
const sha=async file=>{
  const h=createHash('sha256');
  for await(const chunk of createReadStream(file))h.update(chunk);
  return h.digest('hex');
};
mkdirSync(join(stage,'media'),{recursive:true,mode:0o700});
const from=join(source,'aim100.sqlite'),to=join(stage,'aim100.sqlite');
if(!existsSync(from))throw Error('Database missing.');
const db=new DatabaseSync(from,{readOnly:true});
try{await backup(db,to);}finally{db.close();}
const target=new DatabaseSync(to);
const checked=target.prepare('PRAGMA integrity_check').get();
if(checked.integrity_check!=='ok')throw Error('Backup integrity check failed.');
const jobs=target.prepare("SELECT id FROM jobs WHERE status='ready'").all();
const files={};
for(const {id} of jobs){
  if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid job id in backup.');
  for(const ext of ['mp4','vtt']){
    const key='media/'+id+'.'+ext;
    copyFileSync(join(source,key),join(stage,key));
    files[key]=await sha(join(stage,key));
  }
}
if(operation==='restore'){
  const manifest=JSON.parse((await import('node:fs')).readFileSync(join(source,'manifest.json'),'utf8'));
  if(await sha(from)!==manifest.db||JSON.stringify(files)!==JSON.stringify(manifest.files))throw Error('Backup checksums do not match.');
  target.exec("DELETE FROM sessions; UPDATE jobs SET share=NULL; UPDATE jobs SET status='failed',error='workerOffline' WHERE status IN ('queued','narrating','rendering');");
}
target.close();
if(operation==='create')writeFileSync(join(stage,'manifest.json'),JSON.stringify({db:await sha(to),files},null,2),{mode:0o600});
renameSync(stage,dest);
console.log(operation+' complete · '+jobs.length+' video(s)');
