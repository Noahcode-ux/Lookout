'use strict'
function check(ok){if(!ok)throw Error('invalid')}
const finite=n=>Number.isFinite(n)&&Math.abs(n)<=30000000
function cross([x,z],[u,v],[a,b]){return (u-x)*(b-z)-(v-z)*(a-x)}
function edge(a,b,p){
 return Math.abs(cross(a,b,p))<1e-7&&p.every((v,i)=>v>=Math.min(a[i],b[i])&&v<=Math.max(a[i],b[i]))
}
function intersects(a,b,c,d){
 return edge(a,b,c)||edge(a,b,d)||edge(c,d,a)||edge(c,d,b)||
 (cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)
}
function zone(v){
 const {name,color,dimension,shape,points,minY=null,maxY=null,restricted,enabled,notifyIn,notifyOut,allow}=v
 check(typeof name==='string'&&name.trim()&&name.length<=48&&!/[\x00-\x1f<>]|https?:|webhooks/i.test(name))
 check(/^#[0-9a-f]{6}$/i.test(color)&&/^[a-z0-9_.-]+:[a-z0-9_./-]{1,80}$/.test(dimension))
 check([restricted,enabled,notifyIn,notifyOut].every(b=>typeof b==='boolean'))
 check([minY,maxY].every(y=>y===null||finite(y))&&(minY===null||maxY===null||minY<=maxY))
 check(Array.isArray(allow)&&allow.length<=256&&allow.every(s=>typeof s==='string'&&/^(?:\.?[a-z0-9_]{3,16}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(s)))
 check(Array.isArray(points)&&points.length<=64&&points.every(p=>Array.isArray(p)&&p.length===2&&p.every(finite)))
 check(['rectangle','circle','polygon'].includes(shape))
 if(shape==='polygon'){
  const n=points.length
  check(n>=3&&new Set(points.map(String)).size===n)
  let area=0
  for(let i=0;i<n;i++){
   const a=points[i],b=points[(i+1)%n]
   area+=a[0]*b[1]-a[1]*b[0]
   for(let j=i+2;j<n;j++)if(i||j!==n-1)check(!intersects(a,b,points[j],points[(j+1)%n]))
  }
  check(Math.abs(area)>1e-7)
 }else{
  check(points.length===2)
  const [a,b]=points
  check(shape==='circle'?String(a)!==String(b):a[0]!==b[0]&&a[1]!==b[1])
 }
 return {name:name.trim(),color,dimension,shape,points,minY,maxY,restricted,enabled,notifyIn,notifyOut,allow:[...new Set(allow.map(n=>n.toLowerCase()))]}
}
function inside(v,p){
 if(!v.enabled||v.dimension!==p.dimension||(v.minY!==null&&p.y<v.minY)||(v.maxY!==null&&p.y>v.maxY))return false
 const {x,z}=p,ps=v.points,[a,b]=ps
 if(v.shape==='circle')return Math.hypot(x-a[0],z-a[1])<=Math.hypot(b[0]-a[0],b[1]-a[1])
 if(v.shape==='rectangle')return (x-a[0])*(x-b[0])<=0&&(z-a[1])*(z-b[1])<=0
 let hit=false
 for(let i=0,j=ps.length-1;i<ps.length;j=i++){
  const a=ps[i],b=ps[j]
  if(edge(a,b,[x,z]))return true
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit
 }
 return hit
}
function authorization(v,p){
 if(!v.restricted)return 'Public'
 return v.allow.some(id=>id===p.uuid.toLowerCase()||id===(p.raw||p.name).toLowerCase())?'Authorized':'Unauthorized'
}
module.exports={check,zone,inside,authorization}
