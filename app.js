'use strict';
/* ---------- the room, light or dark ---------- */
const root=document.documentElement,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
let room=null;try{room=makeRoom($('#c'),{still:calm,onlost(){room=null;flat()}})}catch(e){console.warn(e)}
function flat(){root.classList.add('flat');$('#gl').hidden=true;render()}
const night=matchMedia('(prefers-color-scheme:dark)');
const shade=()=>room?.theme(root.dataset.theme?root.dataset.theme==='dark':night.matches);
new MutationObserver(shade).observe(root,{attributes:true,attributeFilter:['data-theme']});night.addEventListener('change',shade);

const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
// Near-black and near-white filaments get a grey ground, so the spool still stands out.
const ground=h=>{const l=lum(h);return l<.022?'#4b4c50':l>.74?'#b9babb':h};
const inkOn=h=>1.05/(lum(h)+.05)>=(lum(h)+.05)/.0575?'#ffffff':'#141414';
const lookOf=f=>({hex:f.hex,hex2:f.hex2,finish:f.finish,material:f.material,shell:f.shell});
const kindOf=s=>s.format==='spool'?'spool':s.mounted?'mounted':'refill';
const itemOf=(id,s,left=s.left)=>({key:id,kind:kindOf(s),look:lookOf(fil(s)),frac:left/s.net,sealed:s.state==='sealed'});

/* ---------- small sounds, only in answer to a touch ---------- */
let ac=null,mute=false;try{mute=localStorage.rackMute==='1'}catch{}
function noise(dur,freq,vol,q=2){if(mute)return;try{ac||=new AudioContext();if(ac.state==='suspended')ac.resume();const n=ac.sampleRate*dur|0,b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**3;
  const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=b;f.type='bandpass';f.frequency.value=freq;f.Q.value=q;g.gain.value=vol;s.connect(f).connect(g).connect(ac.destination);s.start()}catch{}}
const tick=()=>noise(.018,2600+Math.random()*500,.16),thunk=()=>noise(.14,170,.9,1.2),swish=()=>noise(.16,900,.07,.7);

/* ---------- finding things: one line of plain words ---------- */
const F={q:'',arr:'shelf'};
const FLAGS={low:['nearly empty','low'],dry:['to dry'],sealed:['sealed'],refill:['refills','refill'],used:['used up']};
function parse(q){
  let t=' '+q.toLowerCase().replace(/\s+/g,' ')+' ';const p={need:0,flags:[],mats:[],fams:[],text:[]};
  const take=w=>{const i=t.indexOf(' '+w+' ');if(i<0)return false;t=t.slice(0,i+1)+t.slice(i+w.length+2);return true};
  t=t.replace(/ (\d+(?:[.,]\d+)?) ?(kg|g|grams?) /,(_,n,u)=>{p.need=parseFloat(n.replace(',','.'))*(u==='kg'?1000:1);return' '});
  for(const[k,ws]of Object.entries(FLAGS))for(const w of ws)if(take(w)&&!p.flags.includes(k))p.flags.push(k);
  for(const m of[...new Set([...S.filaments.values()].map(f=>f.material))].sort((a,b)=>b.length-a.length))if(take(m.toLowerCase()))p.mats.push(m);
  for(const w of t.split(' ').filter(Boolean)){const c=FAM.find(x=>x.toLowerCase()===w.replace('gray','grey'));c?p.fams.push([c,w]):p.text.push(w)}
  return p}
const words=(f,...x)=>[full(f),f.finish,...x].join(' ').toLowerCase();
const fits=(f,p,t)=>(!p.mats.length||p.mats.includes(f.material))&&p.fams.every(([c,w])=>family(f.hex)===c||f.hex2&&family(f.hex2)===c||f.name.toLowerCase().includes(w))&&p.text.every(w=>t.includes(w));
function rows(){const p=parse(F.q);
  return[...S.spools].filter(([,s])=>{const f=fil(s),has=k=>p.flags.includes(k);
    if((s.state==='empty')!==has('used'))return false;
    if(has('low')&&!isLow(s)||has('dry')&&!dryDue(s)||has('refill')&&s.format!=='refill'||has('sealed')&&s.state!=='sealed')return false;
    return s.left>=p.need&&fits(f,p,words(f,'#'+s.code,s.code,locOf(s)?.name||'Unsorted',s.note,s.format))
  }).sort(([,a],[,b])=>(F.arr==='left'?a.left/a.net-b.left/b.net:0)||colorKey(fil(a))-colorKey(fil(b))||a.code-b.code)}
// Best to use: opened before sealed, then the one with the least left that still covers the job.
const bestOf=l=>[...l].sort(([,a],[,b])=>(a.state==='sealed')-(b.state==='sealed')||a.left-b.left)[0]?.[0];
const hasTok=w=>(' '+F.q.toLowerCase()+' ').includes(' '+w+' ');
function toggleTok(w){F.q=hasTok(w)?(' '+F.q+' ').replace(new RegExp(' '+w.replace(/[^\w ]/g,'\\$&')+' ','i'),' ').trim():(F.q.trim()+' '+w).trim();$('#s-q').value=F.q;render()}

/* ---------- views ---------- */
let view='rack',selecting=false,ITEM=new Map();const sel=new Set(),VIEWS=['rack','library','restock'];
const amt=(t,f,x='')=>`<span class="amt" style="--f:${Math.max(0,Math.min(1,f)).toFixed(3)}">${t}${x?` <i>${x}</i>`:''}</span>`;
const seat=(key,item)=>{ITEM.set(key,{...item,key});return`<span class="seat" data-key="${esc(key)}">${room?'':draw(item.look.hex,item.look.hex2,item.frac??1,item.kind==='refill'?'refill':'spool')}</span>`};
function tile([id,s],best){const f=fil(s),t=s.state==='sealed'?'sealed':dryDue(s)?'dry me':s.format==='refill'&&!s.mounted?'refill':'',away=s.state==='empty';
  return`<button class="sp" data-a="${selecting?'pick':'open'}" data-id="${esc(id)}" data-k="s${esc(id)}" aria-label="${esc(`Number ${s.code}, ${full(f)}, ${g(s.left)} left${t?', '+t:''}${best?', best fit':''}`)}" ${selecting?`aria-pressed="${sel.has(id)}"`:''}>${seat(id,{...itemOf(id,s),up:best||sel.has(id)})}${best?'<span class="best">Use this one</span>':''}<span class="tag"><b><em>${s.code}</em> ${esc(f.name)}</b>${amt(away?'Used up':g(s.left),s.left/s.net,t)}</span></button>`}
const shelf=(title,meta,tiles,o={})=>`<section class="shelf ${o.cls||''}" ${o.loc!=null?`data-loc="${esc(o.loc)}"`:''} data-kind="${o.kind||''}"><header><h2>${esc(title)}</h2><span>${meta}</span>${o.extra||''}</header><div class="line">${tiles||`<div style="grid-column:1/-1"><div class="none seat0">${o.none||''}</div><i></i></div>`}</div></section>`;

function vRack(){
  if(!S.spools.size&&!S.filaments.size)return vFirst();
  const l=rows(),p=parse(F.q),used=p.flags.includes('used'),best=p.need?bestOf(l):null,T=x=>x.map(r=>tile(r,r[0]===best)).join('');
  if(!l.length&&(F.q||F.arr!=='shelf'))return`<div class="lost"><h2>${p.need?`Nothing here has ${g(p.need)} left`:F.q?'Nothing on the rack matches':'The rack is empty'}</h2><p>${p.need?'No single spool covers it. Lower the amount, or plan a filament change during the print.':F.q?'Take a word out of the search, or clear it.':'Add a spool to fill it.'}</p>${F.q?'<button class="pill" data-a="clear">Clear the search</button>':''}</div>`;
  const sum=x=>`${many(x.length,'spool')}, ${g(grams(x))}`;
  if(F.arr==='colour')return FAM.map(c=>[c,l.filter(([,s])=>family(fil(s).hex)===c)]).filter(x=>x[1].length).map(([c,x])=>shelf(c,sum(x),T(x))).join('');
  if(F.arr==='material')return[...new Set(l.map(([,s])=>fil(s).material))].sort().map(m=>{const x=l.filter(([,s])=>fil(s).material===m);return shelf(m,sum(x),T(x))}).join('');
  if(F.arr==='left')return[['Nearly empty',-1,.15],['Less than half',.15,.5],['More than half',.5,.95],['Full',.95,9]].map(([t,a,b])=>[t,l.filter(([,s])=>s.left/s.net>a&&s.left/s.net<=b)]).filter(x=>x[1].length).map(([t,x])=>shelf(t,sum(x),T(x))).join('');
  const ord={printer:0,dry:1,shelf:2};
  return[...C().locs].sort((a,b)=>ord[a.kind]-ord[b.kind]).concat({id:'',name:C().locs.length?'Not on a shelf yet':'The rack',kind:''}).map(o=>{
    const at=x=>x.filter(([,s])=>(locOf(s)?.id||'')===o.id),x=at(l),all=at(live());
    if(!x.length&&(F.q||!o.id))return'';
    const full_=o.cap&&all.length>=o.cap,meta=used?many(x.length,'used up','used up'):`${o.cap?`${all.length} of ${o.cap} places taken`:many(all.length,'spool')}${all.length?`, ${g(grams(all))}`:''}${o.kind==='dry'?', kept dry':''}${o.cap&&all.length>o.cap?', over full':full_?', full':''}`;
    return shelf(o.name,meta,T(x),{loc:o.id,kind:o.kind,none:'Empty. Drag a spool here.'})}).join('')}

const START=[['Black','#1c1c1e'],['White','#f7f7f5'],['Grey','#8b9094'],['Red','#d0202e'],['Orange','#f27a1a'],['Yellow','#f6cf1c'],['Green','#2f9e44'],['Blue','#1d5fd0'],['Purple','#7a3fb8'],['Pink','#ee7fae'],['Gold','#c79a3b'],['Teal','#138a8a']];
function vFirst(){const fin=['','','','','Matte','','','Silk','Silk','Translucent','Silk',''],sh=['Clear','Black','White','Black','White','Black','Clear','Black','White','White','Black','Cardboard'];
  return`<h2 class="say">Pick up a spool</h2><p class="first">Your rack is empty. Take the colour closest to one you own, tell it what it is, and it goes on your shelf with a number to write on the real one.</p>
  <div class="acts"><button class="quiet" style="background:var(--wash)" data-a="demo">Try a full sample rack</button><button class="quiet" data-a="setup">Name your shelves</button><button class="quiet" data-a="setup" data-id="restore">Restore a backup</button></div>`+
  shelf('Which one do you own?','',START.map(([n,h],i)=>`<button class="sp" data-a="start" data-id="${i}" data-k="st${i}">${seat('start'+i,{kind:'spool',look:{hex:h,hex2:'',finish:fin[i],material:'PLA',shell:sh[i]},frac:1})}<span class="tag"><b>${n}</b></span></button>`).join(''))}

function vLibrary(){
  if(!S.filaments.size)return vFirst();
  const p=parse(F.q),l=[...S.filaments].filter(([,f])=>fits(f,p,words(f,f.notes))).sort(([,a],[,b])=>colorKey(a)-colorKey(b));
  if(!l.length)return'<div class="lost"><h2>No swatch matches</h2><p>Take a word out of the search, or clear it.</p><button class="pill" data-a="clear">Clear the search</button></div>';
  return[...new Set(l.map(([,f])=>f.material))].sort().map(m=>{const x=l.filter(([,f])=>f.material===m);
    return shelf(m,many(x.length,'swatch','swatches'),x.map(([id,f])=>{const st=stockOf(id),n=grams(st);
      return`<button class="sp sw ${st.length?'':'away0'}" data-a="fila" data-id="${esc(id)}" data-key0="f${esc(id)}" data-k="f${esc(id)}" aria-label="${esc(`${full(f)}, ${st.length?g(n)+' in stock':'none in stock'}`)}">${seat('f'+id,{kind:'swatch',look:lookOf(f)})}<span class="tag"><b>${esc(f.name)}</b>${amt(st.length?g(n):f.ordered?'On the way':'None left',st.length?Math.min(1,n/f.net):.4)}</span></button>`}).join(''),{cls:'hang'})}).join('')}

function vRestock(){
  const buy=buyList(),ord=onOrder(),c=C(),wait=live().filter(([,s])=>s.format==='refill'&&!s.mounted).length,n=buy.reduce((a,[id,f])=>a+buyQty(id,f),0);
  const cost=buy.reduce((a,[id,f])=>a+(f.price||0)*buyQty(id,f),0),un=buy.filter(([,f])=>f.price==null).length;
  let h=`<h2 class="say">${n?`Buy ${many(n,'spool')}`:'Nothing to buy'}</h2><p class="first">${n?`${cost?`About ${esc(cash(cost))}${un?`, not counting ${many(un,'filament')} without a price`:''}. `:''}These dropped below the level you set, or you added them yourself.`:'A filament shows up here when its total drops below the level you set for it, or when you add it from its swatch.'}</p>${n?'<div class="acts"><button class="pill" data-a="copybuy">Copy the list</button><button class="quiet" data-a="orderall">Mark all ordered</button></div>':''}`;
  const b=(id,f,pre,item,q)=>`<button class="sp" data-a="fila" data-id="${esc(id)}" data-key0="${pre}${esc(id)}" data-k="${pre}${esc(id)}">${seat(pre+id,item)}<span class="tag"><b>${esc(f.name)}</b>${amt(q,1)}</span></button>`;
  if(n)h+=shelf('To buy','Pick one up to mark it ordered',buy.map(([id,f])=>b(id,f,'b',{kind:'spool',look:lookOf(f),frac:Math.min(1,grams(stockOf(id))/f.net)},`Buy ${buyQty(id,f)}`)).join(''));
  if(ord.length)h+=shelf('On the way','Open a box when it arrives',ord.map(([id,f])=>b(id,f,'o',{kind:'box',look:lookOf(f)},`${f.ordered} coming`)).join(''));
  const e=Math.min(c.cores,16);
  return h+shelf('Empty reusable spools',`${c.cores} free. ${wait?`${many(wait,'refill')} waiting for one${wait>c.cores?`, so you are ${wait-c.cores} short`:''}.`:'Finish a spool and keep it, and it lands here.'}`,Array.from({length:e},(_,i)=>`<div class="sp">${seat('e'+i,{kind:'mounted',look:{hex:'#888888',hex2:'',finish:'',material:'',shell:'Black'},frac:0})}<span class="tag">${i===e-1&&c.cores>e?`<b>and ${c.cores-e} more</b>`:''}</span></div>`).join(''),{none:'No empty spools.',extra:`<div class="chips"><button data-a="core" data-n="-1" data-k="c-" aria-label="One fewer empty spool" ${c.cores?'':'disabled'}>−</button><button data-a="core" data-n="1" data-k="c+" aria-label="One more empty spool">+</button></div>`})}

const chip=(a,id,t,on,x='')=>`<button data-a="${a}" data-id="${esc(id)}" data-k="${a}${esc(id)}" aria-pressed="${!!on}" ${x}>${t}</button>`;
function put(el,h){if(el._h!==h){const k=document.activeElement?.dataset?.k,had=el.contains(document.activeElement);el.innerHTML=h;el._h=h;if(had&&k)[...el.querySelectorAll('[data-k]')].find(e=>e.dataset.k===k)?.focus({preventScroll:true})}}
function render(){
  $$('nav a').forEach(a=>a.hash==='#'+view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  const some=S.spools.size||S.filaments.size;if(!ready()&&!some)return;
  const n=buyList().length;$('nav a:last-child').textContent=n?`Shopping ${n}`:'Shopping';
  $('#top').hidden=!some||view==='restock';$('#add').hidden=!some;
  $('#arr').hidden=$('#band').hidden=view!=='rack';
  const l=live(),rf=l.filter(([,s])=>s.format==='refill').length,sp=l.length-rf,val=l.reduce((a,[,s])=>a+(s.price||0)*Math.min(1,s.left/s.net),0),due=l.filter(([,s])=>dryDue(s)).length,p=parse(F.q);
  $('#s-q').placeholder=view==='library'?'Find a swatch':'Find a spool';
  if(view==='rack'){const m=rows().length;put($('#sum'),F.q&&l.length?`${many(m,'spool')} ${m===1?'matches':'match'}${p.need?` with ${g(p.need)} or more left`:''}. <button data-a="clear" data-k="clear">Clear</button>`:l.length?`${[sp&&many(sp,'spool'),rf&&many(rf,'refill')].filter(Boolean).join(' and ')}, ${g(grams(l))}${val?`, about ${esc(cash(val))} of filament`:''}.${due?` <button data-a="tok" data-id="to dry" data-k="due">${due} due for drying</button>`:''}`:'Nothing in stock.')}
  else put($('#sum'),`${many(S.filaments.size,'filament')} you have used or saved.`);
  const by=new Map();for(const[id,s]of l){const b=by.get(s.fid)||{g:0,id};b.g+=s.left;by.set(s.fid,b)}
  put($('#band'),[...by].map(([fid,b])=>[S.filaments.get(fid)||normF({}),b]).sort(([a],[b])=>colorKey(a)-colorKey(b)).map(([f,b])=>`<button tabindex="-1" aria-hidden="true" data-a="open" data-id="${esc(b.id)}" title="${esc(full(f)+', '+g(b.g))}" style="--g:${Math.round(b.g)+1};flex-grow:${Math.round(b.g)+1};background:${f.hex2?`linear-gradient(${f.hex} 50%,${f.hex2} 50%)`:f.hex}"></button>`).join(''));
  const fs=[...S.filaments.values()],mats=[...new Set(fs.map(f=>f.material))].sort(),fams=FAM.filter(c=>fs.some(f=>family(f.hex)===c));
  const DOT={Red:'#d0202e',Orange:'#f27a1a',Yellow:'#f6cf1c',Green:'#2f9e44',Blue:'#1d5fd0',Purple:'#7a3fb8',Pink:'#ee7fae',Brown:'#6f4a2f',White:'#f7f7f5',Grey:'#8b9094',Black:'#1c1c1e'};
  put($('#tok'),(fams.length>1?fams.map(c=>chip('tok',c.toLowerCase(),'',hasTok(c.toLowerCase()),`class="dot" style="--c:${DOT[c]}" aria-label="${c}" title="${c}"`)).join(''):'')+(mats.length>1?mats.map(m=>chip('tok',m.toLowerCase(),esc(m),hasTok(m.toLowerCase()))).join(''):'')+
    (view==='rack'?[['nearly empty',l.some(([,s])=>isLow(s))],['to dry',due],['sealed',l.some(([,s])=>s.state==='sealed')],['refills',rf],['used up',S.spools.size>l.length]].filter(x=>x[1]||hasTok(x[0])).map(([t])=>chip('tok',t,t[0].toUpperCase()+t.slice(1),hasTok(t))).join('')+'<button data-a="slice" data-k="slice">Read a sliced file</button>':''));
  put($('#arr'),['shelf','colour','material','left'].map(a=>chip('arr',a,{shelf:'By shelf',colour:'By colour',material:'By material',left:'By amount'}[a],F.arr===a)).join('')+`<button data-a="select" data-k="select" aria-pressed="${selecting}">${selecting?'Done':'Select'}</button>`);
  renderJob();ITEM=new Map();
  const k=document.activeElement?.dataset?.k;$('#view').innerHTML=view==='rack'?vRack():view==='library'?vLibrary():vRestock();
  if(k&&!$('#stage').open)$$('[data-k]').find(e=>e.dataset.k===k)?.focus({preventScroll:true});
  bulkBar();layout()}
function layout(){if(!room)return;const y=scrollY,bs=new Map();
  for(const e of $$('.shelf:not(.hang) .seat,.seat0')){const r=e.getBoundingClientRect(),b=Math.round(r.bottom+y);if(!bs.has(b))bs.set(b,{y:b,h:r.height,rail:parseFloat(getComputedStyle(root).getPropertyValue('--tag')),kind:e.closest('.shelf').dataset.kind})}
  room.setItems($$('[data-key]').map(el=>({...ITEM.get(el.dataset.key),el})),[...bs.values()])}
function bulkBar(){const b=$('#bulk');for(const id of sel)if(!S.spools.has(id))sel.delete(id);b.hidden=!(selecting&&view==='rack'&&S.spools.size);$('#add').hidden||=!b.hidden;if(b.hidden)return;const d=sel.size?'':'disabled';
  put(b,`<b>${sel.size?many(sel.size,'spool'):'Tap spools to select them'}</b><button data-a="all" data-k="ba">All shown</button><select id="b-loc" aria-label="Move selected to" ${d}><option value="-">Move to</option>${C().locs.map(l=>`<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}<option value="">No shelf</option></select><button data-a="bdry" data-k="bd" ${d}>Dried today</button><button data-a="bdel" data-k="bx" ${d}>Delete</button><button data-a="select" data-k="bs">Done</button>`)}
let due_;function changed(){clearTimeout(due_);due_=setTimeout(()=>{render();refreshStage()},10)}

/* ---------- in hand ---------- */
let cur=null,used=0,B=null,weigh=false;const M={};
const V=id=>document.getElementById(id)?.value.trim()??'';
const NUM='type="number" min="0" step="any" inputmode="decimal"';
const inp=(id,label,val='',o='',cls='')=>`<label class="${cls}">${label}<input id="${id}" value="${esc(val??'')}" ${o}></label>`;
function tint(hex){const c=ground(hx(hex));root.style.setProperty('--fl',c);root.style.setProperty('--fi',inkOn(c));return c}
function go(mode,arg,o={}){
  const v=M[mode](arg,o);if(!v)return false;const d=$('#stage'),was=d.open,same=was&&cur?.key===v.key;freeToast();cur={mode,arg,key:v.key,o};used=0;weigh=false;
  if(o.takes&&room){room.rename(o.takes,'new')}const c=tint(v.hex),from=room?.at(v.key);
  d.innerHTML=`<div class="sb"><button class="b" data-a="close">${v.back||'Put it back'}</button>${v.flip?'<button class="b sp0" data-a="flip" data-n="-1" aria-label="Previous">Previous</button><button class="b" data-a="flip" data-n="1" aria-label="Next">Next</button>':''}</div>
  <div class="sc"><div id="stand">${room?'':v.item?draw(v.item.look.hex,v.item.look.hex2,v.item.frac??1,v.item.kind==='refill'?'refill':'spool'):''}${v.stand||''}</div><div class="panel">${v.body}</div></div>`;
  root.classList.add('held');d.classList.toggle('in',!was);if(!was){d.showModal();swish()}
  const t=$('#toast');if(t.matches(':popover-open')){d.append(t);try{t.showPopover()}catch{}}
  if(room){const st=$('#stand');room.weigh(false);if(!same)room.extras(0);room.hold(v.key,st,v.item,was&&!same?(o.dir||1):0);room.flood(c,from?.x??o.x,from?.y??o.y);room.strand($('#pull'));$('.sc').addEventListener('scroll',()=>room?.kick(),{passive:true})}
  v.after?.();if(o.used){setUsed(o.used);if(o.note&&$('#u-note'))$('#u-note').value=o.note}
  return true}
function shut(){const d=$('#stage');if(!cur&&!d.open)return;freeToast();const k=cur?.key;cur=null;B=null;used=0;root.classList.remove('held');if(d.open)d.close();d.innerHTML='';
  if(room){const el=$$('[data-key]').find(e=>e.dataset.key===k);if(el){const r=el.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight)el.scrollIntoView({block:'center'});const q=el.getBoundingClientRect();room.flood(null,q.left+q.width/2,q.top+q.height/2)}else room.flood(null,null);room.letgo();thunk();el?.closest('button')?.focus({preventScroll:true})}}
$('#stage').addEventListener('cancel',e=>{e.preventDefault();shut()});
$('#stage').addEventListener('close',()=>{if(!$('#stage').open)shut()});

function showLeft(l){const s=S.spools.get(cur?.arg),o=$('#left');if(!s||!o)return;l=Math.max(0,l);o.textContent=g(l);o.style.setProperty('--f',Math.min(1,l/s.net));$('#d-met').textContent=`About ${Math.round(metres(l,fil(s))).toLocaleString()} m, ${Math.round(l/s.net*100)}% of ${g(s.net)}. `;if(room)room.frac(cur.key,l/s.net);else{const v=$('#stand svg');if(v)v.outerHTML=draw(fil(s).hex,fil(s).hex2,l/s.net,s.format==='refill'?'refill':'spool')}}
function setUsed(n,fromPull){const s=S.spools.get(cur?.arg);if(!s)return;used=Math.max(0,Math.min(n,99999));
  if(fromPull||V('u-g')==='')$('#u-g').value=used?Math.round(used*10)/10:'';
  showLeft(s.left-used);
  $('#u-hint').textContent=!used?'':used>s.left?`Only ${g(s.left)} was recorded as left. Logging this sets it to 0.`:s.price?`About ${cash(s.price/s.net*used)} of filament.`:'';$('#u-go').disabled=!used}
const locChips=(id,at)=>C().locs.concat({id:'',name:'No shelf'}).map(l=>`<button class="b" data-a="mv" data-id="${esc(id)}" data-loc="${esc(l.id)}" aria-pressed="${(at||'')===l.id}">${esc(l.name)}</button>`).join('');
const facts=f=>[['Nozzle',f.nozzle&&f.nozzle+' °C'],['Bed',f.bed&&f.bed+' °C'],['Drying',f.dryT&&`${f.dryT} °C${f.dryH?`, ${f.dryH} h`:''}`],['Diameter',f.dia+' mm']].filter(x=>x[1]).map(([a,b])=>`<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('');

M.spool=id=>{const s=S.spools.get(id);if(!s)return;const f=fil(s),out=s.state==='empty';
  return{key:id,hex:f.hex,item:itemOf(id,s),flip:rows().length>1,stand:out?'':'<button id="pull" type="button" aria-label="Pull down to use filament">Pull</button><label id="lcd" hidden><span class="sr">Scale reading in grams</span><input id="w-g" type="number" min="0" step="any" inputmode="decimal" placeholder="0"><span>g</span></label>',
  body:`<div id="d-head"></div>${out?'':`<form id="fm-use" class="use"><label>Grams used<input id="u-g" ${NUM} autocomplete="off"></label><label class="w">What for<input id="u-note" maxlength="80" autocomplete="off" placeholder="Optional"></label><button class="go" id="u-go" disabled>Log it</button></form>
  <form id="fm-weigh" class="use" hidden>${inp('w-t','Weight of the empty spool (g)',s.tare??(s.format==='spool'?f.tare:s.mounted?C().coreTare:0),NUM+' required','w')}<button class="go">Save weight</button></form>
  <p class="hint"><span id="u-hint" role="status"></span> <button class="lk" type="button" data-a="weigh" id="w-sw">Weigh it instead</button></p>`}<div id="d-acts"></div><details><summary>History</summary><ul class="log" id="d-log"></ul></details>`,
  after(){refreshStage();if(!out){const h=$('#u-g');h.addEventListener('input',()=>setUsed(num(h.value,0)));for(const i of['#w-g','#w-t'])$(i).addEventListener('input',weighed);wirePull()}}}};
function weighed(){const s=S.spools.get(cur?.arg),a=num(V('w-g')),t=num(V('w-t'));if(!s)return;
  if(a==null||t==null){showLeft(s.left);$('#u-hint').textContent=t==null?'Weigh an empty one of this brand once and it is remembered for the next.':'Type what the scale shows.';return}
  const l=a-t;$('#u-hint').textContent=l<0?'That is lighter than the empty spool. Check both numbers.':l>s.net?`That is more than the ${g(s.net)} it came with.`:`${g(a)} less ${g(t)} for the spool.`;if(l>=0)showLeft(l)}
function refreshStage(){
  if(!cur)return;if(cur.mode==='fila'){if(!S.filaments.has(cur.arg))shut();return}if(cur.mode!=='spool')return;
  const id=cur.arg,s=S.spools.get(id);if(!s){shut();return}
  const f=fil(s),c=C(),due=dryDue(s),e=esc(id),fk=document.activeElement?.dataset?.a;if((s.state==='empty')===!!$('#fm-use')){go('spool',id);return}
  room?.update(itemOf(id,s,s.left-used));
  const l=s.left-used;$('#d-head').innerHTML=`<h2>${esc(f.name)}</h2><p class="sub">Number ${s.code}. ${S.filaments.has(s.fid)?`<button class="lk" data-a="fila" data-id="${esc(s.fid)}">${esc([f.brand,f.material,f.finish].filter(Boolean).join(', ')||'Swatch')}</button>`:'Its library entry is missing.'}</p>
  <output class="num" id="left" style="--f:${Math.max(0,Math.min(1,l/s.net))}">${s.state==='empty'?'Used up':g(Math.max(0,l))}</output><p><span id="d-met">${s.state==='empty'?'':`About ${Math.round(metres(l,f)).toLocaleString()} m, ${Math.round(l/s.net*100)}% of ${g(s.net)}. `}</span>${s.state==='sealed'?'Still sealed.':s.opened?`Opened ${nice(toDate(s.opened))}${s.dried?`, dried ${nice(toDate(s.dried))}`:''}.`:''}${s.format==='refill'?s.mounted?' Refill on a reusable spool.':' Refill, no spool.':''}</p>${due?`<p class="err">Due for drying${f.dryT?`: ${f.dryT} °C${f.dryH?` for ${f.dryH} h`:''}`:''}.</p>`:''}${s.note?`<p class="hint">${esc(s.note)}</p>`:''}`;
  const b=(a,t,x='')=>`<button class="b" data-a="${a}" data-id="${e}" ${x}>${t}</button>`;
  $('#d-acts').innerHTML=(s.state==='empty'?'':`<h3>Where it lives</h3><div class="set">${locChips(id,locOf(s)?.id)}${c.locs.length?'':'<button class="lk" data-a="setup">Name your shelves</button>'}</div>`)+
  `<h3>${s.state==='empty'?'Used up':'Do something with it'}</h3><div class="set">`+(s.state==='empty'?'':(s.state==='sealed'?b('opened','Open it'):b('dried','Dried today'))+(s.format==='refill'&&!s.mounted?b('mount',c.cores?`Put on a spool, ${c.cores} free`:'No empty spool to put it on',c.cores?'':'disabled'):'')+(s.format==='spool'?b('finkeep','Used up, keep the spool')+b('finbin','Used up, bin the spool'):b('finbin','Used up')))+b('dup','Add another like it')+b('edits','Edit')+b('dels','Delete')+`</div><dl class="facts">${facts(f)}</dl>`;
  $('#d-log').innerHTML=[...s.log].reverse().map(x=>`<li><time>${esc(nice(new Date(x.t)))}</time><span>${esc(x.text)}</span></li>`).join('')||'<li>Nothing yet.</li>';
  if(fk&&!$('#stage').contains(document.activeElement))$(`#stage [data-a="${fk}"]`)?.focus({preventScroll:true})}

/* pull the filament: the hand moves, the spool turns, the grams follow */
function wirePull(){const h=$('#pull');let at=null,d0=0,t0=0,gr=0;const pump=n=>{room?.kick();if(n>0)requestAnimationFrame(()=>pump(n-1))};
  h.addEventListener('pointerdown',e=>{if(e.button)return;h.setPointerCapture(e.pointerId);at={x:e.clientX,y:e.clientY};d0=0;t0=e.timeStamp;gr=used;h.classList.add('on');tick()});
  h.addEventListener('pointermove',e=>{if(!at)return;const x=e.clientX-at.x,y=e.clientY-at.y,d=Math.hypot(x,y),dd=d-d0,dt=Math.max(4,e.timeStamp-t0),s=S.spools.get(cur?.arg);if(!s||!dd)return;d0=d;t0=e.timeStamp;
    const v=Math.min(2,Math.abs(dd)/dt),was=Math.floor(gr/4);gr=Math.max(0,Math.min(s.left,gr+dd*(.2+v*.5)*s.net/1000));h.style.transform=`translate(${x}px,${y}px)`;room?.roll(dd);if(Math.floor(gr/4)!==was)tick();setUsed(Math.round(gr),true)});
  const end=()=>{if(!at)return;at=null;h.classList.remove('on');h.style.transform='';room?.flick(-2);pump(45)};h.addEventListener('pointerup',end);h.addEventListener('pointercancel',end);
  h.addEventListener('keydown',e=>{const k={ArrowDown:5,ArrowUp:-5}[e.key];if(k){e.preventDefault();const s=S.spools.get(cur.arg);setUsed(Math.max(0,Math.min(s.left,used+k)),true);room?.roll(k*4);tick()}})}
let spin=null;
$('#stage').addEventListener('pointerdown',e=>{if(e.target.id==='stand'){spin={x:e.clientX,y:e.clientY};e.target.setPointerCapture(e.pointerId)}});
$('#stage').addEventListener('pointermove',e=>{if(spin){room?.orbit(e.clientX-spin.x,e.clientY-spin.y);spin={x:e.clientX,y:e.clientY}}else if(e.pointerType==='mouse')room?.gaze(e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1)});
for(const t of['pointerup','pointercancel'])$('#stage').addEventListener(t,()=>{if(spin){spin=null;room?.face()}});

M.fila=(id,o)=>{const f=S.filaments.get(id);if(!f)return;const st=stockOf(id),n=grams(st),q=buyQty(id,f),need=!f.ordered&&(f.want||short(id,f)),e=esc(id),b=(a,t,c='b')=>`<button class="${c}" data-a="${a}" data-id="${e}">${t}</button>`;
  return{key:o.key||'x'+id,hex:f.hex,item:o.key&&ITEM.get(o.key)?{...ITEM.get(o.key),key:o.key}:{key:'x'+id,kind:'swatch',look:lookOf(f)},
  body:`<h2>${esc(f.name)}</h2><p class="sub">${esc([f.brand,f.material,f.finish].filter(Boolean).join(', '))}</p><output class="num" style="--f:${Math.min(1,n/f.net/2)}">${n?g(n):f.ordered?'Coming':'None'}</output>
  <p>${f.ordered?`${many(f.ordered,'spool')} on the way. `:''}${f.min?`You asked for a reminder below ${g(f.min)}.`:''}</p>
  <div class="use">${f.ordered?b('arrived','It arrived','go')+b('unorder','Cancel the order'):need?b('order',`Mark ${q} ordered`,'go')+(f.want?b('want','Take off the list'):''):b('add','Add more','go')+b('want',f.want?'Take off the list':'Put on the shopping list')}</div>
  ${st.length?`<h3>On the rack</h3><div class="set">${st.sort(([,a],[,b])=>a.code-b.code).map(([i,s])=>`<button class="b" data-a="open" data-id="${esc(i)}">${s.code}, ${g(s.left)}</button>`).join('')}</div>`:''}
  <h3>Change it</h3><div class="set">${f.ordered||need?b('add','Add more'):''}${b('variant','New colour like this')}${b('editf','Edit')}</div><dl class="facts">${facts(f)}</dl>${f.notes?`<h3>Notes</h3><p style="white-space:pre-line">${esc(f.notes)}</p>`:''}`}};

/* ---------- building a spool: the one in front of you is the form ---------- */
const PK=['density','nozzle','bed','dryT','dryH','dryDays'],preset=m=>Object.fromEntries(PK.map((k,i)=>[k,(MATS[m]||MATS.Other)[i]]));
const FIN=[['','Plain'],['Matte','Matte'],['Silk','Silk'],['Glossy','Glossy'],['Translucent','Translucent'],['Glitter','Glitter'],['Marble','Marble'],['Wood','Wood'],['Glow','Glow']];
const PAL=['black','white','grey','silver','red','orange','yellow','gold','green','olive','teal','cyan','blue','navy','purple','magenta','pink','brown','copper','beige'];
const cap=w=>w[0].toUpperCase()+w.slice(1);
const get=p=>p.split('.').reduce((o,k)=>o?.[k],B),setB=(p,v)=>{const k=p.split('.'),l=k.pop();k.reduce((o,x)=>o[x],B)[l]=v};
const pick=(p,list)=>`<div class="set">${list.map(([v,t])=>`<button type="button" class="b" data-set="${p}" data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
const bind=(p,label,o='',cls='')=>`<label class="${cls}">${label}<input id="b-${p.replace('.','-')}" data-b="${p}" value="${esc(get(p)??'')}" ${o}></label>`;
const brands=()=>`<datalist id="brands">${[...new Set([...S.filaments.values()].map(x=>x.brand).filter(Boolean))].map(b=>`<option value="${esc(b)}">`).join('')}</datalist>`;
const filForm=()=>{const f=B.f,m=[...new Set([...Object.keys(MATS),f.material])],fi=FIN.some(x=>x[0]===f.finish)?FIN:[...FIN,[f.finish,f.finish]];return`
<label class="sr" for="b-f-name">Colour name</label><input class="name" id="b-f-name" data-b="f.name" value="${esc(f.name)}" maxlength="120" autocomplete="off" placeholder="Name the colour">
<div class="pal" role="group" aria-label="Colour" style="margin-top:18px">${PAL.map(w=>`<button type="button" data-hex="${WORDS[w]}" data-n="${w}" style="--c:${WORDS[w]}" aria-label="${cap(w)}" title="${cap(w)}"></button>`).join('')}<input type="color" id="b-f-hex" data-b="f.hex" value="${f.hex}" aria-label="Any other colour" title="Any other colour"></div>
<label class="tick"><input type="checkbox" id="b-two" ${f.hex2?'checked':''}> Two colours in one <input type="color" id="b-f-hex2" data-b="f.hex2" value="${f.hex2||'#ffffff'}" aria-label="Second colour" ${f.hex2?'':'hidden'} style="width:44px;height:44px;padding:0;border:0;background:none"></label>
<div class="f">${bind('f.brand','Brand','list="brands" maxlength="120" autocomplete="off"')}${brands()}</div>
<h3>Material</h3>${pick('f.material',m.map(x=>[x,x]))}<h3>Finish</h3>${pick('f.finish',fi)}
<div id="b-shell"><h3>What the spool is made of</h3>${pick('f.shell',[['Black','Black plastic'],['White','White plastic'],['Clear','Clear plastic'],['Cardboard','Cardboard']])}</div>`};
const filMore=()=>`<details><summary>Print settings, weights and notes</summary><p>Filled in with typical values for the material. Check them against the label.</p><div class="f">
${bind('f.nozzle','Nozzle (°C)','maxlength="30"')}${bind('f.bed','Bed (°C)','maxlength="30"')}${bind('f.dryT','Drying (°C)',NUM)}${bind('f.dryH','Drying time (h)',NUM)}${bind('f.dryDays','Remind to dry after (days)',NUM)}${bind('f.density','Density (g/cm³)',NUM)}${bind('f.tare','Empty spool (g)',NUM)}
<label>Diameter<select id="b-f-dia" data-b="f.dia"><option ${+B.f.dia===1.75?'selected':''}>1.75</option><option ${+B.f.dia===2.85?'selected':''}>2.85</option></select></label>
<label class="all">Notes<textarea id="b-f-notes" data-b="f.notes" rows="3" maxlength="2000">${esc(B.f.notes)}</textarea></label></div></details>`;
const blankF=()=>({...normF({...preset('PLA'),material:'PLA',hex:'#1d5fd0',min:250}),name:''});
const twin=(f,not)=>[...S.filaments].find(([id,x])=>id!==not&&full(x).toLowerCase()===full(f).toLowerCase()&&x.dia===f.dia&&x.finish.toLowerCase()===f.finish.toLowerCase());

M.add=(arg={},o={})=>{
  if(o.B)B=o.B;else{const from=S.filaments.get(arg.from),pickd=S.filaments.has(arg.id)?arg.id:'',like=[...S.spools.values()].filter(x=>x.fid===(pickd||arg.from)).sort((a,b)=>b.made-a.made)[0],last=[...S.spools.values()].sort((a,b)=>b.made-a.made)[0];
    const f=from?{...from,name:'',hex2:'',notes:'',want:false,ordered:0,stocked:false}:blankF();if(arg.hex)Object.assign(f,{hex:arg.hex,name:arg.name,finish:arg.finish||'',shell:arg.shell||'Black'});
    B={fid:pickd,f,touched:!!arg.hex,qty:arg.qty||1,left:null,format:like?.format||'spool',state:'sealed',loc:S.config.has('main')&&C().locs.some(l=>l.id===last?.loc)?last.loc:C().locs[0]?.id||'',bought:ymd(),price:(S.filaments.get(pickd)||f).price??''}}
  const lib=[...S.filaments].sort(([,a],[,b])=>full(a).localeCompare(full(b))),x=S.filaments.get(B.fid);
  return{key:'new',hex:(x||B.f).hex,item:bItem(),back:'Cancel',
  body:`<form id="fm-add" novalidate>${lib.length?`<label style="margin-bottom:18px">Filament<select id="b-fid" data-b="fid"><option value="">A new one</option>${lib.map(([id,f])=>`<option value="${esc(id)}" ${id===B.fid?'selected':''}>${esc(full(f)+(f.finish?', '+f.finish:''))}</option>`).join('')}</select></label>`:''}
  ${x?`<h2>${esc(x.name)}</h2><p class="sub">${esc([x.brand,x.material,x.finish].filter(Boolean).join(', '))}</p>`:filForm()}
  <h3>Spool or refill</h3>${pick('format',[['spool','On a spool'],['refill','Refill, no spool']])}
  <h3>How many</h3><div class="step"><button type="button" class="b" data-a="qty" data-n="-1" aria-label="One fewer">−</button><input id="b-qty" data-b="qty" type="number" min="0" max="50" step="1" inputmode="numeric" value="${B.qty}" aria-label="How many"><button type="button" class="b" data-a="qty" data-n="1" aria-label="One more">+</button></div>
  <h3>How much is on ${B.qty>1?'each':'it'}</h3>${x?'':pick('f.net',[[250,'250 g'],[500,'500 g'],[750,'750 g'],[1000,'1 kg'],[2000,'2 kg'],[3000,'3 kg'],[5000,'5 kg']])}
  <label style="margin-top:10px"><span id="b-amt"></span><input type="range" id="b-left" min="0" max="100" step="1" value="${B.left==null?100:Math.round(B.left/(x||B.f).net*100)}"></label>
  <h3>Condition</h3>${pick('state',[['sealed','Sealed'],['open','Opened']])}
  <h3>Where it goes</h3>${C().locs.length?pick('loc',C().locs.map(l=>[l.id,l.name]).concat([['','No shelf']])):`<div class="f">${bind('newloc','Name a shelf, dry box or printer (optional)','maxlength="60" autocomplete="off" placeholder="Top shelf"','all')}</div>`}
  <div class="f">${bind('price','Price each',NUM)}${bind('bought','Bought on','type="date"')}${x?'':bind('f.min','Remind me to buy below (g)',NUM)}</div>
  ${x?'':filMore()}<p class="err" role="alert"></p><div class="foot"><button class="go" id="b-go"></button></div></form>`,
  after(){syncB()}}};
const bFil=()=>S.filaments.get(B.fid)||B.f;
const bItem=()=>{const f=bFil();return{key:cur?.mode==='editf'||!('format'in B)?'x'+B.id:'new',kind:B.format==='refill'?'refill':'spool',look:{...lookOf(f),hex:hx(f.hex),hex2:hx(f.hex2,'')},frac:B.left==null?1:B.left/(num(f.net)||1000),sealed:B.state==='sealed'}};
function syncB(){if(!B||!cur)return;const f=bFil();
  for(const b of $$('#stage [data-set]'))b.setAttribute('aria-pressed',String(get(b.dataset.set)??'')===b.dataset.v);
  for(const b of $$('#stage [data-hex]'))b.setAttribute('aria-pressed',b.dataset.hex===f.hex);
  const c=tint(f.hex);if(room){room.flood(c);room.update(bItem());if(cur.mode==='add')room.extras(Math.max(0,Math.min(5,B.qty-1)),bItem())}else $('#stand').innerHTML=draw(hx(f.hex),hx(f.hex2,''),bItem().frac,B.format==='refill'?'refill':'spool');
  if($('#b-shell'))$('#b-shell').hidden=B.format==='refill';
  if(cur.mode==='add'){const net=num(f.net)||1000;$('#b-amt').textContent=B.left==null?`Full, ${g(net)}`:`${g(B.left)} of ${g(net)}`;const l=C().locs.find(x=>x.id===B.loc)?.name||B.newloc;$('#b-go').textContent=!+B.qty?'Save the swatch only':`Put ${B.qty>1?B.qty:'it'} on ${l||'the rack'}`}}
$('#stage').addEventListener('input',e=>{const t=e.target,p=t.dataset.b;if(!B)return;
  if(p==='fid'){B.fid=t.value;B.left=null;B.price=S.filaments.get(t.value)?.price??'';const sc=$('.sc').scrollTop;go('add',cur.arg,{B});$('.sc').scrollTop=sc;$('#b-fid').focus();return}
  if(p){setB(p,t.value);if(p==='f.hex')B.touched=true;if(p==='f.name'&&!B.touched){const w=t.value.toLowerCase().split(/[^a-z]+/).reverse().find(w=>WORDS[w]);if(w){B.f.hex=WORDS[w];$('#b-f-hex').value=WORDS[w]}}if(p==='qty')B.qty=Math.max(0,Math.min(50,Math.floor(num(t.value,0))))}
  if(t.id==='b-left'){B.left=+t.value===100?null:Math.round(num(bFil().net,1000)*t.value/100);if(B.left!=null&&B.state==='sealed')B.state='open'}
  if(t.id==='b-two'){B.f.hex2=t.checked?$('#b-f-hex2').value:'';$('#b-f-hex2').hidden=!t.checked}
  syncB()});
function setMat(m){const a=preset(B.f.material),b=preset(m);B.f.material=m;for(const k of PK)if(B.f[k]===''||B.f[k]==null||String(B.f[k])===String(a[k]??'')){B.f[k]=b[k]??'';const i=$('#b-f-'+k);if(i)i.value=B.f[k]}}
$('#stage').addEventListener('click',e=>{const b=e.target.closest('[data-set],[data-hex]');if(!b||!B)return;tick();
  if(b.dataset.hex){const n=B.f.name.trim().toLowerCase();B.f.hex=b.dataset.hex;B.touched=true;$('#b-f-hex').value=b.dataset.hex;if(!n||PAL.includes(n)||WORDS[n]){B.f.name=cap(b.dataset.n);$('#b-f-name').value=B.f.name}}
  else if(b.dataset.set==='f.material')setMat(b.dataset.v);
  else{setB(b.dataset.set,b.dataset.v);if(b.dataset.set==='f.net')B.f.net=+b.dataset.v,B.left=B.left==null?null:Math.round(B.f.net*$('#b-left').value/100);if(b.dataset.set==='state'&&b.dataset.v==='sealed'){B.left=null;$('#b-left').value=100}}
  syncB()});
const settled=async ids=>{for(let i=0;i<60&&!ids.every(x=>S.spools.has(x)||S.filaments.has(x));i++)await new Promise(r=>setTimeout(r,50))};
const oops=t=>{const e=$('#stage .err[role]');e.textContent=t;e.scrollIntoView({block:'center'})};
async function submitAdd(){
  let id=B.fid,f=S.filaments.get(id);const list=[],isNew=!f;
  if(isNew){if(!B.f.name.trim()){oops('Give the colour a name first.');$('#b-f-name').focus();return}f=normF({...B.f,price:B.price,made:Date.now()});const t=twin(f);if(t){B.fid=t[0];go('add',cur.arg,{B});oops(`${full(t[1])} is already in your swatches, so this adds stock to it.`);return}id=rid();list.push(['filaments',id,f])}
  const qty=B.qty,left=B.left??f.net,refill=B.format==='refill';if(!qty&&!isNew){oops('Choose how many you are adding.');return}
  let loc=B.loc,code=nextCode();if(B.newloc?.trim()&&!C().locs.length){loc=rid();list.push(['config','main',{...C(),locs:[{id:loc,name:B.newloc.trim(),kind:/dry/i.test(B.newloc)?'dry':/print|ams|mk\d|x1|p1/i.test(B.newloc)?'printer':'shelf',cap:null}]}])}
  const ids=[];for(let i=0;i<qty;i++){const n=rid()+i;ids.push(n);list.push(['spools',n,normS({fid:id,code:code+i,format:B.format,net:f.net,left,tare:refill?null:f.tare,state:B.state,loc,bought:B.bought,opened:B.state==='open'?ymd():'',price:B.price,made:Date.now()+i,log:[{t:Date.now(),text:`Added with ${g(left)}`}]})])}
  if(qty&&isNew)f.stocked=true;
  if(!isNew&&(f.want||f.ordered||!f.stocked))list.push(['filaments',id,{...f,stocked:true,want:false,ordered:Math.max(0,f.ordered-qty)}]);
  const ok=await commit(`Added ${qty?`${qty>1?`${code} to ${code+qty-1}`:'number '+code}, ${full(f)}`:`${full(f)} to your swatches`}`,list);if(!ok)return;
  await settled(ids.length?ids:[id]);clearTimeout(due_);
  if(qty){if(view!=='rack'){view='rack';history.replaceState(null,'','#rack')}F.q='';$('#s-q').value='';ids.slice(0,6).forEach((n,i)=>room?.rename(i?'extra'+(i-1):'new',n,i*.07));if(cur)cur.key=ids[0]}
  render();shut()}

M.editf=(id,o)=>{const f=S.filaments.get(id);if(!f)return;B=o.B||{id,f:{...f},touched:true};const n=[...S.spools.values()].filter(s=>s.fid===id).length;
  return{key:'x'+id,hex:B.f.hex,item:{key:'x'+id,kind:'spool',look:lookOf(B.f),frac:1},back:'Close without saving',body:`<form id="fm-editf" novalidate>${filForm()}<div class="f">${bind('f.net','Full weight (g)',NUM)}${bind('f.price','Price each',NUM)}${bind('f.min','Remind me to buy below (g)',NUM)}</div>${filMore()}<p class="err" role="alert"></p><div class="foot"><button class="go">Save</button><button type="button" class="b" data-a="delf" data-id="${esc(id)}">Delete${n?` it and its ${many(n,'spool')}`:''}</button></div></form>`,after(){syncB()}}};

M.edits=id=>{const s=S.spools.get(id);if(!s)return;const o=(v,t,x)=>`<option value="${v}" ${v===x?'selected':''}>${t}</option>`,dt='type="date"';B=null;
  return{key:id,hex:fil(s).hex,item:itemOf(id,s),back:'Close without saving',body:`<form id="fm-edits"><h2>Number ${s.code}</h2><div class="f" style="margin-top:24px"><label class="all">Filament<select id="e-fid">${[...S.filaments].map(([i,f])=>o(esc(i),esc(full(f)),esc(s.fid))).join('')}</select></label>
${inp('e-code','Number',s.code,'type="number" min="1" step="1" required')}${inp('e-left','Grams left',Math.round(s.left*10)/10,NUM+' required')}${inp('e-net','Grams when full',s.net,NUM+' required')}
<label>Type<select id="e-format">${o('spool','On a spool',s.format)}${o('refill','Refill',s.format)}</select></label><label>Condition<select id="e-state">${o('sealed','Sealed',s.state)}${o('open','Opened',s.state)}${o('empty','Used up',s.state)}</select></label>
${inp('e-tare','Empty spool (g)',s.tare,NUM)}${inp('e-bought','Bought on',s.bought,dt)}${inp('e-opened','Opened on',s.opened,dt)}${inp('e-dried','Last dried on',s.dried,dt)}${inp('e-price','Price paid',s.price,NUM)}
<label class="all">Note<textarea id="e-note" rows="2" maxlength="1000">${esc(s.note)}</textarea></label></div><p class="err" role="alert"></p><div class="foot"><button class="go">Save</button></div></form>`}};

const locRow=l=>`<div class="loc" data-lid="${esc(l.id)}">${inp('l-n-'+esc(l.id),'Name',l.name,'maxlength="60"')}<label>Kind<select id="l-k-${esc(l.id)}">${Object.entries(KINDS).map(([k,t])=>`<option value="${k}" ${k===l.kind?'selected':''}>${t}</option>`).join('')}</select></label>${inp('l-c-'+esc(l.id),'Places',l.cap,'type="number" min="1" step="1"')}<button type="button" class="b" data-a="rmloc">Remove</button></div>`;
M.setup=arg=>{const c=C(),top=[...S.filaments].sort(([i],[j])=>grams(stockOf(j))-grams(stockOf(i)))[0]?.[1];B=null;
  return{key:'setup',hex:top?.hex||'#1d5fd0',back:'Back to the rack',item:{key:'setup',kind:'mounted',look:{hex:'#888888',hex2:'',finish:'',material:'',shell:'Black'},frac:0},
  body:`<form id="fm-setup"><h2>Your shelves</h2><p class="sub">Name the shelves, dry boxes and printers you keep spools on. Nothing in a dry box is ever flagged for drying. Places is how many fit, such as 4 for a four-slot feeder.</p>
  <div id="locs" style="margin-top:20px">${(c.locs.length?c.locs:[{id:rid(),name:'',kind:'shelf'}]).map(locRow).join('')}</div><button type="button" class="b" data-a="addloc">Add another</button>
  <div class="f" style="margin-top:22px">${inp('c-cur','Currency',c.cur,'maxlength="4"')}${inp('c-tare','Empty reusable spool (g)',c.coreTare,NUM)}</div><label class="tick" style="margin-top:12px"><input type="checkbox" id="c-snd" ${mute?'':'checked'}> Small sounds when I handle spools</label><div class="foot" style="position:static"><button class="go">Save</button></div></form>
  <h3 id="restore">Backup</h3><p>${local?'Your rack is saved in this browser, on this device only. Clearing the browser\'s site data deletes it, so save a backup now and then. ':''}A backup holds every swatch, spool and shelf. Restoring adds what is missing and overwrites what has the same identity.</p><div class="set" style="margin-top:12px">${dl?'<button class="b" data-a="savejson">Save a backup file</button><button class="b" data-a="savecsv">Save a spreadsheet</button>':''}<button class="b" data-a="copyjson">Copy the backup</button></div>
  <form id="fm-restore"><div class="f"><label>Backup file<input type="file" id="x-file" accept=".json,application/json" style="display:block;margin-top:8px"></label><label class="all">Or paste one<textarea id="x-text" rows="3"></textarea></label></div><p class="err" role="alert"></p><button class="b" style="margin-top:12px">Restore</button></form>`,
  after(){if(arg==='restore')$('#restore').scrollIntoView()}}};
