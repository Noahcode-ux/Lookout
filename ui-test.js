'use strict'
const fs=require('fs'),assert=require('node:assert/strict'),{once}=require('events')
const {JSDOM,VirtualConsole}=require('./private/ui-test/node_modules/jsdom')
const dir=fs.mkdtempSync(require('os').tmpdir()+'/lookout-ui-')
process.chdir(dir)
fs.mkdirSync('private',{mode:0o700})
const m=require('./lookout').open()
const dimension='minecraft:overworld',nearby=[{name:'Alex',uuid:require('crypto').randomUUID(),x:1,y:64,z:1,distance:1.4}]
m.observe(nearby,dimension)
const server=require('./atlas').start(()=>({status:'Connected',xyz:'0 64 0',username:'Tester',dimension,nearby,radius:64,version:'1',tiles:[],keys:[],lookout:m.dashboard()}),()=>{},null,m.query,0)
let w
async function test(){
 await once(server,'listening')
 const url=fs.readFileSync('private/map-url','utf8')
 assert.equal((await fetch(url+'api',{method:'POST'})).status,403)
 const html=await (await fetch(url)).text()
 const errors=[]
 const vc=new VirtualConsole().on('jsdomError',e=>errors.push(e.message))
 w=new JSDOM(html,{url,virtualConsole:vc,runScripts:'dangerously',pretendToBeVisual:true,beforeParse(win){
  win.fetch=(p,opts={})=>fetch(new URL(p,url),{...opts,headers:{...opts.headers,Origin:new URL(url).origin}})
  win.HTMLElement.prototype.scrollIntoView=()=>{}
  Object.defineProperties(win.HTMLCanvasElement.prototype,{clientWidth:{value:370},clientHeight:{value:440}})
  win.HTMLCanvasElement.prototype.getContext=()=>new Proxy({measureText:()=>({width:18})},{get:(o,k)=>o[k]||(()=>{})})
 }}).window
 const $=id=>w.document.getElementById(id)
 for(let i=0;i<50&&!$('signal').textContent.includes('LIVE');i++)await new Promise(r=>setTimeout(r,30))
 assert.deepEqual(errors,[])
 assert.match($('signal').textContent,/LIVE/)
 const tab=async name=>{await w.document.querySelector('#tabs [data-page="'+name+'"]').onclick();assert.equal(w.document.body.dataset.page,name)}
 await tab('logs');assert.match($('results').textContent,/Alex/)
 await tab('zones');await $('newZone').onclick()
 $('zName').value='Vault';$('zPoints').value='0,0\n2,2'
 await $('zoneEditor').onsubmit({preventDefault(){}})
 assert.equal(m.dashboard().zones[0].occupants.length,1)
 await tab('history');assert.match($('trails').textContent,/Alex/)
 $('scrub').value=1;$('scrub').oninput()
 $('playback').onclick();$('playback').onclick()
 await tab('settings');assert.equal($('days').value,'7')
 await tab('alerts');assert(!$('opt_enabled').checked)
 await tab('live');$('more').onclick();$('less').onclick();$('fit').onclick()
 assert.deepEqual(errors,[])
 console.log('PASS dashboard routes, origin protection, map controls, zone, playback, alerts and settings')
}
test().catch(e=>{console.error(e.message,e.stack.split('\n').filter(l=>l.includes('ui-test.js')).at(-1));process.exitCode=1}).finally(()=>{
 w?.close();server.close();m.close();fs.rmSync(dir,{recursive:true,force:true})
})
