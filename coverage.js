const fs=require('fs')
async function check(){
 const base=fs.readFileSync('private/map-url','utf8')
 let version='',s,tiles=new Set()
 for(let i=0;i<60;i++){
  s=await (await fetch(base+'live?v='+version)).json()
  for(const t of s.tiles||[])tiles.add(t[0]+','+t[1])
  version=s.version
  if(!s.pending)break
 }
 const coords=[...tiles].map(k=>k.split(',').map(Number))
 const size=i=>(Math.max(...coords.map(c=>c[i]))-Math.min(...coords.map(c=>c[i]))+1)*16
 console.log({status:s.status,distance:s.viewDistance,count:tiles.size,width:size(0),depth:size(1),errors:s.errors,pending:s.pending})
}
check().catch(()=>console.log('No map'))
