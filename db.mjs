// SPDX-License-Identifier: MIT
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {plans} from './catalog.mjs';
import {Problem} from './lessons.mjs';

export const now=()=>Math.floor(Date.now()/1000);
export const hash=value=>createHash('sha256').update(value).digest('hex');
export function openDb(path){
  if(path!==':memory:') mkdirSync(dirname(path),{recursive:true,mode:0o700});
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS teachers(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL, customer TEXT UNIQUE, deleted INTEGER);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS leases(owner TEXT PRIMARY KEY REFERENCES teachers(id) ON DELETE CASCADE,until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS subscriptions(owner TEXT PRIMARY KEY REFERENCES teachers(id) ON DELETE CASCADE,
      stripe_id TEXT UNIQUE,status TEXT NOT NULL, plan TEXT, starts INTEGER, ends INTEGER, cancel INTEGER DEFAULT 0, invoice TEXT);
    CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,stamp INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS invoices(id TEXT PRIMARY KEY,owner TEXT REFERENCES teachers(id) ON DELETE CASCADE,stamp INTEGER,cents INTEGER,status TEXT);
    CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      request TEXT NOT NULL, project TEXT NOT NULL, mode TEXT NOT NULL, starts INTEGER NOT NULL, ends INTEGER NOT NULL,
      status TEXT NOT NULL,created INTEGER NOT NULL, updated INTEGER NOT NULL, error TEXT,share TEXT,metrics TEXT,
      UNIQUE(owner,request));
    CREATE INDEX IF NOT EXISTS owner_jobs ON jobs(owner,created);
    CREATE INDEX IF NOT EXISTS worker_jobs ON jobs(status,updated);
    CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY,slot INTEGER,count INTEGER);`);
  return db;
}
export const one=(db,sql,...args)=>db.prepare(sql).get(...args);
export const all=(db,sql,...args)=>db.prepare(sql).all(...args);
export const run=(db,sql,...args)=>db.prepare(sql).run(...args);
export function tx(db,fn){
  db.exec('BEGIN IMMEDIATE');
  try{const result=fn();db.exec('COMMIT');return result;}
  catch(error){db.exec('ROLLBACK');throw error;}
}
export function limit(db,key,max,seconds){
  const slot=Math.floor(now()/seconds)*seconds/60;
  const row=one(db,`INSERT INTO limits VALUES(?,?,1) ON CONFLICT(key) DO UPDATE
    SET count=CASE WHEN slot=excluded.slot THEN count+1 ELSE 1 END,slot=excluded.slot RETURNING count`,hash(key),slot);
  if(row.count>max)throw new Problem(429,'rate');
}
export function paid(db,owner){
  const sub=one(db,'SELECT * FROM subscriptions WHERE owner=?',owner);
  const active=Boolean(sub&&['active','demo'].includes(sub.status)&&sub.starts<=now()&&sub.ends>now()&&plans[sub.plan]);
  const used={};
  if(active)for(const row of all(db,`SELECT mode,count(*) count FROM jobs WHERE owner=? AND starts=? AND ends=?
    AND status IN ('queued','narrating','rendering','ready') GROUP BY mode`,owner,sub.starts,sub.ends))used[row.mode]=row.count;
  return {sub,active,used};
}
export function reserve(db,owner,request,project){
  return tx(db,()=>{
    if(!one(db,'SELECT id FROM teachers WHERE id=? AND deleted IS NULL',owner))throw new Problem(401,'auth');
    const existing=one(db,'SELECT * FROM jobs WHERE owner=? AND request=?',owner,request);
    if(existing){
      if(existing.project!==JSON.stringify(project))throw new Problem(409,'conflict');
      return existing;
    }
    const {sub,active,used}=paid(db,owner);
    if(!active)throw new Problem(402,'subscribe');
    if((used[project.mode]||0)>=plans[sub.plan].quotas[project.mode])throw new Problem(409,'quota');
    if(one(db,`SELECT count(*) n FROM jobs WHERE owner=? AND status IN ('queued','narrating','rendering')`,owner).n>=3)throw new Problem(409,'busy');
    const id=randomUUID();
    run(db,`INSERT INTO jobs(id,owner,request,project,mode,starts,ends,status,created,updated) VALUES(?,?,?,?,?,?,?,'queued',?,?)`,
      id,owner,request,JSON.stringify(project),project.mode,sub.starts,sub.ends,now(),now());
    return one(db,'SELECT * FROM jobs WHERE id=?',id);
  });
}
export function changeJob(db,id,status,error=null,metrics=null){
  return run(db,`UPDATE jobs SET status=?,error=?,metrics=?,updated=? WHERE id=? AND status IN ('queued','narrating','rendering')`,status,error,metrics,now(),id).changes;
}
export function view(row){return {id:row.id,project:JSON.parse(row.project),status:row.status,created:row.created,error:row.error,shared:!!row.share,metrics:row.metrics&&JSON.parse(row.metrics)};}
