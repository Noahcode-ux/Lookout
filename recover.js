module.exports=function(cl,s,save,log,finish){
 const d=require('minecraft-data')('26.3'),items=new Map(),inv=new Map()
 let death,respawn=false,first=true,prior=0
 const describe=i=>i?.itemCount?d.items[i.itemId]?.name+' x'+i.itemCount:null
 for(const event of ['login','respawn'])cl.on(event,p=>{
  death=p.worldState?.death||death;items.clear();inv.clear()
 })
 cl.on('spawn_entity',p=>{if(p.type===d.entitiesByName.item.id)items.set(p.entityId,{x:p.x,y:p.y,z:p.z,item:'unknown'})})
 cl.on('entity_metadata',p=>{const e=items.get(p.entityId);if(e)for(const m of p.metadata)if(m.type==='item_stack')e.item=describe(m.value)})
 cl.on('entity_destroy',p=>p.entityIds.forEach(k=>items.delete(k)))
 cl.on('window_items',p=>{if(p.windowId===0)p.items.forEach((i,k)=>inv.set(k,describe(i)))})
 cl.on('set_slot',p=>{if(p.windowId===0)inv.set(p.slot,describe(p.item))})
 const t=setInterval(()=>save('private/recovery',{death,pos:s.xyz,dimension:s.dimension,health:s.health,items:[...items.values()],inventory:[...inv.values()].filter(Boolean),slots:inv.size}),1000)
 cl.once('end',()=>clearInterval(t))
 return health=>{
  if(first&&health===0){
   first=false;respawn=true
   cl.write('client_command',{actionId:'perform_respawn'})
   log('Recovery: requested one respawn')
   setTimeout(()=>{if(respawn)finish()},12000).unref()
   return true
  }
  first=false
  if(health>0)respawn=false
  if(prior>health&&health>10){log('Damage during recovery • stopping');finish();return true}
  prior=health
  return respawn&&health===0
 }
}
