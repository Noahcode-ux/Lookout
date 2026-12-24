'use strict'
const {DatabaseSync}=require('node:sqlite')
const fs=require('fs'),crypto=require('crypto')
const {check,zone,inside,authorization}=require('./zones')
const discord=require('./discord')
const DAY=86400000
const defaults={interval:5,days:7,cooldown:60,enabled:false,enter:true,zone_enter:true,zone_exit:true,bot_disconnect:true,bot_reconnect:true}
function settings(v){
 const c={}
 for(const [k,val] of Object.entries(defaults)){
  c[k]=v[k]
  if(typeof val==='boolean')check(typeof c[k]==='boolean')
  else check(Number.isInteger(c[k])&&c[k]>=(k==='cooldown'?0:1)&&c[k]<=({interval:300,days:365,cooldown:86400})[k])
 }
 return c
}
function open({file='private/lookout.sqlite',now=Date.now,secret=discord.secret,request,clearLegacy=()=>{}}={}){
 const db=new DatabaseSync(file)
 if(file!==':memory:')fs.chmodSync(file,0o600)
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000')
 if(db.prepare('PRAGMA user_version').get().user_version===0)db.exec(`
 BEGIN;
 CREATE TABLE kv(k TEXT PRIMARY KEY,v TEXT);
 CREATE TABLE zones(id INTEGER PRIMARY KEY AUTOINCREMENT,body TEXT NOT NULL);
 CREATE TABLE events(id INTEGER PRIMARY KEY AUTOINCREMENT,at INTEGER,type TEXT,name TEXT,uuid TEXT,x REAL,y REAL,z REAL,dimension TEXT,zone TEXT,zid INTEGER,auth TEXT,duration INTEGER,visit TEXT);
 CREATE INDEX ev_time ON events(at);
 CREATE INDEX ev_type ON events(type,at);
 CREATE INDEX ev_player ON events(uuid,at);
 CREATE INDEX ev_visit ON events(visit,type);
 CREATE INDEX ev_zone ON events(zid,at);
 CREATE TABLE movement(id INTEGER PRIMARY KEY,at INTEGER,uuid TEXT,name TEXT,dimension TEXT,x REAL,y REAL,z REAL,visit TEXT,gap INTEGER);
 CREATE INDEX mv_time ON movement(at);
 CREATE INDEX mv_dim ON movement(dimension,at,id);
 CREATE INDEX mv_player ON movement(uuid,at);
 CREATE TABLE delivery(id INTEGER PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,key TEXT,state TEXT,attempts INTEGER,due INTEGER,created INTEGER);
 CREATE INDEX dl_due ON delivery(state,due);
 CREATE INDEX dl_key ON delivery(key,created);
 PRAGMA user_version=1; COMMIT;`)
 check(db.prepare('PRAGMA user_version').get().user_version===1)
 const stmts=new Map()
 function sql(q){if(!stmts.has(q))stmts.set(q,db.prepare(q));return stmts.get(q)}
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}}
 const get=k=>sql('SELECT v FROM kv WHERE k=?').get(k)?.v
 const set=(k,v)=>sql('INSERT OR REPLACE INTO kv VALUES (?,?)').run(k,v)
 let counters,dayStart
 let cfg=settings({...defaults,...JSON.parse(get('settings')||'{}')})
 const zones=new Map(db.prepare('SELECT * FROM zones').all().map(r=>[r.id,{...JSON.parse(r.body),id:r.id}]))
 const active=new Map(),recent=new Map(),batch=[],points=[]
 let lastPrune=-Infinity,started=0,lastSelf={},busy=false,paused=0,closed=false,lastStatus='Idle'
 let connected=false,wasLost=get('lost')==='1'
 // A replacement webhook must be explicitly enabled before receiving new events.
 const fingerprint=url=>crypto.createHash('sha256').update(url).digest('hex')
 let target=get('destination')
 function destination(){
  const url=secret()
  if(cfg.enabled&&(!url||fingerprint(url)!==target)){
   cfg={...cfg,enabled:false}
   set('settings',JSON.stringify(cfg))
   sql("UPDATE delivery SET state='cancelled' WHERE state IN ('retry','queued')").run()
  }
  return url
 }
 destination()
 const eligible=(type,v,auth)=>type==='zone_enter'?v.restricted&&auth==='Unauthorized'&&v.notifyIn:
  type==='zone_exit'?v.restricted&&v.notifyOut:['enter','bot_disconnect','bot_reconnect'].includes(type)
 function event(type,p={},v=null,duration=null){
  const auth=v?authorization(v,p):null
  const e={at:now(),type,name:p.name||null,uuid:p.uuid||null,x:p.x??null,y:p.y??null,z:p.z??null,dimension:p.dimension||null,
   zone:v?.name??null,zid:v?.id??null,auth,duration,visit:p.visit||null}
  batch.push({e,alert:cfg.enabled&&cfg[type]&&eligible(type,v,auth)})
  return e
 }
 function queue(e){
  const key=[e.type,e.uuid,e.zid].join('/')
  const prior=sql("SELECT created FROM delivery WHERE key=? AND state!='cooldown' ORDER BY created DESC LIMIT 1").get(key)
  const state=prior&&e.at-prior.created<cfg.cooldown*1000?'cooldown':'queued'
  sql('INSERT OR IGNORE INTO delivery VALUES(?,?,?,0,?,?)').run(e.id,key,state,e.at,e.at)
 }
 function flush(){
  if(closed)return
  const prune=now()-lastPrune>=3600000
  if(!prune&&!batch.length&&!points.length)return
  tx(()=>{
   if(cfg.enabled)destination()
   const configured=cfg.enabled
   for(const {e,alert} of batch){
    const r=sql('INSERT INTO events(at,type,name,uuid,x,y,z,dimension,zone,zid,auth,duration,visit) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
     .run(e.at,e.type,e.name,e.uuid,e.x,e.y,e.z,e.dimension,e.zone,e.zid,e.auth,e.duration,e.visit)
    e.id=r.lastInsertRowid
    if(alert&&configured)queue(e)
   }
   for(const p of points)sql('INSERT INTO movement(at,uuid,name,dimension,x,y,z,visit,gap) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(p.at,p.uuid,p.name,p.dimension,p.x,p.y,p.z,p.visit,p.gap)
   if(prune){
    const cutoff=now()-cfg.days*DAY
    for(const table of ['events','movement'])sql('DELETE FROM '+table+' WHERE at<?').run(cutoff)
   }
  })
  if(prune||batch.length)counters=null
  if(prune)lastPrune=now()
  batch.length=0;points.length=0
 }
 function sample(p){
  points.push({at:now(),uuid:p.uuid,name:p.name,x:p.x,y:p.y,z:p.z,dimension:p.dimension,visit:p.visit,gap:cfg.interval})
  p.last=now()
 }
 function closeVisit(id,why,position){
  const p=active.get(id)
  if(!p)return
  if(position)Object.assign(p,position)
  if(why==='range_exit'){
   for(const zid of p.inZones){
    const v=zones.get(zid)
    if(v&&!inside(v,p))event('zone_exit',p,v,now()-p.inZones.get(zid))
   }
  }
  const e=event(why,p,null,now()-p.since)
  if(why==='visibility_lost')recent.set(id,{p,e})
  active.delete(id)
 }
 function announced(name){
  const visible=[...active.values()].filter(p=>p.raw===name)
  if(visible.length===1){closeVisit(visible[0].uuid,'disconnect');return}
  for(const [id,{p,e}] of recent)if(p.raw===name&&now()-e.at<=3000){
   if(e.id)sql("UPDATE events SET type='disconnect' WHERE id=? AND type='visibility_lost'").run(e.id)
   else e.type='disconnect'
   recent.delete(id)
  }
 }
 function observe(players,dimension,partial=false){
  const ids=new Set()
  for(const q of players){
   if(!q.uuid||ids.has(q.uuid)||![q.x,q.y,q.z].every(Number.isFinite))continue
   ids.add(q.uuid)
   let p=active.get(q.uuid)
   if(p&&p.dimension!==dimension){closeVisit(q.uuid,'observation_end');p=null}
   if(!p){
    recent.delete(q.uuid)
    p={...q,dimension,since:now(),last:-Infinity,visit:crypto.randomUUID(),inZones:new Map()}
    active.set(q.uuid,p);event('enter',p)
   }else Object.assign(p,q)
   if(now()-p.last>=cfg.interval*1000)sample(p)
   for(const [id,v] of zones){
    const present=inside(v,p)
    if(present&&!p.inZones.has(id)){p.inZones.set(id,now());event('zone_enter',p,v)}
    if(!present&&p.inZones.has(id)){event('zone_exit',p,v,now()-p.inZones.get(id));p.inZones.delete(id)}
   }
  }
  if(!partial)for(const id of active.keys())if(!ids.has(id))closeVisit(id,'visibility_lost')
  for(const [id,r] of recent)if(now()-r.e.at>3000)recent.delete(id)
 }
 function reset(){
  for(const id of active.keys())closeVisit(id,'observation_end')
  recent.clear();flush()
 }
 function online(s){
  if(!s.xyz||s.status!=='Connected')return
  const [x,y,z]=s.xyz.split(' ').map(Number)
  lastSelf={name:s.username,dimension:s.dimension,x,y,z}
  if(connected)return
  started=now();connected=true
  if(wasLost)event('bot_reconnect',lastSelf)
  wasLost=false;set('lost','0')
 }
 function offline(intentional=false){
  if(connected&&!intentional){event('bot_disconnect',lastSelf);wasLost=true;set('lost','1')}
  connected=false;started=0;reset()
 }
 async function pump(){
  if(busy||closed||!cfg.enabled||now()<paused)return
  flush()
  const r=sql("SELECT * FROM delivery WHERE state IN ('queued','retry') AND due<=? ORDER BY due,id LIMIT 1").get(now())
  if(!r)return
  const url=destination()
  if(!url||!cfg.enabled)return
  busy=true
  try{
   const e=sql('SELECT * FROM events WHERE id=?').get(r.id)
   const v=zones.get(e.zid)
   if(!cfg[e.type]||(e.zid&&(!v?.enabled||!eligible(e.type,v,e.auth)))){
    sql("UPDATE delivery SET state='cancelled' WHERE id=?").run(r.id);return
   }
   const result=await discord.send(url,e,request)
   if(closed)return
   const attempts=r.attempts+1
   const state=result.state==='retry'&&attempts>=5?'failed':result.state
   const wait=result.delay||Math.min(300000,1000*2**attempts)
   if(result.delay)paused=now()+wait
   sql('UPDATE delivery SET attempts=?,state=?,due=? WHERE id=?').run(attempts,state,now()+wait,r.id)
   lastStatus=state
  }finally{busy=false}
 }
 function saveZone(input){
  const v=zone(input),id=input.id
  check(id?zones.has(id):zones.size<100)
  flush()
  if(id)sql('UPDATE zones SET body=? WHERE id=?').run(JSON.stringify(v),id)
  v.id=id||sql('INSERT INTO zones(body) VALUES (?)').run(JSON.stringify(v)).lastInsertRowid
  zones.set(v.id,v)
  for(const p of active.values()){
   if(!inside(v,p))p.inZones.delete(v.id)
   else if(!p.inZones.has(v.id))p.inZones.set(v.id,now())
  }
  return v
 }
 function removeZone(id){
  check(zones.has(id))
  flush()
  sql('DELETE FROM zones WHERE id=?').run(id)
  zones.delete(id);for(const p of active.values())p.inZones.delete(id)
 }
 function stats(){
  const day=new Date(now());day.setHours(0,0,0,0)
  if(!counters||dayStart!==day.getTime())counters=sql("SELECT count(*) FILTER(WHERE type='enter') entries,count(*) FILTER(WHERE type='zone_enter' AND auth='Unauthorized') unauthorized FROM events WHERE at>=?").get(day.getTime())
  dayStart=day.getTime()
  return {...counters,detected:active.size,enabledZones:[...zones.values()].filter(z=>z.enabled).length,
   uptime:started?Math.floor((now()-started)/1000):0,discord:!destination()?'Not configured':cfg.enabled?lastStatus:'Disabled'}
 }
 function dashboard(){
  flush()
  return {stats:stats(),since:Object.fromEntries([...active].map(([id,p])=>[id,p.since])),
   zones:[...zones.values()].map(v=>({...v,occupants:[...active.values()].filter(p=>p.inZones.has(v.id)).map(p=>({name:p.name,auth:authorization(v,p)}))})),
   recent:sql("SELECT * FROM events WHERE type IN ('zone_enter','zone_exit') ORDER BY at DESC,id DESC LIMIT 12").all()}
 }
 function query(op,v={}){
  flush()
  if(op==='settings'||op==='alerts')destination()
  if(op==='settings')return {cfg,stats:stats()}
  if(op==='configure'){
   const next=settings(v)
   if(next.enabled){
    const url=destination();check(url)
    target=fingerprint(url);set('destination',target)
   }
   cfg=next;set('settings',JSON.stringify(cfg))
   if(!cfg.enabled)sql("UPDATE delivery SET state='cancelled' WHERE state IN ('retry','queued')").run()
   lastPrune=-Infinity;flush();return {cfg}
  }
  if(op==='clear'){
   check(v.confirm==='DELETE'&&['movement','events','all'].includes(v.target))
   if(v.target!=='events'){db.exec('DELETE FROM movement');points.length=0}
   if(v.target!=='movement'){db.exec('DELETE FROM events');counters=null;recent.clear();clearLegacy()}
   return {ok:true}
  }
  if(op==='save'){saveZone(v);return dashboard()}
  if(op==='delete'){removeZone(v.id);return dashboard()}
  if(op==='summary')return dashboard()
  if(op==='alerts')return {cfg,stats:stats(),rows:sql('SELECT e.*,d.state,d.attempts FROM delivery d JOIN events e ON e.id=d.id ORDER BY d.id DESC LIMIT 60').all()}
  if(op==='events'){
   const conditions=[],args=[]
   if(v.player){conditions.push('(instr(lower(name),lower(?)) OR uuid=?)');args.push(v.player,v.player)}
   if(v.type){conditions.push('type=?');args.push(v.type)}
   if(v.date){
    check(/^\d{4}-\d{2}-\d{2}$/.test(v.date))
    const d=new Date(v.date+'T00:00:00');check(Number.isFinite(+d))
    conditions.push('at>=? AND at<?');args.push(+d,d.setDate(d.getDate()+1))
   }
   if(v.before){conditions.push('id<?');args.push(v.before)}
   const rows=sql('SELECT * FROM events'+(conditions.length?' WHERE '+conditions.join(' AND '):'')+' ORDER BY id DESC LIMIT ?').all(...args,v.export?1000:100)
   for(const row of rows)if(row.type==='enter'){
    const end=sql("SELECT duration FROM events WHERE visit=? AND type IN ('disconnect','range_exit','visibility_lost','observation_end') ORDER BY at DESC LIMIT 1").get(row.visit)
    const p=active.get(row.uuid)
    row.duration=end?.duration??(p?.visit===row.visit?now()-p.since:null)
    row.live=p?.visit===row.visit
   }
   return {rows}
  }
  if(op==='movement'){
   check([300,900,3600,86400].includes(v.seconds)&&typeof v.dimension==='string')
   const end=Math.min(now(),v.end??now()),begin=end-v.seconds*1000
   check(Number.isFinite(end)&&end>=now()-DAY*cfg.days)
   const rows=sql('SELECT * FROM movement WHERE dimension=? AND at BETWEEN ? AND ? AND (at,id)>(?,?) ORDER BY at,id LIMIT 4001')
    .all(v.dimension,begin,end,v.at??begin,v.id??0)
   const more=rows.length>4000
   if(more)rows.pop()
   return {begin,end,rows,more}
  }
  throw Error('unknown operation')
 }
 flush()
 return {observe,closeVisit,announced,flush,reset,online,offline,pump,query,dashboard,
  close(){if(!closed){reset();closed=true;db.close()}}}
}
module.exports={open,settings}
