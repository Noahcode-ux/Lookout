const fs=require('fs')
const {history}=require('./names')
const file='private/activity.json'
function create(now=Date.now,path=file){
 let events=[],seen=new Set(),pairs=new Map(),dirty=false
 try{events=JSON.parse(fs.readFileSync(path)).filter(e=>now()-e.at<86400000).slice(-1000)}catch{}
 function record(text){
  events.push({at:now(),text})
  if(events.length>1000)events.shift()
  dirty=true
 }
 function save(){
  while(events.length&&now()-events[0].at>=86400000){events.shift();dirty=true}
  if(!dirty)return
  try{
   fs.writeFileSync(path+'.tmp',JSON.stringify(events),{mode:0o600})
   fs.renameSync(path+'.tmp',path)
   dirty=false
  }catch{}
 }
 function tick(players){
  const current=new Set(players.map(p=>p.name))
  for(const name of current)if(!seen.has(name))record(name+' entered view')
  for(const name of seen)if(!current.has(name))record(name+' left view')
  seen=current
  const active=new Set()
  for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++){
   const a=players[i],b=players[j]
   if(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>5)continue
   const key=[a.name,b.name].sort().join(' + ')
   active.add(key)
   if(!pairs.has(key))pairs.set(key,{since:now(),confirmed:false})
   const p=pairs.get(key)
   if(!p.confirmed&&now()-p.since>=5000){p.confirmed=true;record(key+' within 5 blocks for 5s')}
  }
  for(const [key,p] of pairs)if(!active.has(key)){
   if(p.confirmed)record(key+' proximity ended after ~'+Math.round((now()-p.since)/1000)+'s')
   pairs.delete(key)
  }
  save()
 }
 function reset(){
  if(seen.size)record('Observation interrupted • tracking reset')
  pairs.clear();seen.clear();save()
 }
 function view(){
  return {events:events.map(history).filter(Boolean).slice(-60).reverse(),pairs:[...pairs].filter(([,p])=>p.confirmed).map(([key,p])=>key+' · '+Math.floor((now()-p.since)/1000)+'s')}
 }
 function clear(){events=[];dirty=true;save()}
 return {tick,reset,view,clear}
}
module.exports=create
