'use strict'
const fs=require('fs')
const file='private/discord.secret'
const valid=s=>typeof s==='string'&&/^https:\/\/discord\.com\/api\/webhooks\/\d{15,22}\/[\w-]{30,200}$/.test(s)
function secret(){
 try{
  const st=fs.lstatSync(file)
  if(!st.isFile()||(st.mode&0o077))return null
  const s=fs.readFileSync(file,'utf8').trim()
  return valid(s)?s:null
 }catch{return null}
}
function embed(e){
 const alert=e.type==='zone_enter'&&e.auth==='Unauthorized'
 const field=(name,value)=>({name,value:String(value||'—').slice(0,250),inline:true})
 return {username:'Lookout',allowed_mentions:{parse:[]},embeds:[{
  title:alert?'Lookout • Unauthorized entry':'Lookout • '+e.type.replaceAll('_',' '),
  color:alert?0xe94b59:e.type==='zone_exit'?0x41bd75:0x4089e4,
  timestamp:new Date(e.at).toISOString(),
  fields:[field('Player',e.name),field('Event',e.type),field('Zone',e.zone),
   field('Coordinates',e.x==null?'Unavailable':[e.x,e.y,e.z].map(n=>n.toFixed(1)).join(' / ')),
   field('Dimension',e.dimension),field('Authorization',e.auth)],
  footer:{text:'Lookout • Java 26.3 • #'+e.id}
 }]}
}
async function send(url,event,request=fetch){
 if(!valid(url))return {state:'failed'}
 try{
  const r=await request(url+'?wait=true',{method:'POST',redirect:'error',signal:AbortSignal.timeout(7000),
   headers:{'Content-Type':'application/json'},body:JSON.stringify(embed(event))})
  if(r.ok)return {state:'sent'}
  if(r.status===429){
   const delay=Number(r.headers?.get('retry-after'))||Number((await r.json()).retry_after)||5
   return {state:'retry',delay:Math.max(1000,Math.ceil(delay*1000))}
  }
  return {state:r.status>=500||r.status===408?'retry':'failed'}
 }catch{return {state:'retry'}}
}
module.exports={secret,embed,send,valid}
if(require.main===module){
 process.umask(0o077)
 if(process.argv[2]==='remove'){fs.rmSync(file,{force:true});console.log('Webhook removed.');process.exit()}
 const s=fs.readFileSync(0,'utf8').trim()
 if(!valid(s)){console.error('Invalid Discord webhook format.');process.exit(1)}
 fs.writeFileSync(file+'.tmp',s,{mode:0o600})
 fs.renameSync(file+'.tmp',file)
 console.log('Webhook stored locally. Enable delivery in Lookout Alerts.')
}
