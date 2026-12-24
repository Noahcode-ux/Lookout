'use strict'
const crypto=require('crypto')
const F=Math.floor
const safeAir=/^(air|cave_air|void_air|short_grass|tall_grass|fern|large_fern|dandelion|poppy|torch|wall_torch|light)$/
const danger=/lava|fire$|magma_block|cactus|berry_bush|wither_rose|powder_snow|portal|campfire|pointed_dripstone/
const reject=/ice$|slime_block|honey_block|soul_sand|gravel|sand$|concrete_powder|scaffolding|tnt|leaves|trapdoor|piston|anvil|bed$|pressure_plate|tripwire|cobweb|water|bubble_column|bamboo|lily_pad/
function terrain(map){
 const d=require('minecraft-data')('26.3'),cache=new Map()
 function at(x,y,z){
  const id=map.block(x,y,z)
  if(cache.has(id))return cache.get(id)
  const b=d.blocksByStateId[id]
  if(!b)return {}
  const idx=id-b.minStateId,name=b.name,info={name,air:safeAir.test(name),danger:danger.test(name)}
  const key=d.blockCollisionShapes.blocks[name]
  const shapes=d.blockCollisionShapes.shapes[Array.isArray(key)?key[idx]:key]
  let state=idx,wet=false
  for(let k=b.states.length-1;k>=0;k--){
   const prop=b.states[k]
   if(prop.name==='waterlogged'&&state%prop.num_values===0)wet=true
   state=F(state/prop.num_values)
  }
  if(!wet&&!info.danger&&!reject.test(name)&&shapes?.length===1){
   const [a,bottom,c,u,h,v]=shapes[0]
   if(a<=.07&&c<=.07&&u>=.93&&v>=.93&&bottom<=.5&&h>=.5&&h<=1)info.height=h
  }
  cache.set(id,info)
  return info
 }
 function surface(x,z){
  let y=map.top(x,z)
  if(!Number.isInteger(y)||y< -64)return
  for(let i=0;i<3&&at(x,y,z).air;i++)y--
  const floor=at(x,y,z)
  if(!floor.height||!at(x,y+1,z).air||!at(x,y+2,z).air)return
  for(let a=x-1;a<=x+1;a++)for(let b=z-1;b<=z+1;b++){
   for(let h=y;h<=y+2;h++){
    const cell=at(a,h,b)
    if(!cell.name||cell.danger)return
   }
  }
  return {x:x+.5,y:y+floor.height,z:z+.5,block:floor.name}
 }
 return surface
}
function route(surface,pos,x,z){
 const start=surface(F(pos.x),F(pos.z)),dest=surface(x,z)
 if(!dest)return {message:'No clear landing here. Select loaded, open ground away from hazards.'}
 if(!start||Math.abs(start.y-pos.y)>.012)return {message:'Cannot verify your footing. Stand on open ground first.'}
 const k=p=>p.x+','+p.z
 const queue=[start],prev=new Map([[k(start),null]]),cache=new Map()
 for(let i=0;i<queue.length&&i<12000;i++){
  const p=queue[i]
  if(p.x===dest.x&&p.z===dest.z){
   const path=[]
   for(let n=p;n;n=prev.get(k(n)))path.push(n)
   if(path.length>257)return {message:'Route too long. Choose a closer waypoint.'}
   return {path:path.reverse(),message:'Route ready'}
  }
  for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const u=F(p.x)+a,v=F(p.z)+b,key=(u+.5)+','+(v+.5)
   if(prev.has(key))continue
   if(!cache.has(key))cache.set(key,surface(u,v))
   const next=cache.get(key)
   if(!next||Math.abs(next.y-p.y)>1)continue
   prev.set(key,p);queue.push(next)
  }
 }
 return {message:'No verified path through loaded terrain. Try a closer waypoint.'}
}
function create(cl,s,map,player,log){
 const surface=terrain(map)
 let plan=null,timer=null,step=0,phase=0,from,reason='',before=0,pending='',self
 const state=()=>({message:reason,moving:!!timer,path:plan?.path.slice(step),id:plan?.id})
 function stop(text){
  const moving=!!timer
  clearInterval(timer);timer=null;plan=null;step=0;pending='';reason=text
  if(moving){
   if(!cl.ended&&cl.state==='play'&&!cl.socket?.destroyed)cl.write('player_input',{inputs:{}})
   log('Walk: '+text)
  }
  return state()
 }
 function valid(p){
  const v=surface(F(p.x),F(p.z))
  return v&&v.y===p.y&&v.block===p.block
 }
 function ok(){
  return s.status==='Connected'&&cl.state==='play'&&!cl.ended&&!cl.socket?.destroyed&&
   s.dimension==='minecraft:overworld'&&s.health>=16&&s.hunger>=8&&
   Number.isFinite(player.pos.x)&&(!s.ping||s.ping<=1500)
 }
 function next(){
  from={...player.pos};phase=0
  if(pending)return stop(pending)
  if(step===plan.path.length)return stop('Walk complete. Position estimated until the next server update.')
 }
 function tick(){
  if(!ok())return stop('Paused for connection, health or hunger. Select again.')
  const to=plan.path[step]
  if(!valid(to)||(step&& !valid(plan.path[step-1])))return stop('Terrain changed. Walk stopped.')
  const dx=to.x-from.x,dz=to.z-from.z,dy=to.y-from.y,len=Math.hypot(dx,dz)
  const jump=dy>.6
  phase++
  let distance=Math.min(len,phase*.145),h=0,ground=true
  if(jump){
   // Jump in place until high enough to clear the leading edge.
   const heights=[.42,.7532,1.001336,1.166109,1.249187,1.252203,1.176759,1.024424,.796736,.4952,.1213,0]
   h=heights[phase-1]
   distance=Math.min(len,Math.max(0,phase-2)*.15)
   ground=phase>=7&&h<=dy
   if(ground)h=dy
  }else if(dy<0){
   const t=phase-5
   h=t<=0?0:Math.max(dy,[-.0784,-.233632,-.464159,-.768477,-1.145][t-1]??dy)
   ground=t<=0||h===dy
  }else h=distance>=.2?dy:0
  const r=len?distance/len:1
  const point={x:from.x+dx*r,y:from.y+h,z:from.z+dz*r,yaw:len?Math.atan2(-dx,dz)*180/Math.PI:from.yaw,pitch:0}
  if(phase===1||phase===2)cl.write('player_input',{inputs:{forward:true,jump:jump&&phase===1}})
  cl.write('position_look',{...point,flags:{onGround:ground,hasHorizontalCollision:false}})
  cl.write('tick_end',{})
  player.move(point)
  if(distance===len&&ground&&h===dy){step++;next()}
 }
 function command(q){
  if(q.action==='stop')return stop('Stopped by you.')
  if(timer)return state()
  if(!ok())return stop('Need a stable Overworld connection, 8 hearts and 8 hunger points.')
  if(q.action==='preview'&&Number.isInteger(q.x)&&Number.isInteger(q.z)&&Math.max(Math.abs(q.x),Math.abs(q.z))<30000000){
   const result=route(surface,player.pos,q.x,q.z)
   if(!result.path)return stop(result.message)
   plan={path:result.path,id:crypto.randomBytes(12).toString('hex'),time:Date.now()}
   reason=result.message;step=0
   return state()
  }
  if(q.action!=='go'||!plan||plan.id!==q.id||Date.now()-plan.time>60000||!plan.path.every(valid))return stop('Select a fresh route.')
  before=s.health;reason='Walking';step=0
  log('Walking to selected block '+JSON.stringify(plan.path.at(-1)))
  timer=setInterval(()=>{try{tick()}catch{stop('Movement interrupted.')}},50)
  next()
  return state()
 }
 cl.on('login',p=>{self=p.entityId})
 for(const event of ['position','respawn','end','kick_disconnect'])cl.on(event,()=>{if(plan)stop('Server position or connection changed.')})
 cl.on('entity_velocity',p=>{if(timer&&p.entityId===self)stop('External motion detected.')})
 cl.on('update_health',p=>{if(timer&&p.health<before)stop('Damage detected.')})
 return {state,command,stop,surface}
}
module.exports={terrain,route,create}
