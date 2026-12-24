'use strict'
const data=require('minecraft-data')('26.3')
const foods=new Set(['golden_carrot','bread','cooked_beef','cooked_porkchop','cooked_chicken','cooked_mutton','cooked_rabbit','cooked_cod','cooked_salmon','baked_potato','apple','carrot','pumpkin_pie'])
const plain=i=>i?.itemCount>0&&!i.addedComponentCount&&!i.removedComponentCount&&!i.components?.length&&!i.removeComponents?.length
const name=i=>data.items[i?.itemId]?.name
const hostile=d=>d?.type==='hostile'||['slime','magma_cube','phantom','ghast'].includes(d?.name)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
function create(cl,s,map,player,log,emergency,now=Date.now){
 const entities=new Map()
 const pos=player.pos
 let self,source,previous,incident,chosen,slots=[],open=false,seq=0,closed=false
 let lastMotion=-Infinity,lastScan=-Infinity,lastHit=-Infinity,anchor
 const status=s.guard={state:'Watching',motion:'No movement yet'}
 function note(t){status.state=t;log('Guard • '+t)}
 function trip(reason){
  if(closed)return
  closed=true
  status.state=reason
  emergency('Guard: '+reason)
 }
 function live(){return !closed&&!cl.ended&&cl.state==='play'&&!cl.socket?.destroyed}
 cl.on('login',p=>{self=p.entityId})
 cl.on('respawn',()=>{entities.clear();source=null;anchor=null;if(incident)trip('Respawn during recovery')})
 cl.on('position',()=>{
  if(anchor&&distance(pos,anchor)>.75){
   status.motion='Your position changed by '+distance(pos,anchor).toFixed(1)+' blocks'
   log('Guard • '+status.motion)
   if(incident)trip('Displaced while hurt')
  }
  anchor={...pos}
 })
 cl.on('held_item_slot',p=>{chosen=p.slot})
 cl.on('window_items',p=>{if(p.windowId===0)slots=p.items.slice()})
 cl.on('set_slot',p=>{if(p.windowId===0)slots[p.slot]=p.item})
 cl.on('set_player_inventory',p=>{if(p.slotId>=0&&p.slotId<9)slots[p.slotId+36]=p.contents})
 cl.on('open_window',()=>{open=true})
 cl.on('close_window',()=>{open=false})
 cl.on('spawn_entity',p=>{
  entities.delete(p.entityId)
  const d=data.entities[p.type]
  if(hostile(d)||d?.name==='player')entities.set(p.entityId,{id:p.entityId,d,x:p.x,y:p.y,z:p.z})
 })
 cl.on('entity_destroy',p=>{for(const id of p.entityIds)entities.delete(id)})
 cl.on('entity_status',p=>{if(p.entityStatus===3)entities.delete(p.entityId)})
 for(const ev of ['rel_entity_move','entity_move_look'])cl.on(ev,p=>{
  const e=entities.get(p.entityId)
  if(e)for(const m of p.move.steps){e.x+=m.dX/4096;e.y+=m.dY/4096;e.z+=m.dZ/4096}
 })
 for(const ev of ['entity_teleport','sync_entity_position'])cl.on(ev,p=>{
  const e=entities.get(p.entityId),v=p.steps?.at(-1)||p
  if(e&&Number.isFinite(v.x))for(const k of ['x','y','z'])e[k]=v[k]+(p.flags?.[k]?e[k]:0)
 })
 // The protocol encodes damage source IDs as entity ID plus one, or zero.
 cl.on('damage_event',p=>{
  if(p.entityId!==self)return
  const id=p.sourceCauseId-1
  source={at:now(),entity:p.sourceCauseId>0?entities.get(id):null,direct:p.sourceCauseId===p.sourceDirectId}
 })
 function motion(){
  let near=null
  for(const e of entities.values()){
   const d=distance(e,pos)
   const moved=!e.last||distance(e,e.last)>.35
   if(moved)e.last={x:e.x,y:e.y,z:e.z}
   if(moved&&d<=12&&(!near||d<near.dist))near={dist:d,label:e.d.displayName}
  }
  if(near&&now()-lastMotion>=5000){
   lastMotion=now()
   status.motion=near.label+' at '+near.dist.toFixed(1)+' blocks • '+new Date(now()).toLocaleTimeString()
   log('Motion • '+status.motion)
  }
 }
 function hotbar(fn){
  if(open||!Number.isInteger(chosen)||chosen<0||chosen>8)return -1
  for(const n of [chosen,0,1,2,3,4,5,6,7,8])if(fn(slots[n+36]))return n
  return -1
 }
 function select(slot){cl.write('held_item_slot',{slotId:slot})}
 function counter(e){
  if(!live()||!hostile(e.d)||entities.get(e.id)!==e||distance(pos,e)>2.8)return false
  // Avoid sweep attacks and skip melee whenever another player is close.
  for(const other of entities.values())if(other.d.name==='player'&&distance(pos,other)<6)return false
  const hand=hotbar(i=>i?.itemCount===0||(plain(i)&&/^[a-z]+_axe$/.test(name(i))))
  if(hand<0)return false
  const dx=e.x-pos.x,dz=e.z-pos.z,dy=e.y+e.d.height*.6-pos.y-1.62
  for(let k=0;k<=16;k++){
   const id=map.block(Math.floor(pos.x+dx*k/16),Math.floor(pos.y+1.62+dy*k/16),Math.floor(pos.z+dz*k/16))
   if(!['air','cave_air','void_air'].includes(data.blocksByStateId[id]?.name))return false
  }
  if(hand!==chosen)select(hand)
  cl.write('look',{yaw:Math.atan2(-dx,dz)*180/Math.PI,pitch:-Math.atan2(dy,Math.hypot(dx,dz))*180/Math.PI,flags:{onGround:true,hasHorizontalCollision:false}})
  cl.write('attack',{entityId:e.id})
  cl.write('punch',{})
  if(hand!==chosen)select(chosen)
  log('Guard • one counterattack sent to '+e.d.name)
  return true
 }
 function release(){
  if(!incident?.eating||!live())return
  incident.eating=false
  cl.write('block_dig',{status:5,location:{x:0,y:0,z:0},face:0,sequence:++seq})
  select(incident.restore)
 }
 function heal(){
  if(s.hunger>=18){note('Waiting for natural regeneration');return}
  const slot=hotbar(i=>plain(i)&&foods.has(name(i))&&s.hunger+data.foodsByName[name(i)].foodPoints>=18)
  if(slot<0)return trip('No suitable hotbar food to reach 18 hunger')
  incident.restore=chosen
  incident.eating=true
  incident.food=s.hunger
  select(slot)
  cl.write('use_item',{hand:'main_hand',sequence:++seq,rotation:{x:pos.yaw,y:pos.pitch}})
  note('Eating one '+name(slots[slot+36]))
 }
 function health(h){
  if(!live()||!Number.isFinite(h))return
  const before=previous
  previous=h
  if(before===undefined)return
  if(h<before){
   const hit=source
   source=null
   if(h<=12||before-h>=6)return trip('Heavy damage or six hearts remaining')
   if(incident||now()-lastHit<10000)return trip('Repeated damage')
   if(!hit||now()-hit.at>1000||!hostile(hit.entity?.d)||entities.get(hit.entity.id)!==hit.entity)return trip('Player or unconfirmed damage source')
   if(!Number.isFinite(pos.x)||s.ping>1000)return trip('Cannot safely respond')
   incident={at:now(),start:h}
   lastHit=now()
   log('Guard • '+hit.entity.d.name+' hit you • '+before+' to '+h+' HP')
   if(hit.direct)counter(hit.entity)
   heal()
  }else if(incident){
   if(incident.eating&&s.hunger>incident.food){
    release()
    if(s.hunger<18)return trip('Food did not restore enough hunger')
    note('Waiting for natural regeneration')
   }
   if(h>incident.start){
    release();incident=null;note('Healing confirmed • watching')
   }
  }
 }
 function tick(){
  if(!live())return
  if(incident){
   const age=now()-incident.at
   if(incident.eating&&age>=2500){release();return trip('Eating was not confirmed')}
   if(age>=8000)return trip('No health recovery within eight seconds')
  }
  if(now()-lastScan>=500&&Number.isFinite(pos.x)){lastScan=now();motion()}
 }
 return {tick,health,active:()=>!!incident,close(){closed=true}}
}
module.exports={create}
