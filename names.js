// Local roster policy. Never change the login name or chat target.
function display(raw){
 if(typeof raw!=='string')return null
 const name=raw.startsWith('.')?raw.slice(1):raw
 return /^[a-zA-Z0-9_]{3,16}$/.test(name)?name:null
}
function history(e){
 if(e.text==='Observation interrupted • tracking reset')return e
 const match=/^(.+?)( entered view| left view| within 5 blocks for 5s| proximity ended after ~\d+s)$/.exec(e.text)
 if(!match)return null
 const names=match[1].split(' + ').map(v=>{
  const bed=v.endsWith(' [BE]')
  const n=display(bed?v.slice(0,-5):v)
  return n&&bed?n+' [BE]':n
 })
 if(names.some(n=>!n)||names.length>2)return null
 return {...e,text:names.join(' + ')+match[2]}
}
module.exports={display,history}
