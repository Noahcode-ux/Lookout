const {display}=require('./names')
function track(cl,s,radius,log,monitor){
 const gone=new Set()
 function loss(e,why,p){if(e&&monitor)monitor.closeVisit(e.id,why,p)}
 function detect(e){
  const name=display(e?.name)
  if(!name||gone.has(e.id)||!s.xyz||s.status!=='Connected')return
  const [x,y,z]=s.xyz.split(' ').map(Number)
  const distance=Math.hypot(e.x-x,e.y-y,e.z-z)
  const p={uuid:e.id,raw:e.name,name,x:e.x,y:e.y,z:e.z,distance:+distance.toFixed(1)}
  if(distance>radius){loss(e,'range_exit',p);return}
  return p
 }
 function changed(e){
  if(!monitor)return
  const p=detect(e)
  if(p)monitor.observe([p],s.dimension,true)
 }
 cl.on('systemChat',p=>{
  if(!monitor)return
  let v=p.formattedMessage
  if(typeof v==='string'){try{v=JSON.parse(v)}catch{return}}
  if(v?.translate!=='multiplayer.player.left'||!Array.isArray(v.with))return
  const arg=v.with[0],name=typeof arg==='string'?arg:arg?.text
  if(!display(name))return
  for(const e of players.values())if(e.name===name)gone.add(e.id)
  monitor.announced(name)
 })
 const players=new Map(),names=new Map()
 const playerType=require('minecraft-data')('26.3').entitiesByName.player.id
 let previous=new Set()
 cl.on('player_info',p=>{
  for(const e of p.data)if(e.player){
   names.set(e.uuid,e.player.name)
   for(const entity of players.values())if(entity.id===e.uuid){entity.name=e.player.name;changed(entity)}
  }
 })
 cl.on('player_remove',p=>{for(const id of p.players)names.delete(id)})
 cl.on('respawn',()=>{players.clear();gone.clear();previous.clear();delete s.xyz})
 cl.on('spawn_entity',p=>{
  const prior=players.get(p.entityId)
  if(prior&&prior.id!==p.objectUUID)loss(prior,'visibility_lost')
  players.delete(p.entityId);gone.delete(p.objectUUID)
  if(p.type===playerType&&p.objectUUID!==cl.uuid)
   players.set(p.entityId,{id:p.objectUUID,name:names.get(p.objectUUID),x:p.x,y:p.y,z:p.z})
  changed(players.get(p.entityId))
 })
 cl.on('entity_destroy',p=>{for(const id of p.entityIds){const e=players.get(id);loss(e,'visibility_lost');gone.delete(e?.id);players.delete(id)}})
 for(const ev of ['rel_entity_move','entity_move_look'])cl.on(ev,p=>{
  const e=players.get(p.entityId)
  if(!e)return
  for(const d of p.move.steps){
   e.x+=d.dX/4096;e.y+=d.dY/4096;e.z+=d.dZ/4096;changed(e)
  }
 })
 for(const ev of ['entity_teleport','sync_entity_position'])cl.on(ev,p=>{
  const e=players.get(p.entityId),v=p.steps?.at(-1)||p
  if(e)for(const point of p.steps||[v]){
   if(!Number.isFinite(point.x))continue
   for(const k of ['x','y','z'])e[k]=point[k]+(p.flags?.[k]?e[k]:0)
   changed(e)
  }
 })
 return ()=>{
  s.nearby=[]
  if(!s.xyz||s.status!=='Connected')return
  const current=new Set(),ids=new Set()
  const java=new Set()
  for(const e of players.values())if(display(e.name)&&!e.name.startsWith('.'))java.add(e.name.toLowerCase())
  for(const e of players.values()){
   const p=detect(e)
   if(!p||ids.has(p.uuid))continue
   ids.add(p.uuid)
   const name=e.name.startsWith('.')&&java.has(p.name.toLowerCase())?p.name+' [BE]':p.name
   const d=p.distance
   current.add(name)
   if(!previous.has(name))log('Nearby player '+name+' at '+d.toFixed(1)+' blocks')
   s.nearby.push({...p,name})
  }
  for(const n of previous)if(!current.has(n))log('No longer visible nearby: '+n)
  previous=current
  s.nearby.sort((a,b)=>a.distance-b.distance)
 }
}
module.exports=track
