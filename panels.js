let tab='live',summary={},cfg,toastTimer,editing,sketch=false,chart=null,playing=0,revision=0,beforeId
const types={enter:'Entered range',range_exit:'Left range',visibility_lost:'Visibility lost',disconnect:'Server-announced logout',observation_end:'Observation interrupted',zone_enter:'Zone entry',zone_exit:'Zone exit',bot_disconnect:'Bot disconnected',bot_reconnect:'Bot reconnected'}
const alertLabels={enabled:'Enable Discord',zone_enter:'Unauthorized entry',zone_exit:'Restricted exit',enter:'Entered range',bot_disconnect:'Bot disconnected',bot_reconnect:'Bot reconnected'}
const dimensions=['minecraft:overworld','minecraft:the_nether','minecraft:the_end']
const text=(id,v)=>{$(id).textContent=v}
function el(tag,t,cls){const n=document.createElement(tag);n.textContent=t;if(cls)n.className=cls;return n}
function opt(id,value,label){const n=el('option',label);n.value=value;$(id).append(n)}
function note(v){text('notice',v);$('notice').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').hidden=true,5500)}
async function api(op,args={}){
 const res=await fetch('api',{method:'POST',headers:{'Content-Type':'application/json','X-Lookout':'dashboard'},body:JSON.stringify({op,args})})
 if(!res.ok)throw Error('Request failed')
 return res.json()
}
function action(id,fn){$(id).onclick=async()=>{try{await fn()}catch{note('Could not complete that request. Check the fields and connection.')}}}
function duration(ms){
 if(ms==null)return 'unavailable'
 const s=Math.max(0,Math.floor(ms/1000))
 return (s>=3600?Math.floor(s/3600)+'h ':'')+(s>=60?Math.floor(s/60)%60+'m ':'')+s%60+'s'
}
function updateSummary(v){
 if(!v)return
 summary=v
 const s=v.stats
 const metrics=[['Detected',s.detected],['Active zones',s.enabledZones],['Unauthorized today',s.unauthorized],['Detections today',s.entries],['Bot uptime',duration(s.uptime*1000)],['Discord',s.discord]]
 $('metrics').replaceChildren(...metrics.map(([k,n])=>{const d=el('div','');d.append(el('small',k),el('b',n));return d}))
 if(tab==='zones')zoneCards()
}
function eventCard(e){
 const d=el('div','','entry')
 const coord=e.x==null?'Unavailable':[e.x,e.y,e.z].map(x=>x.toFixed(1)).join(', ')
 const time=new Date(e.at).toLocaleString()
 const title=[types[e.type],e.name,e.zone].filter(Boolean).join(' · ')
 d.append(el('b',title),el('small',time+' • '+(e.dimension||'—')),el('div',coord))
 if(e.uuid)d.append(el('small',e.uuid))
 if(e.auth)d.append(el('div',e.auth,e.auth==='Unauthorized'?'danger':''))
 if(e.duration!=null||e.type==='enter')d.append(el('div',(e.live?'In view ':'Duration ')+duration(e.duration)))
 if(e.state)d.append(el('small',e.state+' • attempts '+e.attempts))
 return d
}
function cards(id,rows,append=false){
 if(!append)$(id).replaceChildren()
 if(!rows.length&&!append)text(id,'No events in this selection.')
 for(const e of rows)$(id).append(eventCard(e))
}
function filters(){return {player:$('person').value.trim(),date:$('logDate').value,type:$('eventType').value}}
async function logs(append=false){
 const q=filters()
 if(append)q.before=beforeId
 const {rows}=await api('events',q)
 beforeId=rows.at(-1)?.id
 cards('results',rows,append);$('older').hidden=rows.length<100
}
function csvCell(v){
 const str=String(v??'')
 return '"'+(typeof v==='string'&&/^[=+@\-\t\r]/.test(str)?"'":'')+str.replaceAll('"','""')+'"'
}
async function download(fmt){
 const q={...filters(),export:true},parts=[],json=fmt==='json'
 const keys=['id','timestamp','type','name','uuid','x','y','z','dimension','zone','auth','duration','live','visit']
 parts.push(json?'[':keys.join(',')+'\r\n')
 let count=0
 while(true){
  const {rows}=await api('events',q)
  for(const r of rows){
   r.timestamp=new Date(r.at).toISOString()
   parts.push(json?(count?',':'')+JSON.stringify(r):keys.map(k=>csvCell(r[k])).join(',')+'\r\n')
   count++
  }
  if(rows.length<1000)break
  q.before=rows.at(-1).id
 }
 if(json)parts.push(']')
 const a=el('a','')
 a.href=URL.createObjectURL(new Blob(parts,{type:json?'application/json':'text/csv'}))
 a.download='lookout-'+Date.now()+'.'+fmt;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 note(count+' records exported.')
}
for(const [key,label] of Object.entries(types))opt('eventType',key,label)
for(const id of ['trackDim','zDim'])for(const dim of dimensions)opt(id,dim,dim.slice(10).replaceAll('_',' '))
for(const [key,label] of Object.entries(alertLabels)){
 const wrap=el('label','','tick'),box=el('input','')
 box.type='checkbox';box.id='opt_'+key;wrap.append(box,document.createTextNode(label));$('alertOptions').append(wrap)
}
async function configure(){
 const v=await api(tab==='alerts'?'alerts':'settings')
 cfg=v.cfg
 for(const key of Object.keys(alertLabels))$('opt_'+key).checked=cfg[key]
 for(const k of ['interval','days','cooldown'])$(k).value=cfg[k]
 if(v.rows)cards('deliveries',v.rows)
 text('disclosure','Lookout records visible Minecraft usernames, UUIDs, positions and zone crossings near this account. Positions are sampled every '+cfg.interval+'s and records are retained for up to '+cfg.days+' days. '+(cfg.enabled?'Selected events are sent to a Discord channel. ':'Discord delivery is off. ')+'Contact the SMP operator with questions or deletion requests.')
}
async function changeSettings(){
 if(!cfg)return
 const args={...cfg}
 if(tab==='alerts'){
  for(const key of Object.keys(alertLabels))args[key]=$('opt_'+key).checked
  args.cooldown=$('cooldown').valueAsNumber
 }else{
  for(const key of ['days','interval'])args[key]=$(key).valueAsNumber
  if(args.days<cfg.days&&!confirm('Permanently prune data older than '+args.days+' days?'))return
 }
 try{await api('configure',args);await configure();note('Settings saved')}
 catch{note('Check the limits. Discord delivery also requires a webhook saved in Termux.')}
}
action('search',()=>logs());action('older',()=>logs(true))
action('csv',()=>download('csv'));action('json',()=>download('json'))
action('reloadAlerts',configure);action('saveAlerts',changeSettings);action('saveSettings',changeSettings)
action('copyDisclosure',async()=>{await navigator.clipboard.writeText($('disclosure').textContent);note('Copied. Share this notice with SMP members.')})
action('deleteHistory',async()=>{
 if(prompt('Type DELETE to erase the selected local records.')!=='DELETE')return
 await api('clear',{target:$('erase').value,confirm:'DELETE'})
 chart=null;revision++;stopPlayback();activityKey='';$('zoneCards').dataset.key=''
 for(const k of ['results','deliveries','trails','timeline','zoneRecent'])$(k).replaceChildren()
 note('Selected records deleted.')
})
function zoneCards(){
 const root=$('zoneCards')
 const key=JSON.stringify([summary.zones,summary.recent])
 if(root.dataset.key===key)return
 root.dataset.key=key;root.replaceChildren()
 if(!summary.zones.length)text('zoneCards','No zones yet. Create one above.')
 for(const z of summary.zones){
  const node=el('div','','entry')
  node.style.borderLeft='4px solid '+z.color
  node.append(el('b',z.name+' · '+(z.enabled?'Active':'Disabled')),el('small',z.dimension+' • '+z.shape+' • '+(z.restricted?'Restricted':'Public')))
  node.append(el('div','Inside ('+z.occupants.length+'): '+(z.occupants.map(o=>o.name+' ('+o.auth+')').join(', ')||'None observed')))
  const row=el('div','','controls')
  for(const a of ['Edit',z.enabled?'Disable':'Enable','Delete']){
   const btn=el('button',a,a==='Delete'?'danger':'')
   btn.onclick=async()=>{
    if(a==='Edit')return editor(z)
    if(a==='Delete'&&!confirm('Delete '+z.name+'?'))return
    try{updateSummary(await api(a==='Delete'?'delete':'save',{...z,enabled:!z.enabled}));if(editing===z.id)cancelEdit();draw()}
    catch{note('Zone change failed.')}
   }
   row.append(btn)
  }
  node.append(row);root.append(node)
 }
 cards('zoneRecent',summary.recent)
}
function shapeHelp(){
 text('geometry',{rectangle:'Two opposite corners',circle:'Center, then a point on the rim',polygon:'Three to 64 corners in boundary order'}[$('zShape').value])
}
function editor(z={}){
 editing=z.id||0;sketch=false;$('zoneEditor').hidden=false
 $('zName').value=z.name||'';$('zColor').value=z.color||'#bafa85'
 $('zShape').value=z.shape||'rectangle';$('zClass').value=z.restricted===false?'public':'restricted'
 $('zDim').value=z.dimension||data.dimension||dimensions[0]
 $('minY').value=z.minY??'';$('maxY').value=z.maxY??''
 $('zPoints').value=(z.points||[]).map(p=>p.join(', ')).join('\n')
 $('zAllow').value=(z.allow||[]).join(', ')
 for(const [k,f] of [['zEnabled','enabled'],['zIn','notifyIn'],['zOut','notifyOut']])$(k).checked=z[f]??true
 shapeHelp();$('zoneEditor').scrollIntoView({block:'nearest'});draw()
}
function readZone(){
 const points=$('zPoints').value.trim().split(/\n|;/).filter(Boolean).map(s=>s.trim().split(/[,\s]+/).map(Number))
 return {id:editing,name:$('zName').value.trim(),color:$('zColor').value,dimension:$('zDim').value,
 shape:$('zShape').value,points,minY:$('minY').value===''?null:Number($('minY').value),maxY:$('maxY').value===''?null:Number($('maxY').value),
 restricted:$('zClass').value==='restricted',enabled:$('zEnabled').checked,notifyIn:$('zIn').checked,notifyOut:$('zOut').checked,
 allow:$('zAllow').value.trim().split(/[,\s]+/).filter(Boolean)}
}
function cancelEdit(){editing=undefined;sketch=false;$('zoneEditor').hidden=true;$('mapMode').hidden=true;draw()}
function sketchPoint(x,z){
 const v=readZone()
 if(v.shape!=='polygon'&&v.points.length>=2)v.points=[]
 if(v.points.length>=64)return
 v.points.push([+x.toFixed(1),+z.toFixed(1)])
 $('zPoints').value=v.points.map(p=>p.join(', ')).join('\n')
 text('mapMode','Drawing '+v.shape+' · '+v.points.length+' points. Tap here to return to the editor.')
 draw()
}
action('newZone',()=>editor());action('cancelZone',cancelEdit)
action('drawZone',()=>{
 if($('zDim').value!==data.dimension)return note('Draw in the live dimension or enter coordinates manually.')
 sketch=true;choosing=false;marking=false;focus=null;fitMode=false
 $('mapMode').hidden=false;text('mapMode','Tap the map to add points. Tap here to return to the editor.')
 $('mapMode').scrollIntoView({block:'start'})
})
$('mapMode').onclick=()=>{if(tab==='zones'){sketch=false;$('mapMode').hidden=true;$('zoneEditor').scrollIntoView()}}
$('zShape').onchange=()=>{shapeHelp();draw()}
$('zoneEditor').oninput=draw
$('zoneEditor').onsubmit=async e=>{
 e.preventDefault()
 try{updateSummary(await api('save',readZone()));cancelEdit();note('Zone saved.')}
 catch{note('Check the coordinates, Y bounds, whitelist and shape. Polygons must not cross themselves.')}
}
action('resetPoints',()=>{$('zPoints').value='';draw()})
action('undoPoint',()=>{$('zPoints').value=readZone().points.slice(0,-1).map(p=>p.join(', ')).join('\n');draw()})
function drawZones(X,Z){
 if(tab==='history')return
 const list=(summary.zones||[]).filter(v=>v.enabled&&v.id!==editing)
 if(editing!==undefined)list.push(readZone())
 for(const v of list){
  if(v.dimension!==data.dimension||!v.points.length||!v.points.every(p=>p.length===2&&p.every(Number.isFinite)))continue
  const [a,b]=v.points
  g.save();g.lineWidth=2;g.strokeStyle=v.color;g.fillStyle=v.restricted?'#ff414141':'#48e58438'
  g.beginPath()
  if(b&&v.shape==='circle')g.arc(X(a[0]),Z(a[1]),zoom*Math.hypot(a[0]-b[0],a[1]-b[1]),0,2*Math.PI)
  else if(b&&v.shape==='rectangle')g.rect(X(a[0]),Z(a[1]),X(b[0])-X(a[0]),Z(b[1])-Z(a[1]))
  else for(const p of v.points)g.lineTo(X(p[0]),Z(p[1]))
  g.closePath();g.fill();g.stroke()
  g.fillStyle=v.color;g.font='bold 13px system-ui';g.fillText(v.name||'New zone',X(a[0])+6,Z(a[1])-6)
  if(v.id===editing)for(const [x,z] of v.points)g.fillRect(X(x)-3,Z(z)-3,6,6)
  g.restore()
 }
}
function stopPlayback(){clearInterval(playing);playing=0;text('playback','Play')}
function seek(){
 if(!chart)return
 chart.time=Math.min(chart.end,chart.begin+Number($('scrub').value)*1000)
 text('clock',new Date(chart.time).toLocaleString())
 draw()
}
async function loadHistory(){
 const ticket=++revision
 stopPlayback();chart=null;$('trails').replaceChildren();text('samples','Loading observations…')
 const seconds=Number($('span').value),dimension=$('trackDim').value
 const q={seconds,dimension}
 if($('until').value)q.end=new Date($('until').value).getTime()
 const series=new Map()
 let total=0,res
 do{
  res=await api('movement',q)
  if(ticket!==revision)return
  q.end=res.end
  for(const r of res.rows){
   if(!series.has(r.uuid))series.set(r.uuid,{name:r.name,color:'hsl('+((series.size*137.508+80)%360)+' 85% 68%)',show:true,rows:[]})
   const rows=series.get(r.uuid).rows,last=rows.at(-1)
   if(last?.visit===r.visit)r.visit=last.visit
   rows.push({at:r.at,x:r.x,z:r.z,visit:r.visit,gap:r.gap})
   q.at=r.at;q.id=r.id;total++
  }
  text('samples',total+' observations')
 }while(res.more)
 chart={series,dimension,begin:res.begin,end:res.end}
 for(const p of series.values()){
  const l=el('label','','tick'),box=el('input','')
  l.style.borderColor=p.color;box.type='checkbox';box.checked=true
  box.onchange=()=>{p.show=box.checked;draw()}
  l.append(box,document.createTextNode(p.name+' · '+p.rows.length));$('trails').append(l)
 }
 $('scrub').max=seconds;$('scrub').value=seconds
 focus=null
 if(total){
  let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity
  for(const p of series.values())for(const r of p.rows){
   xmin=Math.min(xmin,r.x);xmax=Math.max(xmax,r.x);zmin=Math.min(zmin,r.z);zmax=Math.max(zmax,r.z)
  }
  cx=(xmin+xmax)/2;cz=(zmin+zmax)/2;fitMode=false
  zoom=clampZoom(Math.min(cv.clientWidth/(xmax-xmin+12),cv.clientHeight/(zmax-zmin+12)))
 }
 seek()
}
function drawHistory(X,Z){
 if(!chart)return
 g.save()
 g.fillStyle='#05111991';g.fillRect(0,0,cv.clientWidth,cv.clientHeight)
 let samples=0,available=0
 for(const p of chart.series.values()){
  if(!p.show)continue
  let prev
  g.strokeStyle=p.color;g.fillStyle=p.color;g.lineWidth=2;g.beginPath()
  for(const r of p.rows){
   if(r.at>chart.time)break
   const x=X(r.x),z=Z(r.z)
   if(prev&&prev.visit===r.visit&&r.at-prev.at<=r.gap*1000+1200){
    if(prev.x===r.x&&prev.z===r.z){prev=r;samples++;continue}
    g.lineTo(x,z)
   }
   else g.moveTo(x,z)
   g.fillRect(x-1.5,z-1.5,3,3);prev=r;samples++
  }
  g.stroke()
  if(prev&&chart.time-prev.at<1000){
   available++
   g.fillRect(X(prev.x)-4,Z(prev.z)-4,8,8)
   g.fillText(p.name,X(prev.x)+6,Z(prev.z)-8)
  }
 }
 g.restore()
 text('samples',samples+' recorded samples shown • '+available+' positions at this second'+(available?'':' • position unavailable'))
}
$('scrub').oninput=seek
$('playback').onclick=()=>{
 if(playing)return stopPlayback()
 if(!chart)return
 if(+$('scrub').value>=+$('scrub').max)$('scrub').value=0
 let last=performance.now(),cursor=+$('scrub').value
 text('playback','Pause')
 playing=setInterval(()=>{
  const now=performance.now()
  cursor+=(now-last)*Number($('speed').value)/1000;last=now
  if(Math.floor(cursor)!==+$('scrub').value){$('scrub').value=Math.floor(cursor);seek()}
  if(cursor>=+$('scrub').max)stopPlayback()
 },200)
}
$('scrub').onpointerdown=stopPlayback
action('loadHistory',loadHistory)
$('span').onchange=$('trackDim').onchange=()=>loadHistory().catch(()=>note('History unavailable.'))
async function switchPage(next){
 if(tab==='history'&&next!=='history'){stopPlayback();revision++;chart=null;fit()}
 if(tab==='zones'&&next!=='zones')cancelEdit()
 tab=next;document.body.dataset.page=tab
 for(const b of $('tabs').children)b.classList.toggle('on',b.dataset.page===tab)
 for(const k of ['logs','zones','history','settings','alerts'])$(k).hidden=k!==tab
 $('feed').hidden=tab!=='live'
 $('mapFrame').hidden=!['live','history','zones'].includes(tab)
 $('mapMode').hidden=tab!=='history'
 choosing=false;marking=false;drag=null
 if(tab==='history'){
  text('mapMode','HISTORICAL • sampled positions only. No live players or walking controls.')
  $('trackDim').value=data.dimension||dimensions[0];focus=null;draw()
  await loadHistory()
 }else if(tab==='logs')await logs()
 else if(tab==='alerts'||tab==='settings')await configure()
 else{updateSummary(await api('summary'));draw()}
}
for(const b of $('tabs').children)b.onclick=()=>switchPage(b.dataset.page).catch(()=>note('Could not load this section.'))
