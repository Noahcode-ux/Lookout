const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b
function validate(c){
 const hearts=c.lowHearts===undefined?5:c.lowHearts
 if(!Number.isFinite(hearts)||hearts<=0||hearts>10)throw Error('config')
 if(!int(c.radius??64,1,512)||!int(c.alarmDelay??60,0,3600)||!int(c.alarmRepeat??30,15,3600))throw Error('config')
 if(!(require('net').isIP(c.host)||/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(c.host||''))||
 !int(c.port,1,65535)||c.version!=='26.3'||!/^[-.\w@+]{1,128}$/.test(c.account||'')||
 !int(c.delay,5,3600)||!int(c.maxDelay,c.delay,86400)||!int(c.maxBytes,4096,10485760)||
 !['info','error'].includes(c.level)||[c.wake,c.reconnect].some(v=>typeof v!=='boolean'))throw Error('config')
 return c
}
const backoff=(c,n)=>Math.min(c.maxDelay,c.delay*2**Math.min(n,20))
function temporary(e){
 const context=[e,e?.code,e?.cause,e?.cause?.code,e?.status,e?.statusCode].join(' ')
 return /ECONN|ETIMEDOUT|ENET|ENOTFOUND|EAI_AGAIN|EHOST|fetch failed|timed? ?out|socket hang up|EPIPE|EADDRNOTAVAIL|EAI_FAIL|UND_ERR_(SOCKET|CONNECT|HEADERS|BODY)|network (error|unreachable)|connection (closed|reset)|authentication.servers?.*(down|unavailable)|authservers_down|\b(429|50[0234])\b/i.test(context)
}
const fatal=s=>!temporary(s)&&/ban(ned|ishment|\b)|blacklist|authentic|invalid.session|unverified|not.whitelisted|not.allowed|suspend|duplicate.login|logged in|outdated|incompatible|invalid.profile|forbidden|unauthorized|public.key|access.denied|invalid.grant|credentials|\b40[13]\b/i.test(s)
function message(v){
 if(!v)return ''
 if(typeof v==='string'){if(/^[{"[]/.test(v))try{return message(JSON.parse(v))}catch{};return v}
 if(Array.isArray(v))return v.map(message).join('')
 if(v.type&&'value' in v)return message(v.value)
 return [v.text,v.translate,v.with,v.extra].map(message).join('')
}
function play(client,s,show){
 let pos={},loaded=false
 const setPosition=()=>{s.xyz=[pos.x,pos.y,pos.z].map(v=>v.toFixed(2)).join(' ')}
 for(const event of ['login','respawn'])client.on(event,p=>{s.dimension=p.worldState.name;loaded=false})
 client.on('position',p=>{
  for(const k of ['x','y','z','yaw','pitch'])pos[k]=p[k]+(p.flags[k]?pos[k]||0:0)
  const {x,y,z,yaw,pitch}=pos
  setPosition()
  client.write('teleport_confirm',{teleportId:p.teleportId,x,y,z,yRot:yaw,xRot:pitch})
  if(!loaded){client.write('player_loaded',{});loaded=true}
 })
 client.on('chunk_batch_finished',()=>client.write('chunk_batch_received',{chunksPerTick:2}))
 client.on('ping',({id})=>client.write('pong',{id}))
 client.on('update_health',p=>{s.health=p.health;s.hunger=p.food})
 client.on('playerChat',p=>show(message(p.senderName)+' > '+(p.plainMessage||message(p.formattedMessage))))
 client.on('systemChat',p=>{if(p.positionId!==2)show(message(p.formattedMessage))})
 let last=0
 client.on('ping_response',()=>{if(last)s.ping=Date.now()-last})
 const timer=setInterval(()=>{if(loaded&&client.state==='play')client.write('ping_request',{id:BigInt(last=Date.now())})},30000)
 client.once('end',()=>clearInterval(timer))
 return {pos,move(p){Object.assign(pos,p);setPosition()}}
}
module.exports={temporary,validate,backoff,fatal,message,play}
