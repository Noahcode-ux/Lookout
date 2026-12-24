const http=require('http'),fs=require('fs'),crypto=require('crypto')
const colors=[
 [/air$|structure_void|barrier|light$/,0],
 [/water|bubble_column|kelp|seagrass/,0x347eae],[/lava|magma|fire/,0xff833b],
 [/grass_block|moss|fern|grass$|lime/,0x7fa95c],[/leaves|vine|azalea|cactus/,0x42754e],
 [/sand|birch|end_stone/,0xe2ca91],[/snow|quartz|white|calcite/,0xe1e6e4],[/ice|diamond/,0x82d2eb],
 [/rail|gold|lantern|glowstone|yellow/,0xe8ba52],[/plank|log|wood|chest|fence|door|barrel/,0xb58b5c],
 [/dirt|mud|soul|farmland|root|brown/,0x906a50],[/nether|crimson|red|brick/,0x954d46],
 [/black|obsidian|deepslate|basalt|bedrock/,0x424350],[/purple|amethyst|portal/,0x9e72cb],
 [/copper|orange/,0xcd7753],[/blue|cyan|warped/,0x368a94]]
const palette=[]
function color(id){
 if(palette[id]!==undefined)return palette[id]
 const name=require('minecraft-data')('26.3').blocksByStateId[id]?.name||''
 return palette[id]=colors.find(([re])=>re.test(name))?.[1]??0x93999c
}
function decode(buf,base){
 let i=0
 function variable(){
  let n=0
  for(let shift=0;shift<35;shift+=7){
   const b=buf.readUInt8(i++);n+=(b&127)*2**shift
   if(b<128)return n
  }
  throw Error('bad varint')
 }
 function container(size,limit){
  const bits=buf.readUInt8(i++)
  if(!bits){const value=variable();return ()=>value}
  if(bits>24)throw Error('palette width')
  let ids
  if(bits<=limit){
   const n=variable()
   if(n>1<<bits)throw Error('palette length')
   ids=Array.from({length:n},variable)
  }
  const offset=i,per=Math.floor(64/bits)
  i+=8*Math.ceil(size/per)
  if(i>buf.length)throw Error('short section')
  return index=>{
   const word=offset+8*Math.floor(index/per),shift=(index%per)*bits
   const high=buf.readUInt32BE(word)
   const raw=shift>=32?high>>>(shift-32):(buf.readUInt32BE(word+4)>>>shift)|(shift?high<<(32-shift):0)
   const v=raw&((1<<bits)-1)
   return ids?ids[v]:v
  }
 }
 const sections=[]
 while(i<buf.length&&sections.length<64){
  const count=buf.readUInt16BE(i);i+=4
  const blocks=container(4096,8);container(64,3)
  sections.push(count?blocks:null)
 }
 if(i!==buf.length)throw Error('unexpected height')
 const heights=new Int16Array(256).fill(-512),rgb=new Uint32Array(256)
 for(let n=0;n<256;n++){
  search:for(let j=sections.length-1;j>=0;j--){
   if(!sections[j])continue
   for(let y=15;y>=0;y--){
    const c=color(sections[j](y*256+n))
    if(c){heights[n]=base+j*16+y;rgb[n]=c;break search}
   }
  }
 }
 function block(x,y,z){
  const j=(y-base)>>4
  if(j<0||j>=sections.length)return undefined
  return sections[j]?.((y&15)*256+16*(z&15)+(x&15))??0
 }
 return {heights,rgb,block}
}
function track(cl,s){
 const chunks=new Map()
 let rev=0,errors=0
 cl.on('respawn',()=>{chunks.clear();rev++})
 cl.on('unload_chunk',p=>{chunks.delete(p.chunkX+','+p.chunkZ);rev++})
 cl.on('map_chunk',p=>{
  const key=p.x+','+p.z
  chunks.set(key,{x:p.x,z:p.z,data:p.chunkData,changed:rev+1})
  if(chunks.size>4489)chunks.delete(chunks.keys().next().value)
  rev++
 })
 function load(t){
  if(!t?.data)return
  try{Object.assign(t,decode(t.data,s.dimension==='minecraft:overworld'?-64:0))}
  catch{errors++}
  delete t.data
 }
 function update(x,y,z,id){
  const t=chunks.get((x>>4)+','+(z>>4))
  if(!t)return
  load(t)
  if(!t.block)return
  const n=(z&15)*16+(x&15)
  t.changes??=new Map()
  t.changes.set(y*256+n,id)
  if(y<t.heights[n])return
  let h=y,c=color(id)
  while(!c&&h>-64){
   h--
   const below=t.changes.get(h*256+n)??t.block(x,h,z)
   if(below===undefined)break
   c=color(below)
  }
  t.changed=rev+1;t.rgb[n]=c;t.heights[n]=c?h:-512
  rev++
 }
 cl.on('block_change',({location:p,type})=>update(p.x,p.y,p.z,type))
 cl.on('multi_block_change',({chunkCoordinates:p,records})=>{
  for(const v of records)update(p.x*16+((v>>8)&15),p.y*16+(v&15),p.z*16+((v>>4)&15),v>>>12)
 })
 function sample(previous){
  if(previous===String(rev))return {rev,errors}
  const tiles=[],keys=[],since=previous===null?-1:Number(previous)
  let pending=0
  for(const [key,tile] of chunks){
   if(tiles.length>=96&&tile.data){pending++;tile.changed=rev+1;continue}
   load(tile)
   if(!tile.rgb)continue
   keys.push(key)
   if(tile.changed>since)tiles.push([tile.x,tile.z,Array.from(tile.rgb),Array.from(tile.heights)])
  }
  const cursor=rev
  if(pending)rev++
  return {rev:cursor,errors,tiles,keys,pending}
 }
 sample.block=(x,y,z)=>{
  const t=chunks.get((x>>4)+','+(z>>4))
  load(t)
  return t?.changes?.get(y*256+16*(z&15)+(x&15))??t?.block?.(x,y,z)
 }
 sample.top=(x,z)=>{
  const t=chunks.get((x>>4)+','+(z>>4))
  load(t)
  return t?.heights?.[(z&15)*16+(x&15)]
 }
 return sample
}
function start(snapshot,log,command,api,port=18763){
 let host='127.0.0.1:'+port
 const token=crypto.randomBytes(24).toString('hex')
 const root='/'+token+'/'
 const page=fs.readFileSync(__dirname+'/atlas.html','utf8')
  .replace('<!-- lookout panels -->',()=>fs.readFileSync(__dirname+'/panels.html','utf8'))
  .replace('/* lookout controls */',()=>fs.readFileSync(__dirname+'/panels.js','utf8'))
 const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  // Android browser launches may mark top-level navigation as cross-site.
  // Only the exact private page can be opened this way, never its JSON feed.
  if(req.url===root+'api'&&api){
   res.setHeader('Content-Type','application/json')
   if(req.method!=='POST'||req.headers.host!==host||req.headers.origin!=='http://'+host||
      req.headers['x-lookout']!=='dashboard'||req.headers['content-type']!=='application/json'||
      !(Number(req.headers['content-length'])<=32768)){
    res.writeHead(403);return res.end('{}')
   }
   let body=''
   req.on('data',b=>{body+=b})
   req.on('end',()=>{
    try{
     const {op,args}=JSON.parse(body)
     res.end(JSON.stringify(api(op,args)))
    }catch{res.writeHead(400);res.end('{"error":"Invalid request"}')}
   })
   return
  }
  if(req.url===root+'walk'&&req.method==='POST'){
   res.setHeader('Content-Type','application/json')
   if(!command||req.headers.host!==host||req.headers.origin!=='http://'+host||
      req.headers['content-type']!=='application/json'||req.headers['x-lookout']!=='walk'||
      !(Number(req.headers['content-length'])<=512)){
    res.writeHead(403);return res.end('{}')
   }
   let body=''
   req.on('data',b=>{body+=b})
   req.on('end',()=>{
    try{res.end(JSON.stringify(command(JSON.parse(body))))}
    catch{res.writeHead(400);res.end('{"message":"Invalid request"}')}
   })
   return
  }
  const pageOpen=req.url===root && (!req.headers['sec-fetch-dest']||req.headers['sec-fetch-dest']==='document')
  if(req.headers.host!==host||req.method!=='GET'||(!pageOpen&&req.headers['sec-fetch-site']==='cross-site')){
   res.writeHead(403);return res.end()
  }
  if(req.url===root){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(page)}
  if(req.url.startsWith(root+'live?')){
   try{
    const v=new URLSearchParams(req.url.split('?')[1]).get('v')
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify(snapshot(v)))
   }catch{res.writeHead(503);return res.end()}
  }
  res.writeHead(404);res.end()
 })
 server.on('error',()=>log('Browser map unavailable on port '+port,true))
 server.listen(port,'127.0.0.1',()=>{
  host='127.0.0.1:'+server.address().port
  fs.writeFileSync('private/map-url','http://'+host+root,{mode:0o600})
  process.on('exit',()=>fs.rmSync('private/map-url',{force:true}))
 })
 return server
}
module.exports={decode,track,start}
