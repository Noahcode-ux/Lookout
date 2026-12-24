process.umask(0o077)
const fs=require('fs'),cp=require('child_process')
const file='private/outage',id='77263'
function call(name,args){
 const r=cp.spawnSync(name,args,{encoding:'utf8',timeout:8000})
 return r.status===0?r.stdout.trim():null
}
function play(test=false){
 const name=test?'test.wav':'alarm.wav'
 const dir=fs.mkdtempSync(process.env.PREFIX+'/tmp/mcafk-audio-')
 try{
  fs.copyFileSync(name,dir+'/'+name)
  const result=call('termux-media-player',['play',dir+'/'+name])
  return !!result?.includes('Now Playing')
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
function notify(title,body,loud=false){
 const args=['-i',id,'-t',title,'-c',body,'--priority','max']
 if(loud)args.push('--sound','--vibrate','0,900,250,900,250,900','--button1','Silence','--button1-action',process.env.PREFIX+'/bin/mcafk silence')
 return call('termux-notification',args)!==null
}
function read(){
 try{return JSON.parse(fs.readFileSync(file))}catch{return null}
}
function due(o,now){
 return !o.muted&&(o.final||now-o.since>=o.delay*1000)
}
function outage(reason,final,c,log,emergency=false){
 const old=emergency?null:read()
 const o={emergency,since:old?.since||Date.now(),reason:reason.slice(0,140),final,muted:old?.muted||false,
  attempts:(old?.attempts||0)+1,delay:c.alarmDelay,repeat:c.alarmRepeat,host:c.host}
 fs.writeFileSync(file+'.tmp',JSON.stringify(o))
 fs.renameSync(file+'.tmp',file)
 if(!o.muted){
  const result=call('tmux',['-L','mcafk','new-session','-d','-s','alarm','-c',process.cwd(),'exec node alarm.js worker'])
  if(result===null&&call('tmux',['-L','mcafk','has-session','-t','=alarm'])===null)log('Alarm worker failed',true)
 }
}
function clear(recovered=false){
 const old=read()
 if(!old)return
 fs.rmSync(file,{force:true})
 if(recovered)notify('mcafk reconnected',old.host+' • offline for '+Math.round((Date.now()-old.since)/1000)+' seconds')
 else call('termux-notification-remove',[id])
}
function worker(){
 let last=0,count=0,prior=null
 function tick(){
  const o=read()
  if(!o||o.muted)return
  if(o.emergency&&prior!==o.since){count=0;last=0}
  prior=o.since
  const now=Date.now(),loud=due(o,now)
  if(!count||(loud&&now-last>=o.repeat*1000)){
   const title=o.emergency?(o.reason.startsWith('Guard:')?'mcafk • GUARD • disconnected':'mcafk • LOW HEALTH • disconnected'):o.final?'mcafk stopped • action needed':'mcafk offline • retrying'
   const body=o.emergency?o.reason+' Check your character before restarting.':o.host+' • '+Math.round((now-o.since)/1000)+'s offline • '+o.attempts+' disconnect(s) • '+o.reason+' • '+(o.final?'Check mcafk logs':'Automatic retries active')
   const sent=notify(title,body,loud)
   count++
   if(loud&&read()&&!read()?.muted){
    last=now
    const audio=play()
    if(!audio)call('termux-vibrate',['-d','1800','-f'])
    fs.writeFileSync('private/alarm-result',new Date().toISOString()+' notification='+sent+' audio='+audio+'\n')
   }
  }
  setTimeout(tick,1500)
 }
 tick()
}
if(require.main===module){
 switch(process.argv[2]){
 case 'worker':worker();break
 case 'test':console.log('Audio playback accepted:',play(true));break
 case 'clear':clear();break
 case 'silence':{
  const o=read()
  if(o){
   fs.writeFileSync(file+'.mute',JSON.stringify({...o,muted:true}))
   fs.renameSync(file+'.mute',file)
   call('termux-notification-remove',[id])
   console.log('Silenced for this outage. Reconnection settings unchanged.')
  }else console.log('No active alarm')
  break
 }
 }
}
module.exports={outage,clear,due}
