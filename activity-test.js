const assert=require('assert/strict'),fs=require('fs')
const dir=fs.mkdtempSync(require('os').tmpdir()+'/activity-')
let t=0
const a=require('./activity')(()=>t,dir+'/events')
const p=[{name:'Alex',x:0,y:0,z:0},{name:'Blair',x:3,y:4,z:0}]
a.tick(p);t=4000;a.tick(p.reverse());assert.equal(a.view().pairs.length,0)
t=5000;a.tick(p);assert.equal(a.view().pairs.length,1)
p[1].y=12;t=6000;a.tick(p);assert.equal(a.view().pairs.length,0)
a.reset();assert.equal(a.view().events.length,5)
assert.equal(fs.statSync(dir+'/events').mode&511,384)
t+=86400001;a.tick([]);assert.equal(a.view().events.length,0)
fs.rmSync(dir,{recursive:true})
console.log('PASS proximity, timing, 3D separation, reset, expiry and permissions')
