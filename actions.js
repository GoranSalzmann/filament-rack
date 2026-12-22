'use strict';
/* ---------- actions ---------- */
const putS=(id,s,patch,msg)=>commit(msg,[['spools',id,{...s,...patch}]]);
async function finish(id,keep){const s=S.spools.get(id),c=C(),back=s.format==='refill'?s.mounted:keep;
  const list=[['spools',id,{...s,left:0,state:'empty',mounted:false,log:logged(s,`Used up with ${g(s.left)} recorded as left`)}]];
  if(back)list.push(['config','main',{...c,cores:c.cores+1}]);
  if(await commit(`Number ${s.code} used up${back?', one more empty spool':''}`,list))shut()}
// Deleting a mounted refill frees the reusable spool it was on.
function dropSpools(ids){const n=ids.filter(id=>S.spools.get(id)?.mounted).length,c=C();
  return[...ids.map(id=>['spools',id,null]),...(n?[['config','main',{...c,cores:c.cores+n}]]:[])]}
const backup=()=>JSON.stringify({app:'filament-rack',version:1,saved:new Date().toISOString(),...Object.fromEntries(Object.entries(S).map(([k,m])=>[k,Object.fromEntries(m)]))});
const exportRows=()=>[...S.spools.values()].sort((a,b)=>a.code-b.code).map(s=>{const f=fil(s);return{Number:s.code,Brand:f.brand,Material:f.material,Colour:f.name,Finish:f.finish,Type:s.format==='refill'?'Refill':'Spool',Condition:{sealed:'Sealed',open:'Opened',empty:'Used up'}[s.state],'Grams left':Math.round(s.left),'Grams when full':s.net,Location:locOf(s)?.name||'No shelf',Bought:s.bought,Opened:s.opened,Dried:s.dried,Price:s.price??'',Note:s.note}});
const csv=()=>{const r=exportRows(),k=Object.keys(r[0]||{Number:''}),q=v=>{v=String(v);if(/^[=+\-@\t]/.test(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'};return[k.map(q),...r.map(x=>k.map(c=>q(x[c])))].map(x=>x.join(',')).join('\r\n')};
async function copy(t,ok){try{await navigator.clipboard.writeText(t);toast(ok)}catch{toast('Copying was blocked by the browser.')}}
async function save(filename,data){try{await dl.save({filename,data});toast('Saved '+filename)}catch{toast('The file was not saved.')}}
const move=(ids,loc)=>{const n=C().locs.find(l=>l.id===loc)?.name||'no shelf';return commit(`${ids.length>1?many(ids.length,'spool'):'Number '+S.spools.get(ids[0]).code} moved to ${n}`,ids.map(id=>{const s=S.spools.get(id);return['spools',id,{...s,loc,log:logged(s,'Moved to '+n)}]}))};
const setF=(id,patch,msg)=>commit(msg,[['filaments',id,{...S.filaments.get(id),...patch}]]);

const A={undo,close:shut,setup:e=>go('setup',e.id),
 add:(e,b)=>{const r=b.getBoundingClientRect();go('add',{id:e.id},{x:r.left+r.width/2,y:r.top+r.height/2})},
 start:e=>{const[n,h]=START[e.id];go('add',{hex:h,name:n,finish:ITEM.get('start'+e.id)?.look.finish,shell:ITEM.get('start'+e.id)?.look.shell},{takes:'start'+e.id})},
 variant:e=>go('add',{from:e.id}),editf:e=>go('editf',e.id),edits:e=>go('edits',e.id),
 open:e=>go('spool',e.id),fila:(e,b)=>go('fila',e.id,{key:b.dataset.key0}),
 flip:e=>{const l=[...new Set([...$$('#view [data-key]').map(x=>x.dataset.key).filter(k=>S.spools.has(k))])];if(l.length<2)return;const i=l.indexOf(cur.arg),n=+e.n;tick();go('spool',l[(i+n+l.length)%l.length],{dir:n})},
 weigh:()=>{weigh=!weigh;setUsed(0,true);$('#fm-use').hidden=weigh;$('#pull').hidden=weigh;$('#fm-weigh').hidden=$('#lcd').hidden=!weigh;$('#w-sw').textContent=weigh?'Log grams instead':'Weigh it instead';room?.weigh(weigh);room?.strand(weigh?null:$('#pull'));
   if(weigh){setTimeout(thunk,170);weighed();$('#w-g').focus({preventScroll:matchMedia('(min-width:861px)').matches})}else{$('#w-g').value='';refreshStage()}},
 qty:e=>{B.qty=Math.max(0,Math.min(50,+B.qty+ +e.n));$('#b-qty').value=B.qty;tick();syncB()},
 mv:async e=>{if((locOf(S.spools.get(e.id))?.id||'')!==e.loc){tick();await move([e.id],e.loc)}},
 tok:e=>toggleTok(e.id),arr:e=>{F.arr=e.id;try{localStorage.rackArrange=F.arr}catch{}swish();render()},clear:()=>{F.q=$('#s-q').value='';render()},
 select:()=>{selecting=!selecting;sel.clear();render()},pick:e=>{sel.has(e.id)?sel.delete(e.id):sel.add(e.id);tick();render()},all:()=>{rows().forEach(([id])=>sel.add(id));render()},
 bdry:()=>commit(`${many(sel.size,'spool')} dried today`,[...sel].map(id=>{const s=S.spools.get(id);return['spools',id,{...s,dried:ymd(),log:logged(s,'Dried')}]})),
 bdel:()=>commit(`Deleted ${many(sel.size,'spool')}`,dropSpools([...sel])),
 want:async e=>{const f=S.filaments.get(e.id);if(await setF(e.id,{want:!f.want},f.want?`${full(f)} taken off the list`:`${full(f)} added to shopping`))again()},
 order:async e=>{const f=S.filaments.get(e.id),q=buyQty(e.id,f);if(await setF(e.id,{ordered:q},`${q} × ${full(f)} ordered`))shut()},
 orderall:()=>{const l=buyList();commit(`${many(l.length,'filament')} marked ordered`,l.map(([id,f])=>['filaments',id,{...f,ordered:buyQty(id,f)}]))},
 unorder:async e=>{if(await setF(e.id,{ordered:0},`Order cancelled for ${full(S.filaments.get(e.id))}`))shut()},
 arrived:e=>go('add',{id:e.id,qty:S.filaments.get(e.id).ordered}),
 core:e=>{const c=C(),n=Math.max(0,c.cores+Number(e.n));commit(`${many(n,'empty spool')} ready`,[['config','main',{...c,cores:n}]])},
 copybuy:()=>copy(buyList().map(([id,f])=>`${buyQty(id,f)} × ${full(f)}${f.finish?', '+f.finish:''}, ${f.dia} mm, ${g(f.net)}`).join('\n'),'Shopping list copied'),
 opened:e=>{const s=S.spools.get(e.id);swish();putS(e.id,s,{state:'open',opened:ymd(),log:logged(s,'Opened')},`Number ${s.code} opened`)},
 dried:e=>{const s=S.spools.get(e.id);putS(e.id,s,{dried:ymd(),log:logged(s,'Dried')},`Number ${s.code} dried today`)},
 mount:e=>{const s=S.spools.get(e.id),c=C();if(!c.cores)return;if($('#w-t'))$('#w-t').value=c.coreTare??'';thunk();commit(`Number ${s.code} is on a reusable spool`,[['spools',e.id,{...s,mounted:true,state:'open',opened:s.opened||ymd(),tare:c.coreTare,log:logged(s,'Put on a reusable spool')}],['config','main',{...c,cores:c.cores-1}]])},
 finkeep:e=>finish(e.id,true),finbin:e=>finish(e.id,false),
 dup:async e=>{const s=S.spools.get(e.id),code=nextCode(),id=rid();if(await commit(`Added number ${code}, a full one like ${s.code}`,[['spools',id,{...s,code,left:s.net,state:'sealed',mounted:false,tare:s.format==='refill'?null:s.tare,bought:ymd(),opened:'',dried:'',note:'',made:Date.now(),log:[{t:Date.now(),text:`Added with ${g(s.net)}`}]}]])){await settled([id]);render();go('spool',id,{dir:1})}},
 dels:async e=>{const s=S.spools.get(e.id);if(await commit(`Deleted number ${s.code}`,dropSpools([e.id])))shut()},
 delf:async e=>{const f=S.filaments.get(e.id);if(await commit(`Deleted ${full(f)}`,[...dropSpools([...S.spools].filter(([,s])=>s.fid===e.id).map(([id])=>id)),['filaments',e.id,null]]))shut()},
 addloc:()=>{$('#locs').insertAdjacentHTML('beforeend',locRow({id:rid(),name:'',kind:'shelf'}));$('#locs').lastElementChild.querySelector('input').focus()},
 rmloc:(e,b)=>b.closest('.loc').remove(),
 savejson:()=>save(`filament-rack-${ymd()}.json`,backup()),savecsv:()=>save(`filament-rack-${ymd()}.csv`,csv()),copyjson:()=>copy(backup(),'Backup copied. Paste it somewhere safe.'),
 slice:()=>$('#slice').click(),take:e=>{const p=job.parts[e.n];go('spool',e.id,{used:p.g,note:job.name,part:p})},show:e=>{const p=job.parts[e.n];F.q=[Math.ceil(p.g)+'g',mats(p.type)].filter(Boolean).join(' ').toLowerCase();$('#s-q').value=F.q;F.arr='left';render()},nojob:()=>{job=null;render()},
 demo:()=>sample(true),undemo:()=>sample(false)};
const again=()=>{const c=cur;if(c)setTimeout(()=>cur===c&&go(c.mode,c.arg,{key:c.key}),30)};
let justDragged=false;
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(justDragged){justDragged=false;e.preventDefault();return}if(b&&!b.disabled)A[b.dataset.a]?.(b.dataset,b)});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='b-loc'&&t.value!=='-'&&sel.size){$('#bulk')._h=null;move([...sel],t.value)}if(t.id==='slice'&&t.files[0]){readSlice(t.files[0]);t.value=''}if(t.id==='c-snd'){mute=!t.checked;try{localStorage.rackMute=mute?'1':'0'}catch{}tick()}});
$('#s-q').addEventListener('input',e=>{F.q=e.target.value;render()});
$('#s-q').addEventListener('keydown',e=>{if(e.key==='Escape'){A.clear()}if(e.key==='Enter'){const l=rows(),b=parse(F.q).need?bestOf(l):l[0]?.[0];if(view==='rack'&&F.q&&b)go('spool',b)}});

const FORMS={'fm-add':submitAdd,
 'fm-editf':async()=>{const id=cur.arg,f=normF({...S.filaments.get(id),...B.f});if(!B.f.name.trim()){oops('Give the colour a name first.');return}if(twin(f,id)){oops('Another swatch already has this brand, material, colour and finish.');return}if(await commit(`Saved ${full(f)}`,[['filaments',id,f]]))shut()},
 'fm-use':async()=>{const id=cur.arg,s=S.spools.get(id),u=num(V('u-g'),0),n=V('u-note');if(!u)return;used=0;
   if(await putS(id,s,{left:Math.max(0,s.left-u),state:'open',opened:s.opened||ymd(),log:logged(s,`Used ${g(u)}${n?' for '+n:''}`)},`Logged ${g(u)} from number ${s.code}`)){thunk();if($('#u-g')){$('#u-g').value=$('#u-note').value='';$('#u-hint').textContent='';$('#u-go').disabled=true}
     if(job&&cur?.o?.part){job.parts=job.parts.filter(p=>p!==cur.o.part);cur.o.part=null;if(!job.parts.length)job=null;changed()}}else setUsed(u,true)},
 'fm-weigh':async()=>{const id=cur.arg,s=S.spools.get(id),t=num(V('w-t')),r=num(V('w-g')),f=fil(s);if(r==null){$('#u-hint').textContent='Type what the scale shows.';$('#w-g').focus();return}if(t==null){$('#u-hint').textContent='Enter the weight of the empty spool too.';return}const l=r-t;if(l<0){$('#u-hint').textContent='That is lighter than the empty spool. Check both numbers.';return}
   const list=[['spools',id,{...s,left:l,net:Math.max(s.net,l),tare:t,state:l<s.net?'open':s.state,opened:s.opened||(l<s.net?ymd():''),log:logged(s,`Weighed, ${g(l)} left`)}]];
   if(s.format==='spool'&&f.tare==null&&S.filaments.has(s.fid))list.push(['filaments',s.fid,{...f,tare:t}]);
   if(s.mounted&&C().coreTare==null)list.push(['config','main',{...C(),coreTare:t}]);
   if(await commit(`Number ${s.code} has ${g(l)} left`,list)){thunk();if(weigh)A.weigh()}},
 'fm-edits':async()=>{const id=cur.arg,s=S.spools.get(id),n=normS({...s,...Object.fromEntries(['fid','code','left','net','format','state','tare','bought','opened','dried','price','note'].map(k=>[k,V('e-'+k)]))});
   if([...S.spools].some(([i,x])=>i!==id&&x.code===n.code)){oops(`Number ${n.code} is already on another spool.`);return}
   if(n.left>n.net){oops('Grams left is more than a full one holds.');return}
   if(n.state==='empty')n.left=0;if(n.format==='spool'||n.state==='empty')n.mounted=false;
   const list=[['spools',id,{...n,log:n.left!==s.left?logged(s,`Set to ${g(n.left)}`):s.log}]];if(s.mounted&&!n.mounted)list.push(['config','main',{...C(),cores:C().cores+1}]);
   if(await commit(`Saved number ${n.code}`,list))shut()},
 'fm-setup':async()=>{const locs=$$('#locs .loc').map(r=>{const[n,c]=r.querySelectorAll('input');return{id:r.dataset.lid,name:n.value.trim(),kind:r.querySelector('select').value,cap:num(c.value)}}).filter(l=>l.name);
   if(await commit('Shelves saved',[['config','main',{...C(),locs,cur:V('c-cur')||'$',coreTare:num(V('c-tare'))}]]))shut()},
 'fm-restore':async()=>{const err=$('#fm-restore .err'),file=$('#x-file').files[0],t=file?await file.text():V('x-text');let d;
   try{d=JSON.parse(t);if(d.app!=='filament-rack')throw 0}catch{err.textContent=t?'That is not a Filament rack backup.':'Choose a backup file or paste one first.';return}
   const list=[];for(const c of['filaments','spools','config'])for(const[id,x]of Object.entries(d[c]||{}))if(/^[\w-]{1,60}$/.test(id)&&x&&typeof x==='object'&&(c!=='config'||id==='main'))list.push([c,id,NORM[c](x)]);
   if(!list.length){err.textContent='That backup is empty.';return}
   if(await commit(`Restored ${many(list.filter(x=>x[0]==='spools').length,'spool')}`,list))shut()}};
let busy=false;
document.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;busy=true;const b=e.target.querySelector('.go,.b:not([type])');try{if(b)b.disabled=true;await FORMS[e.target.id]?.()}finally{busy=false;if(b&&b.id!=='u-go')b.disabled=false}});

/* ---------- a sliced file tells us what the print needs ---------- */
let job=null;
const mats=t=>{t=(t||'').toUpperCase();return[...new Set([...S.filaments.values()].map(f=>f.material))].find(m=>m.toUpperCase()===t||t&&m.toUpperCase().includes(`(${t})`))||''};
const far=(a,b)=>Math.hypot(...[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)-parseInt(b.slice(i,i+2),16)));
function bestFor(p){const m=mats(p.type);return live().filter(([,s])=>s.left>=p.g&&(!p.type||fil(s).material===m)).sort(([,a],[,b])=>(p.hex?Math.round(far(fil(a).hex,p.hex)/60)-Math.round(far(fil(b).hex,p.hex)/60):0)||(a.state==='sealed')-(b.state==='sealed')||a.left-b.left)[0]}
function readText(t){const last=re=>{let m,r;while(m=re.exec(t))r=m[1];return r?.trim()},nums=x=>x?x.split(/[,;]\s*/).map(Number):[];
  const ty=last(/filament_type\s*=\s*(.+)/g)?.split(/[;,]/)||[],co=last(/filament_colou?r\s*=\s*(.+)/g)?.split(/[;,]/)||[];
  let w=nums(last(/filament used \[g\]\s*=\s*([\d., ;]+)/g)||last(/total filament weight \[g\]\s*:\s*([\d., ]+)/g));
  if(!w.some(x=>x>0)){const m=last(/Filament used:\s*([\d.,m ]+)m/g);if(m)w=m.split(',').map(x=>parseFloat(x)*Math.PI*.875**2*1.24)}
  return w.map((g,i)=>({g:Math.round(g*10)/10,type:(ty[i]||ty[0]||'').replace(/"/g,'').trim(),hex:hx((co[i]||'').replace(/"/g,'').trim().slice(0,7),'')})).filter(p=>p.g>0)}
async function unzip(file,want){const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);let e=b.length-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)return null;
  let p=v.getUint32(e+16,true),n=v.getUint16(e+10,true),hit=null;while(n--){const nl=v.getUint16(p+28,true),name=new TextDecoder().decode(b.subarray(p+46,p+46+nl)),x={name,m:v.getUint16(p+10,true),c:v.getUint32(p+20,true),o:v.getUint32(p+42,true)};if(want.test(name)&&!hit)hit=x;p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true)}
  if(!hit)return null;const o=hit.o+30+v.getUint16(hit.o+26,true)+v.getUint16(hit.o+28,true),d=b.subarray(o,o+hit.c);return hit.m?new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text():new TextDecoder().decode(d)}
async function readSlice(file){
  if(!S.filaments.size){toast('Add a spool first, then a sliced file can find it.');return}
  let parts=[];try{
    if(/\.3mf$/i.test(file.name)){const x=await unzip(file,/slice_info\.config$/);if(x)parts=[...x.matchAll(/<filament\b[^>]*>/g)].map(([t])=>{const a=k=>t.match(new RegExp(`\\b${k}="([^"]*)"`))?.[1]||'';return{g:Number(a('used_g'))||0,type:a('type'),hex:hx(a('color').slice(0,7),'')}}).filter(p=>p.g>0);
      if(!parts.length){const y=await unzip(file,/\.gcode$/);if(y)parts=readText(y)}}
    else parts=readText(await file.slice(0,3e5).text()+'\n'+(file.size>3e5?await file.slice(Math.max(3e5,file.size-6e5)).text():''))}catch(e){console.warn(e)}
  if(!parts.length){toast('That file does not say how much filament it uses. Slice it first, then export the G-code.');return}
  job={name:file.name.replace(/(\.gcode)?\.\w+$/i,'').slice(0,60),parts:parts.slice(0,16)};if(cur)shut();if(view!=='rack')location.hash='rack';thunk();render();scrollTo({top:0})}
function renderJob(){put($('#job'),view==='rack'&&job?job.parts.map((p,n)=>{const b=bestFor(p),m=[esc(p.type)].filter(Boolean).join('');return`<div class="job"><p><b>${esc(job.name)}</b> needs ${g(Math.ceil(p.g))}${m?' of '+m:''}. ${b?`Use number ${b[1].code}, ${esc(fil(b[1]).name)}, with ${g(b[1].left)} left.`:`No ${m||'single'} spool has that much left.`}</p>${b?`<button data-a="take" data-id="${esc(b[0])}" data-n="${n}">Take number ${b[1].code}</button><button class="x" data-a="show" data-n="${n}">Show all that fit</button>`:''}${n?'':'<button class="x" data-a="nojob">Dismiss</button>'}</div>`}).join(''):'')}
const hasFile=e=>[...e.dataTransfer?.types||[]].includes('Files');
addEventListener('dragenter',e=>{if(hasFile(e)){e.preventDefault();$('#drop').hidden=false}});
addEventListener('dragover',e=>{if(hasFile(e))e.preventDefault()});
addEventListener('dragleave',e=>{if(!e.relatedTarget)$('#drop').hidden=true});
addEventListener('drop',e=>{if(!hasFile(e))return;e.preventDefault();$('#drop').hidden=true;const f=e.dataTransfer.files[0];if(f)readSlice(f)});

/* ---------- carry a spool to another shelf ---------- */
let grab=null;
const shelfAt=(x,y)=>document.elementsFromPoint(x,y).map(e=>e.closest?.('.shelf[data-loc]')).find(Boolean);
document.addEventListener('pointerover',e=>{const b=e.target.closest?.('.sp');if(b&&e.pointerType==='mouse')room?.hover(b.querySelector('[data-key]')?.dataset.key,true)});
document.addEventListener('pointerout',e=>{const b=e.target.closest?.('.sp');if(b&&!b.contains(e.relatedTarget))room?.hover(b.querySelector('[data-key]')?.dataset.key,false)});
document.addEventListener('focusin',e=>{const k=e.target.matches?.('.sp:focus-visible')&&e.target.querySelector('[data-key]')?.dataset.key;if(k)room?.hover(k,true)});
document.addEventListener('focusout',e=>{if(e.target.matches?.('.sp'))room?.hover(e.target.querySelector('[data-key]')?.dataset.key,false)});
document.addEventListener('pointerdown',e=>{justDragged=false;const b=e.target.closest?.('.sp[data-a=open]');if(!b||e.button||F.arr!=='shelf'||view!=='rack'||$('#stage').open)return;
  grab={id:b.dataset.id,b,x:e.clientX,y:e.clientY,on:false,touch:e.pointerType!=='mouse'};if(grab.touch)grab.t=setTimeout(()=>lift(),330)});
function lift(){if(!grab)return;grab.on=true;grab.b.classList.add('away');root.style.cursor='grabbing';navigator.vibrate?.(12);tick();carry(grab.x,grab.y)}
function carry(x,y){grab.x=x;grab.y=y;room?.drag(grab.id,{x,y:y+scrollY});const s=shelfAt(x,y);$$('.shelf.over').forEach(o=>o!==s&&o.classList.remove('over'));if(s&&s!==grab.b.closest('.shelf'))s.classList.add('over')}
document.addEventListener('pointermove',e=>{if(!grab)return;const d=Math.hypot(e.clientX-grab.x,e.clientY-grab.y);if(!grab.on){if(d>7){if(grab.touch){clearTimeout(grab.t);grab=null}else{lift();edge()}}return}carry(e.clientX,e.clientY)});
function edge(){if(!grab?.on)return;const v=grab.y<90?(grab.y-90)/6:grab.y>innerHeight-90?(grab.y-innerHeight+90)/6:0;if(v){scrollBy(0,v);carry(grab.x,grab.y)}requestAnimationFrame(edge)}
document.addEventListener('touchmove',e=>{if(grab?.on)e.preventDefault()},{passive:false});
document.addEventListener('contextmenu',e=>{if(grab)e.preventDefault()});
function letDrop(e){if(!grab)return;const G=grab;grab=null;clearTimeout(G.t);root.style.cursor='';if(!G.on)return;G.b.classList.remove('away');$$('.shelf.over').forEach(x=>x.classList.remove('over'));room?.drag(G.id,null);
  if(e.type==='pointerup'){justDragged=true;setTimeout(()=>justDragged=false,60);const s=shelfAt(e.clientX,e.clientY),sp=S.spools.get(G.id);if(s&&sp&&(locOf(sp)?.id||'')!==s.dataset.loc)move([G.id],s.dataset.loc).then(ok=>ok&&thunk())}}
document.addEventListener('pointerup',letDrop);document.addEventListener('pointercancel',letDrop);

document.addEventListener('keydown',e=>{const typing=e.target.matches('input:not([type=range],[type=checkbox]),textarea,select');
  if(typing)return;if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'){e.preventDefault();undo();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(cur){if(cur.mode==='spool'&&(e.key==='ArrowLeft'||e.key==='ArrowRight'))A.flip({n:e.key==='ArrowLeft'?-1:1});return}
  if(e.key==='/'&&!$('#top').hidden){e.preventDefault();$('#s-q').focus()}if(e.key==='n'&&ready()){e.preventDefault();go('add',{})}});
function route(){const h=location.hash.slice(1),v=VIEWS.includes(h)?h:'rack';if(v!==view){view=v;selecting=false;scrollTo(0,0)}render()}
addEventListener('hashchange',()=>{if(cur)shut();route()});
addEventListener('scroll',()=>room?.kick(),{passive:true});
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{room?.size();layout()},60)});
addEventListener('claude:export',e=>e.detail.setRows('#view',view==='rack'?exportRows():[...S.filaments].map(([id,f])=>({Brand:f.brand,Material:f.material,Colour:f.name,Finish:f.finish,'Grams in stock':Math.round(grams(stockOf(id))),'Remind below':f.min,Nozzle:f.nozzle,Bed:f.bed,'On order':f.ordered,Notes:f.notes}))));

/* ---------- a sample rack to play with, kept apart from the real one ---------- */
let real=null;
function sampleData(){const d=n=>ymd(new Date(Date.now()-n*864e5)),fs=new Map(),sp=new Map();let c=1;
  const add=(id,name,brand,material,hex,o={},...have)=>{const p=Object.fromEntries(['density','nozzle','bed','dryT','dryH','dryDays'].map((k,i)=>[k,MATS[material][i]]));fs.set(id,normF({...p,name,brand,material,hex,price:21.99,min:250,tare:210,stocked:true,made:1,...o}));
    for(const[left,loc,state='open',x={}]of have){const net=o.net||1000;sp.set('d'+c,normS({fid:id,code:c,left,net,loc,state,price:o.price||21.99,format:'spool',opened:state==='open'?d(12):'',bought:d(40),made:c,log:[{t:Date.now()-40*864e5,text:`Added with ${g(net)}`}],...x}));c++}};
  add('a','Signal red','Layerline','PLA','#d0202e',{},[620,'p'],[1000,'s','sealed']);add('b','Cobalt','Northbed','PLA','#1d5fd0',{finish:'Silk',shell:'Clear'},[840,'p']);add('c','Traffic orange','Layerline','PETG','#f27a1a',{shell:'White',price:24.5},[910,'p'],[130,'s']);
  add('d','Coal','Northbed','PLA','#1c1c1e',{finish:'Matte',shell:'White'},[455,'p'],[1000,'s','sealed',{format:'refill'}],[1000,'s','sealed',{format:'refill'}]);add('e','Chalk','Layerline','PLA','#f7f7f5',{finish:'Matte'},[720,'s']);add('f','Brass','Spoolworks','PLA','#c79a3b',{finish:'Silk',price:27},[560,'s']);
  add('h','Bottle glass','Spoolworks','PETG','#2f9e44',{finish:'Translucent',shell:'Clear',price:24.5},[770,'x']);add('i','Violet to cyan','Spoolworks','PLA','#7a3fb8',{hex2:'#17a9d6',finish:'Silk',price:29},[880,'s']);add('j','Slate','Northbed','PETG','#5b6670',{price:24.5},[400,'x','open',{format:'refill',mounted:true}]);
  add('k','Rubber black','Flexa','TPU','#26262a',{net:500,price:29.9},[310,'x']);add('l','Lemon','Layerline','PLA','#f6cf1c',{},[1000,'s','sealed',{format:'refill'}]);add('m','Blossom','Spoolworks','PLA','#ee7fae',{finish:'Glitter',shell:'White'},[690,'s']);add('n','Grey stone','Northbed','PLA','#a9adb0',{finish:'Marble',shell:'Cardboard'},[830,'s','open',{opened:d(90)}]);
  add('o','Nylon natural','Flexa','Nylon (PA)','#e6dfcf',{price:48},[520,'x']);add('q','Reef teal','Northbed','PLA','#138a8a',{shell:'Cardboard'},[90,'s']);add('r','Ember glow','Spoolworks','PLA','#b7f06a',{finish:'Glow',ordered:1});
  return{filaments:fs,spools:sp,config:new Map([['main',normC({cores:2,coreTare:180,cur:'$',locs:[{id:'p',name:'Printer feeder',kind:'printer',cap:4},{id:'x',name:'Dry box',kind:'dry',cap:6},{id:'s',name:'Long shelf',kind:'shelf'}]})]])}}
function sample(on){if(on){real={...S};Object.assign(S,sampleData());demo=true}else{demo=false;Object.assign(S,real);real=null;job=null}undoStack.length=0;F.q=$('#s-q').value='';F.arr='shelf';selecting=false;scrollTo(0,0);note();route()}

/* ---------- start ---------- */
let trouble='';
const note=t=>{if(t!=null)trouble=t;put($('#note'),demo?'<div>Sample rack. Try anything, nothing here is saved.<button data-a="undemo">Leave the sample</button></div>':trouble?`<div>${esc(trouble)}</div>`:'');$('#note').hidden=!demo&&!trouble;layout()};
let draft=null;
function restoreDraft(){if(!draft||!ready())return;const d=draft;draft=null;if(d.mode&&M[d.mode]){if(go(d.mode,d.arg,{B:d.B,key:d.key})&&d.vals)for(const[id,v]of d.vals){const e=document.getElementById(id);if(e&&!e.dataset.b){typeof v==='boolean'?e.checked=v:e.value=v}}if(d.used)setUsed(d.used,true)}}
async function start(saved){
  shade();try{F.arr=localStorage.rackArrange||'shelf'}catch{}if(saved?.F){F.q=saved.F.q||'';F.arr=saved.F.arr||F.arr;draft=saved.stage||null}$('#s-q').value=F.q;
  room||root.classList.add('flat');document.fonts?.ready.then(layout);new ResizeObserver(()=>layout()).observe($('#page'));
  route();if(saved?.demo)sample(true);restoreDraft();
  window.claude?.hot?.snapshot?.(()=>({F:{...F},demo,stage:cur?{mode:cur.mode,arg:cur.arg,key:cur.key,B,used,vals:$$('#stage input:not([type=file]),#stage select,#stage textarea').filter(e=>e.id&&!e.dataset.b).map(e=>[e.id,/checkbox|radio/.test(e.type)?e.checked:e.value])}:null}));
  const slow=setTimeout(()=>note("Your saved rack can't be reached yet. Still trying; anything shown may be out of date."),10000),has=!!window.claude?.use;
  if(has)claude.use('downloads').then(x=>dl=x,()=>{});
  try{db=has?await claude.use('db'):null}catch{}
  if(!window.claude){db=browserDb();local=!!db;
    dl={async save({filename,data}){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}}}
  if(!db){clearTimeout(slow);mem=true;note(window.claude?'Changes on this screen are not being saved. Open the page while signed in to Claude to keep them.':'Changes on this screen are not being saved, because this browser is blocking storage for this page.');render();restoreDraft();return}
  for(const c of['filaments','spools','config'])db.collection(c).onSnapshot(q=>{
    (demo?real:S)[c]=new Map(q.docs.map(d=>[d.id,NORM[c](d.data())]));
    if(!q.metadata.fromCache)got[c]=true;
    if(got.filaments&&got.spools&&got.config){clearTimeout(slow);note('')}
    if(!demo)changed();restoreDraft()
  },e=>{clearTimeout(slow);note(e?.code==='revoked'?'This page lost access to your saved rack. Reopen it to continue.':'Your saved rack could not be loaded. Reopen the page to try again.')});
}
const hot=window.claude?.hot;hot?.ready?hot.ready(start):start(hot?.data??{});
