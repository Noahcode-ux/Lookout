const assert=require('assert/strict'),mc=require('minecraft-protocol'),d=require('minecraft-data')('26.3')
const encoder=mc.createSerializer({state:'play',version:'26.3'})
function sim({kind='zombie',food=14,carrot=true,wall=false,crowded=false}={}){
 const cl=new(require('events').EventEmitter)(),writes=[],logs=[],stops=[]
 let t=0
 cl.state='play'
 cl.write=(name,params)=>{assert(encoder.createPacketBuffer({name,params}).length);writes.push({name,params})}
 const s={health:20,hunger:food}
 const guard=require('./guard').create(cl,s,{block:()=>wall?1:0},{pos:{x:0,y:64,z:0,yaw:0,pitch:0}},v=>logs.push(v),v=>stops.push(v),()=>t)
 const hp=(n,h=s.hunger)=>{s.hunger=h;s.health=n;guard.health(n)}
 cl.emit('login',{entityId:100})
 cl.emit('held_item_slot',{slot:1})
 const items=Array.from({length:46},()=>({itemCount:0}))
 if(carrot)items[36]={itemId:d.itemsByName.golden_carrot.id,itemCount:9}
 cl.emit('window_items',{windowId:0,items})
 const spawn=(kind,id)=>cl.emit('spawn_entity',{entityId:id,type:d.entitiesByName[kind].id,x:2,y:64,z:0})
 spawn(kind,42)
 if(crowded)spawn('player',43)
 hp(20);guard.tick()
 return {writes,logs,stops,hp,guard,cl,s,advance(n){t+=n;guard.tick()},hit(n=18,direct=43){cl.emit('damage_event',{entityId:100,sourceCauseId:43,sourceDirectId:direct});hp(n)},count(name){return writes.filter(p=>p.name===name).length}}
}
let a=sim()
assert.equal(a.writes.length,0)
assert.match(a.s.guard.motion,/Zombie/)
a.hit()
assert.equal(a.count('attack'),1)
assert.equal(a.writes.find(p=>p.name==='attack').params.entityId,42)
assert.equal(a.count('use_item'),1)
a.advance(1600);a.hp(18,20)
assert.equal(a.count('block_dig'),1)
a.hp(19);a.advance(9000)
assert(!a.guard.active());assert(!a.stops.length)
for(const kind of ['player','cow','villager']){
 a=sim({kind});a.hit();assert.equal(a.writes.length,0);assert.equal(a.stops.length,1)
}
a=sim();a.hp(18);assert.equal(a.stops.length,1);assert.equal(a.writes.length,0)
a=sim();a.hit(14);assert.equal(a.stops.length,1);assert.equal(a.writes.length,0)
a=sim();a.hit();a.hit(16);assert.equal(a.stops.length,1);assert.equal(a.count('attack'),1)
a=sim();a.hit();a.advance(2600);assert.match(a.stops[0],/Eating/)
a=sim({food:20});a.hit();assert(!a.count('use_item'));a.advance(8100);assert.match(a.stops[0],/recovery/)
a=sim({carrot:false});a.hit();assert.match(a.stops[0],/food/)
for(const option of [{wall:true},{crowded:true}]){a=sim(option);a.hit();assert(!a.count('attack'))}
a=sim();a.hit(19,88);assert(!a.count('attack'))
a=sim();a.cl.emit('damage_event',{entityId:100,sourceCauseId:43,sourceDirectId:43})
a.cl.emit('entity_destroy',{entityIds:[42]});a.hp(18);assert(!a.count('attack'))
console.log('PASS motion, hostile-only defense, blocked attacks, hunger, regeneration, timeout, repeat damage and actual protocol encoding')
