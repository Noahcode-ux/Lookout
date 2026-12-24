process.umask(0o077)
const fs=require('fs'),cp=require('child_process'),rl=require('readline/promises')
const {temporary,validate,backoff,fatal,message,play}=require('./core')
const file='private/config.json',cache='private/auth',state='private/status',logfile='private/client.log',cmd=process.argv[2]
const read=f=>JSON.parse(fs.readFileSync(f))
const save=(f,v)=>{fs.writeFileSync(f+'.tmp',JSON.stringify(v,null,2));fs.renameSync(f+'.tmp',f)}
const clean=s=>String(s).replace(/[\x00-\x1f\x7f-\x9f]/g,' ').slice(0,500)
const terminal=()=>rl.createInterface({input:process.stdin,output:process.stdout})
const sessions=require('./session')
const mobs=require('./mobs')
const alarm=require('./alarm')
const c={lowHearts:5,radius:64,alarmDelay:60,alarmRepeat:30,...read(file)}
const print=console.log
if(['login','reauth','run'].includes(cmd)){
 for(const k of ['debug','log','info','warn','error','trace','dir'])console[k]=()=>{}
}
async function main(){
 if(['setup','config'].includes(cmd)){
  const r=terminal()
  print('Account is a local cache label. Never enter a password.')
  try{
   for(const k of Object.keys(c)){
    const v=(await r.question(k+' ['+c[k]+'] ')).trim()
    if(v)c[k]=typeof c[k]==='string'?v:JSON.parse(v)
   }
   save(file,validate(c))
  }finally{r.close()}
  return
 }
 if(cmd==='logout'){fs.rmSync(cache,{recursive:true,force:true});print('Local session removed');return}
 validate(c)
 if(['status','nearby','mobs'].includes(cmd)){
  const active=process.argv[3]==='running'
  const s=active&&fs.existsSync(state)?read(state):{}
  if(cmd==='mobs')return print(mobs.report(s))
  const nearby=()=>{
   if(!s.xyz||!s.nearby||s.status!=='Connected')return print('Nearby players unavailable')
   print('Within '+c.radius+' blocks • '+(s.nearby.length?s.nearby.map(p=>clean(p.name)+' ('+p.distance+' blocks)').join(', '):'no other players visible'))
  }
  if(cmd==='nearby')return nearby()
  print('Process    '+process.argv[3]+' '+(s.pid||'')+'   '+(s.status||'')+'\nServer     '+c.host+':'+c.port+'   Java '+c.version)
  for(const k of ['username','xyz','dimension','health','hunger','ping','uptime','reconnects','RAM','CPU'])print(k.padEnd(11)+clean(s[k]??'—'))
  if(s.viewDistance)print('View       '+s.viewDistance+' chunks reported • 32 requested')
  if(s.guard)print('Guard      '+clean(s.guard.state)+'\nMotion     '+clean(s.guard.motion))
  else if(s.camera)print('Camera mode • stationary • disconnect on damage')
  print("Health cutoff  below "+c.lowHearts+" hearts")
  nearby()
  if(s.mobs)print(mobs.report(s,true))
  if(fs.existsSync('private/outage')){
   const o=read('private/outage')
   print('Offline '+Math.floor((Date.now()-o.since)/1000)+'s • '+clean(o.reason)+' • '+(o.muted?'muted':o.final?'action needed':'alarm after '+o.delay+'s'))
  }
  return
 }
 if(cmd==='update'){
  cp.execFileSync('sh',['update.sh'],{stdio:'inherit'})
  return
 }
 if(cmd==='login'||cmd==='reauth'){
  if(!process.stdin.isTTY)throw Error('tty')
  fs.mkdirSync(cache,{recursive:true,mode:0o700})
  const flow=sessions.flowFor(c.account,cache,p=>print('Open '+p.verification_uri+' and enter '+p.user_code+' privately.'))
  const {profile}=await sessions.obtain(flow,{fetchCertificates:true},cmd==='reauth',print)
  if(!profile?.name)throw Error('profile')
  save(cache+'/ready',{account:c.account,name:profile.name})
  print('Signed in as '+profile.name)
  return
 }
 if(!fs.existsSync(cache+'/ready')||read(cache+'/ready').account!==c.account){console.error('Run mcafk login in Termux first.');process.exitCode=1;return}
 if(cmd==='run')run()
}
function run(){
 const guarded=process.argv[3]==='guard'
 const camera=guarded||process.argv[3]==='camera'
 let lastHealth
 const mc=require('minecraft-protocol')
 if(require('minecraft-data')(c.version).version.version!==777||!mc.supportedVersions.includes(c.version))throw Error('version')
 let s={pid:process.pid,reconnects:0},client,stopping=false,tries=0,start=0,retry,watch,locked=false
 function log(text,error=false){
  const line=new Date().toISOString()+' '+clean(text)+'\n'
  process.stdout.write(line)
  if(!error&&c.level==='error')return
  if((fs.statSync(logfile,{throwIfNoEntry:false})?.size||0)+Buffer.byteLength(line)>c.maxBytes)fs.renameSync(logfile,logfile+'.1')
  fs.appendFileSync(logfile,line)
 }
 let renew=false
 let refresh=()=>{},mapSample=()=>({tiles:[]}),positions=()=>{},generation=0
 let walker,guard
 const activity=require('./activity')()
 const monitor=require('./lookout').open({clearLegacy:activity.clear})
 let monitorError=false
 function warn(){if(!monitorError)log('Lookout storage unavailable. Check device space.',true);monitorError=true}
 const safe=fn=>{try{return fn()}catch{warn()}}
 const observing={observe:(...a)=>safe(()=>monitor.observe(...a)),announced:n=>safe(()=>monitor.announced(n)),closeVisit:(...a)=>safe(()=>monitor.closeVisit(...a))}
 function offline(intentional=false){
  safe(()=>monitor.offline(intentional))
  monitor.pump().catch(warn)
 }
 setInterval(()=>{
  if(!stopping&&s.status==='Connected'&&s.xyz){
   positions();activity.tick(s.nearby||[])
   safe(()=>{monitor.online(s);monitor.observe(s.nearby||[],s.dimension)})
  }
  safe(()=>monitor.flush())
  monitor.pump().catch(warn)
 },1000)
 const atlas=require('./atlas')
 atlas.start(v=>{
  positions()
  const {username,dimension,xyz,health,hunger,ping,status,nearby,reconnects}=s
  const terrain=mapSample(v?.startsWith(generation+'-')?v.slice(String(generation).length+1):null)
  return {lookout:safe(()=>monitor.dashboard()),guard:s.guard,viewDistance:s.viewDistance,camera,walk:walker?.state(),activity:activity.view(),spawn:s.spawn,radius:c.radius,username,dimension,xyz,health,hunger,ping,status,nearby,reconnects,...terrain,version:generation+'-'+terrain.rev}
 },log,q=>walker?.command(q)||{message:'Waiting for the game connection.'},monitor.query)
 function snapshot(){
  refresh()
  const cpu=process.cpuUsage()
  s.RAM=(process.memoryUsage().rss/1048576).toFixed(1)+' MiB'
  s.CPU=((cpu.user+cpu.system)/10000/process.uptime()).toFixed(2)+'% avg'
  s.uptime=(start?Math.floor((Date.now()-start)/1000):0)+' s'
  save(state,s)
 }
 function fail(reason){
  log(reason,true)
  alarm.outage(reason,true,c,log)
  finish(true)
 }
 function finish(keepAlarm=false){
  if(stopping)return
  offline(keepAlarm!==true)
  activity.reset()
  guard?.close()
  walker?.stop('Client stopping.')
  if(keepAlarm!==true)alarm.clear()
  stopping=true;clearTimeout(retry);clearTimeout(watch)
  log('Stopping')
  if(client?.socket&&!client.socket.destroyed){client.once('end',()=>process.exit());client.end('Shutdown');setTimeout(()=>process.exit(),2000)}
  else process.exit()
 }
 process.on('exit',()=>{safe(()=>monitor.close());if(locked)log(cp.spawnSync('termux-wake-unlock',{timeout:12000}).status===0?'Wake unlock requested':'Wake unlock failed',true);fs.rmSync(state,{force:true})})
 process.on('SIGTERM',finish);process.on('SIGINT',finish);process.on('SIGHUP',finish)
 process.on('uncaughtException',()=>{fail('Unexpected client failure. Check mcafk logs.')})
 if(c.wake){locked=cp.spawnSync('termux-wake-lock',{timeout:12000}).status===0;if(locked)log('Wake lock requested');else log('Wake lock unavailable',true)}
 const r=terminal()
 r.on('SIGINT',finish)
 let foodCommand=()=>false
 r.on('line',line=>{if(camera){if(guarded&&start&&!guard?.active()&&/^:(food|eat [0-9]+)$/.test(line))foodCommand(line);return}if(line===':stop'){walker?.stop('Stopped from terminal.');return}if(line.startsWith(':')){if(start)foodCommand(line);return}if(start&&line&&line.length<=256&&client.state==='play')client.chat(line)})
 setInterval(snapshot,5000)
 if(guarded)setInterval(()=>{if(!stopping)guard?.tick()},200)
 function connect(){
  refresh=positions=()=>{};mapSample=()=>({tiles:[]});generation++
  s={camera,pid:process.pid,reconnects:s.reconnects,status:'Connecting'}
  snapshot();log('Connecting to '+c.host+':'+c.port+' • attempt '+(s.reconnects+1))
  let reason='',blocked=false,done=false
  const Client=sessions.clientType(mc.Client,c.account,cache,renew,log)
  const cl=client=mc.createClient({Client,host:c.host,port:c.port,version:c.version,auth:'microsoft',username:c.account,profilesFolder:cache,hideErrors:true,clientSettings:{viewDistance:32,particleStatus:'minimal'}})
  cl.once('connect',()=>{
   if(done||stopping||client!==cl)return cl.socket.destroy()
   // Detect a silent network drop even before the first keep-alive.
   cl.socket.setTimeout(60000,()=>{
    if(done||stopping)return
    reason='Network idle timeout'
    cl.socket.destroy()
    ended(reason)
   })
  })
  const nearby=require('./nearby')(cl,s,c.radius,log,{
   observe:(...a)=>{if(!done&&!stopping&&client===cl)observing.observe(...a)},
   announced:n=>{if(!done&&!stopping&&client===cl)observing.announced(n)},
   closeVisit:(...a)=>{if(!done&&!stopping&&client===cl)observing.closeVisit(...a)}
  }),sample=mobs.track(cl,s)
  cl.on('login',p=>{s.viewDistance=p.viewDistance})
  cl.on('update_view_distance',p=>{s.viewDistance=p.viewDistance})
  positions=nearby
  cl.on('spawn_position',p=>{if(client===cl&&p.globalPos)s.spawn=p.globalPos})
  cl.on('respawn',()=>{if(client===cl){safe(()=>monitor.reset());activity.reset();delete s.spawn}})
  mapSample=atlas.track(cl,s)
  refresh=()=>{nearby();sample()}
  cl.once('position',()=>{if(!done&&!stopping){renew=false;clearTimeout(watch);alarm.clear(true);log('Position received in '+s.dimension)}})
  const player=play(cl,s,t=>print(clean(t)))
  cl.on('position',()=>{if(!done&&!stopping&&client===cl)safe(()=>monitor.online(s))})
  walker=camera?null:require('./walk').create(cl,s,mapSample,player,log)
  const recovery=fs.existsSync('private/recover-once')
  if(recovery)fs.unlinkSync('private/recover-once')
  const recover=recovery?require('./recover')(cl,s,save,log,finish):null
  if(recovery)c.reconnect=false
  function emergency(reason){
   if(done||stopping||client!==cl)return
   done=true
   guard?.close()
   clearTimeout(watch)
   clearTimeout(retry)
   cl.socket?.destroy()
   try{
    alarm.outage(reason,true,c,log,true)
    log(reason+' Last position '+(s.xyz||'unknown')+' '+(s.dimension||''),true)
   }finally{finish(true)}
  }
  if(guarded)guard=require('./guard').create(cl,s,mapSample,player,log,emergency)
  cl.on('update_health',({health})=>{
   if(recover&&!done&&!stopping&&recover(health))return
   if(done||stopping||client!==cl||!Number.isFinite(health))return
   const damaged=camera&&!guarded&&lastHealth!==undefined&&health<lastHealth
   if(guarded&&health<lastHealth&&foodCommand.busy?.())return emergency("Guard: damage while eating")
   lastHealth=health
   if(damaged||health<2*c.lowHearts||(guarded&&health<=12)){
    return emergency((damaged?'Camera detected damage: ':'Low health: ')+(health/2).toFixed(2)+' hearts ('+health+'/20). Disconnected. Auto-rejoin paused.')
   }
   guard?.health(health)
  })
  if(!camera||guarded)foodCommand=require('./food')(cl,s,log)
  watch=setTimeout(()=>{reason='Connection timeout'
   if(!cl.socket){log(reason+' before socket opened. Retry scheduled.',true);cl.prependOnceListener('connect',()=>cl.socket.destroy())}
   if(cl.socket){cl.end();cl.socket.destroy()}else cl.emit('end',reason)},90000)
  cl.on('login',()=>{if(done||stopping)return;start=Date.now();s.status='Connected';s.username=cl.username;snapshot();log('Joined as '+cl.username)})
  for(const ev of ['disconnect','kick_disconnect'])cl.on(ev,p=>{reason=clean(message(p.reason)).replace(/§./g,'');blocked ||=fatal(reason)})
  cl.on('error',e=>{
   if(done||stopping)return
   const transient=cl.session?temporary(e):sessions.retryable(e)
   blocked ||=!transient&&(fatal(String(e))||!cl.session)
   if(!cl.session)reason ||=transient?'Sign-in service unreachable. Retrying.':'Sign-in failed. Run mcafk reauth.'
   else reason ||=blocked?'Authentication failed. Run mcafk reauth.':clean(e.code||e.name)
   if(!cl.socket){cl.emit('end',reason)}
   else cl.socket.destroy()
  })
  cl.once('end',ended)
  function ended(why){
   if(done||stopping||client!==cl)return
   if(guard?.active())return emergency('Guard: connection lost during recovery. Rejoin paused.')
   guard?.close();guard=null
   walker?.stop('Disconnected.');walker=null
   offline()
   activity.reset()
   done=true;clearTimeout(watch)
   reason ||=why||'Connection closed'
   log('Disconnected: '+reason,true)
   if(!renew&&c.reconnect&&!start&&/invalid[ ._]session|invalid session id/i.test(reason)&&!/ban|suspend|denied|whitelist/i.test(reason)){
    renew=true
    blocked=false
    reason='Session rejected. Trying one fresh Java session.'
   }
   if(blocked||fatal(reason)||!c.reconnect)return fail('Retries stopped • '+reason)
   alarm.outage(reason,false,c,log)
   if(start&&Date.now()-start>120000)tries=0
   start=0
   const delay=backoff(c,tries++)
   s.status='Retry in '+delay+' s';log(s.status+' • next attempt at '+new Date(Date.now()+delay*1000).toISOString());snapshot()
   retry=setTimeout(()=>{s.reconnects++;connect()},delay*1000)
  }
 }
 connect()
}
main().catch(()=>{print(['login','reauth'].includes(cmd)?'Sign-in failed. Use an interactive Termux terminal and check Java ownership and network.':'Failed '+cmd+'. Check configuration and dependencies.');process.exitCode=1})
