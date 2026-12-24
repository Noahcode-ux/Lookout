const assert=require('node:assert/strict'),mc=require('minecraft-protocol'),{validate,backoff,fatal,play}=require('./core')
const version='26.3',data=require('minecraft-data')(version),host='127.0.0.1'
assert.equal(data.version.version,777)
assert(mc.supportedVersions.includes(version))
const c=validate({host,port:25565,version,account:'main',wake:true,reconnect:true,level:'info',delay:10,maxDelay:60,maxBytes:10000})
for(const opt of [{port:0},{version:'26.1'},{delay:-1},{host:'bad host'},{wake:'yes'}])assert.throws(()=>validate({...c,...opt}))
assert.deepEqual([0,1,2,3,4].map(i=>backoff(c,i)),[10,20,40,60,60])
for(const s of ['Banned','invalid session','authentication failed','multiplayer.disconnect.banned'])assert(fatal(s))
assert(!fatal('Server restarting'))
const server=mc.createServer({host,port:0,version,'online-mode':false,keepAlive:false})
setTimeout(()=>{console.error('Timed out');process.exit(1)},18000)
const state={},got=new Set()
server.on('listening',()=>{
 const client=mc.createClient({host,port:server.socketServer.address().port,auth:'offline',username:'LocalTest',version,clientSettings:{viewDistance:2,particleStatus:'minimal'}})
 play(client,state,t=>{assert.equal(t,'hello');client.chat('hello');client.chat('/list')})
 client.on('error',e=>{throw e})
})
server.on('playerJoin',p=>{
 p.on('packet',(v,m)=>{
  assert(!['position','position_look','look','flying'].includes(m.name))
  if(m.name==='teleport_confirm'){assert.equal(v.x,42);assert.equal(v.teleportId,9)}
  if(['teleport_confirm','player_loaded','keep_alive','chunk_batch_received','pong','chat_command','chat_message'].includes(m.name))got.add(m.name)
  if(got.size===7){
   assert.equal(state.health,19);assert.equal(state.hunger,18);assert.equal(state.xyz,'42.00 70.00 5.00')
   console.log('PASS Java 26.3 loopback', [...got],state);process.exit()
  }
 })
 p.write('login',{...data.loginPacket,entityId:1,enforcesSecureChat:false})
 p.write('update_health',{health:19,food:18,foodSaturation:3})
 p.write('position',{x:42,y:70,z:5,dx:0,dy:0,dz:0,yaw:0,pitch:0,flags:{},teleportId:9})
 p.write('keep_alive',{keepAliveId:12n})
 p.write('chunk_batch_finished',{batchSize:1})
 p.write('ping',{id:34})
 p.write('system_chat',{content:{type:'string',value:'hello'},isActionBar:false})
})

const {temporary}=require('./core')
for(const code of ['ECONNRESET','ENETDOWN','ENETUNREACH','EAI_AGAIN','ETIMEDOUT','EADDRNOTAVAIL','UND_ERR_SOCKET'])assert(temporary({cause:{code}}))
assert(!fatal('Authentication servers are down'))
assert.equal(backoff(c,10000),60)
