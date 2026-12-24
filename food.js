module.exports=function(cl,s,log){
 const data=require('minecraft-data')('26.3')
 const allowed=new Set('golden_carrot bread cooked_beef cooked_porkchop cooked_chicken cooked_mutton cooked_rabbit cooked_cod cooked_salmon baked_potato apple carrot beetroot melon_slice sweet_berries dried_kelp pumpkin_pie cookie'.split(' '))
 let slots=[],selected=null,stateId,rotation,seq=0,busy=false,open=false,cursor
 const plain=i=>i?.itemCount&&!i.addedComponentCount&&!i.removedComponentCount
 const name=i=>data.items[i?.itemId]?.name
 const safe=i=>plain(i)&&allowed.has(name(i))
 cl.on('position',p=>{rotation={x:p.yaw+(p.flags.yaw?rotation?.x||0:0),y:p.pitch+(p.flags.pitch?rotation?.y||0:0)}})
 cl.on('held_item_slot',p=>{selected=p.slot})
 cl.on('open_window',()=>{open=true})
 cl.on('close_window',()=>{open=false})
 cl.on('window_items',p=>{if(p.windowId===0){slots=p.items;stateId=p.stateId;cursor=p.carriedItem}})
 cl.on('set_slot',p=>{if(p.windowId===0){slots[p.slot]=p.item;stateId=p.stateId}})
 cl.on('set_player_inventory',p=>{slots[p.slotId<9?p.slotId+36:p.slotId===40?45:p.slotId]=p.contents})
 cl.on('login',()=>{setTimeout(()=>{if(cl.state==='play')list()},5500).unref()})
 function list(){
  const foods=slots.map((i,n)=>n>=9&&i.itemCount&&data.foodsByName[name(i)]?n+'='+name(i)+' x'+i.itemCount+(safe(i)?'':' (excluded)'):'').filter(Boolean)
  log('Food: '+(foods.join(', ')||'none found')+' | selected '+selected+' | free hotbar '+slots.slice(36,45).map((v,i)=>!v.itemCount?i+36:'').filter(Boolean).join(','))
 }
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const hash=i=>i.itemCount?{itemId:i.itemId,itemCount:i.itemCount,components:[],removeComponents:[]}:null
 function swap(a,b){
  cl.write('window_click',{windowId:0,stateId,slot:a,mouseButton:b-36,mode:2,changedSlots:[{location:a,item:hash(slots[b])},{location:b,item:hash(slots[a])}],cursorItem:null})
 }
 async function eat(a){
  if(busy||open||cursor?.itemCount||!rotation||!Number.isInteger(a)||a<9||a>45||!safe(slots[a])||!(s.hunger>0&&s.hunger<20)||!Number.isInteger(selected))return log('Eating skipped: check inventory or hunger')
  const prev=selected,food=slots[a],before=s.hunger
  let b=a
  busy=true
  try{
   if(a<36){
    b=slots.findIndex((i,k)=>k>=36&&k<45&&!i.itemCount)
    if(b<0)b=slots.findIndex((i,k)=>k>=36&&k<45&&plain(i)&&i.itemId!==food.itemId)
    if(b<0)return log('No suitable hotbar slot')
    swap(a,b)
    for(let i=0;i<24&&slots[b]?.itemId!==food.itemId;i++)await wait(250)
    if(slots[b]?.itemId!==food.itemId)return log('Swap unconfirmed, eating cancelled')
   }
   if(open||cl.state!=='play'||!safe(slots[b])||slots[b].itemId!==food.itemId)return
   if(b!==45)cl.write('held_item_slot',{slotId:b-36})
   cl.write('use_item',{hand:b===45?'off_hand':'main_hand',sequence:++seq,rotation})
   log('Using one '+name(food))
   for(let i=0;i<(name(food)==='dried_kelp'?11:40)&&s.hunger===before;i++)await wait(50)
   if(cl.state!=='play'||cl.ended)return
   cl.write('block_dig',{status:5,location:{x:0,y:0,z:0},face:0,sequence:++seq})
   if(b!==45)cl.write('held_item_slot',{slotId:prev})
   await wait(1200)
   if(a!==b&&!open&&!cl.ended&&cl.state==='play'&&(!slots[b].itemCount||slots[b].itemId===food.itemId)&&(!slots[a].itemCount||plain(slots[a])))swap(a,b)
   log('Hunger after use '+s.hunger+' (was '+before+')')
  }finally{busy=false}
 }
 const command=line=>{if(line===':food')list();else if(line.startsWith(':eat '))eat(Number(line.slice(5))).catch(()=>log('Eating failed'));else return false;return true}
 command.busy=()=>busy
 return command
}
