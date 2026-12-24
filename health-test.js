const fs=require('fs'),assert=require('assert/strict'),cp=require('child_process')
const dir=fs.mkdtempSync(require('os').tmpdir()+'/health-test-')
process.chdir(dir)
require('./atlas').start=()=>{}
fs.mkdirSync('private/auth',{recursive:true})
const config={host:'localhost',port:25565,version:'26.3',account:'test',wake:false,reconnect:true,delay:10,maxDelay:300,level:'info',maxBytes:65536}
fs.writeFileSync('private/config.json',JSON.stringify(config))
fs.writeFileSync('private/auth/ready',JSON.stringify({account:'test'}))
const mc=require('minecraft-protocol')
const guarded=process.argv[2]==='guard'
const client=new (require('events').EventEmitter)()
let closed=false,alerts=0
client.socket={destroy(){closed=true;this.destroyed=true;client.emit('end','socketClosed')}}
cp.spawnSync=(command,args)=>{
 if(command==='tmux'){assert(closed);alerts++}
 return {status:0,stdout:''}
}
mc.createClient=()=>{
 setImmediate(()=>{
  if(guarded){
   client.state='play'
   client.write=()=>{}
   client.emit('login',{entityId:1,worldState:{name:'minecraft:overworld'}})
   client.emit('position',{x:0,y:64,z:0,flags:{},yaw:0,pitch:0,teleportId:1})
   client.emit('update_health',{health:20,food:20})
   client.emit('spawn_entity',{entityId:42,type:154,x:1,y:64,z:1})
   client.emit('damage_event',{entityId:1,sourceCauseId:43,sourceDirectId:43})
   client.emit('update_health',{health:18,food:20})
   assert(!closed)
   client.emit('end','socketClosed')
   return
  }
  client.emit('update_health',{health:10,food:0})
  assert(!closed)
  fs.writeFileSync('private/outage',JSON.stringify({muted:true}))
  client.emit('update_health',{health:9,food:20})
 })
 return client
}
process.on('exit',()=>{
 const o=JSON.parse(fs.readFileSync('private/outage'))
 assert(closed&&o.emergency&&o.final&&!o.muted)
 assert.match(o.reason,guarded?/connection lost during recovery/:/4.50 hearts/)
 assert.equal(alerts,1)
 assert(!fs.readFileSync('private/client.log','utf8').includes('Retry in'))
 process.stdout.write('PASS emergency stop, threshold, immediate alarm and no retries\n')
 fs.rmSync(dir,{recursive:true})
})
process.argv[2]='run'
if(guarded)process.argv[3]='guard'
require('./app')
