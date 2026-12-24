// Observe all server-tracked mobs. No chunk requests or movement.
function track(cl,s,now=Date.now){
 const entities=require('minecraft-data')('26.3').entities
 const active=new Map(), totals=new Map(), seconds=new Map(), recent=new Map()
 let start=null
 function reset(){
  start=null;active.clear();totals.clear();seconds.clear();recent.clear()
  delete s.mobs
 }
 cl.on('respawn',reset)
 cl.on('position',()=>{if(start===null)start=now()+10000})
 function row(map,name){
  if(!map.has(name))map.set(name,{seen:0,deaths:0,removed:0})
  return map.get(name)
 }
 function count(name,key){
  const t=now()
  if(start===null||t<start)return
  const sec=Math.floor(t/1000)
  if(!seconds.has(sec))seconds.set(sec,new Map())
  row(seconds.get(sec),name)[key]++
  row(totals,name)[key]++
 }
 cl.on('spawn_entity',p=>{
  const def=entities[p.type],id=p.objectUUID
  active.delete(p.entityId)
  if(!def||!def.metadataKeys?.includes('mob_flags'))return
  const e={name:def.name,health:def.metadataKeys.indexOf('health'),dead:false}
  active.set(p.entityId,e)
  row(totals,e.name)
  if(!recent.has(id))count(e.name,'seen')
  recent.delete(id);recent.set(id,now())
  if(recent.size>8192)recent.delete(recent.keys().next().value)
 })
 function death(e){
  if(!e||e.dead)return
  e.dead=true
  count(e.name,'deaths')
 }
 cl.on('entity_status',p=>{if(p.entityStatus===3)death(active.get(p.entityId))})
 cl.on('entity_metadata',p=>{
  const e=active.get(p.entityId)
  if(e&&!e.dead&&p.metadata.some(m=>m.key===e.health&&typeof m.value==='number'&&m.value<=0))death(e)
 })
 cl.on('entity_destroy',p=>{
  for(const id of p.entityIds){
   const e=active.get(id)
   if(e&&!e.dead)count(e.name,'removed')
   active.delete(id)
  }
 })
 return ()=>{
  if(start===null||s.status!=='Connected'){delete s.mobs;return}
  const t=now(),elapsed=Math.max(0,(t-start)/1000)
  for(const [id,time] of recent){if(time>t-300000)break;recent.delete(id)}
  const rows=new Map()
  for(const [name,total] of totals)rows.set(name,{name,alive:0,seen:0,deaths:0,removed:0,total})
  for(const e of active.values())if(!e.dead)rows.get(e.name).alive++
  for(const [sec,bucket] of seconds){
   if(sec<=Math.floor(t/1000)-300){seconds.delete(sec);continue}
   for(const [name,values] of bucket)for(const k of Object.keys(values))rows.get(name)[k]+=values[k]
  }
  s.mobs={elapsed,rows:[...rows.values()].sort((a,b)=>b.deaths-a.deaths||b.seen-a.seen||b.alive-a.alive)}
 }
}
function report(s,brief=false){
 if(!s.mobs||s.status!=='Connected')return brief?null:'Waiting for a live position.'
 const {elapsed,rows}=s.mobs,window=Math.min(300,elapsed)
 const rate=v=>window>=10?(v*60/window).toFixed(1):'—'
 const total={name:'All mobs',alive:0,seen:0,deaths:0,removed:0,total:{deaths:0,seen:0}}
 for(const r of rows){
  for(const k of ['alive','seen','deaths','removed'])total[k]+=r[k]
  total.total.deaths+=r.total.deaths;total.total.seen+=r.total.seen
 }
 if(brief)return 'Mobs       '+total.alive+' visible • '+rate(total.deaths)+' deaths/min • mcafk mobs'
 const line=r=>r.name.padEnd(23)+[r.alive,r.seen,r.deaths,r.removed,rate(r.seen),rate(r.deaths)].map(n=>String(n).padStart(8)).join('')
 return ['Server-visible mobs • '+(elapsed?'last '+Math.floor(window)+'s':'initial loading'),
 'Mob'.padEnd(23)+['Alive','Seen','Dead','Gone','Seen/m','Dead/m'].map(k=>k.padStart(8)).join(''),
 ...rows.map(line),line(total),
 'Session after warm-up ('+Math.floor(elapsed)+'s): '+total.total.seen+' sightings, '+total.total.deaths+' deaths.',
 'Seen includes arrivals. Gone means removed without confirmed death.',
 'Rates use up to 5 minutes. First 10 seconds excluded after joining.'].join('\n')
}
module.exports={track,report}
