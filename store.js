'use strict';
/* ---------- reference data: typical values, all editable per filament ---------- */
// density, nozzle, bed, drying temp, drying hours, days open before re-drying
const MATS={
PLA:[1.24,'190–220','50–60',45,6,60],'PLA-CF':[1.29,'210–240','50–60',50,6,45],PETG:[1.27,'230–250','70–80',65,6,30],'PETG-CF':[1.3,'240–260','70–80',65,6,30],
ABS:[1.04,'230–260','90–110',80,4,45],ASA:[1.07,'240–260','90–110',80,4,45],TPU:[1.21,'210–230','30–50',50,8,14],'Nylon (PA)':[1.14,'250–270','80–100',80,12,5],
PC:[1.2,'260–290','100–110',80,8,14],HIPS:[1.04,'230–245','90–110',65,6,60],PVA:[1.23,'190–210','45–60',45,8,3],Other:[1.24,'','',null,null,30]};
const SHELLS=['Black','White','Clear','Cardboard'];
const KINDS={shelf:'Shelf',dry:'Dry box',printer:'Printer'};
const FAM=['Red','Orange','Yellow','Green','Blue','Purple','Pink','Brown','White','Grey','Black'];
const WORDS={black:'#1c1c1e',white:'#f7f7f5',grey:'#8b9094',gray:'#8b9094',silver:'#b9bec3',red:'#d0202e',orange:'#f27a1a',yellow:'#f6cf1c',gold:'#c79a3b',green:'#2f9e44',olive:'#6b7436',teal:'#138a8a',cyan:'#17a9d6',blue:'#1d5fd0',navy:'#1c2f5c',purple:'#7a3fb8',pink:'#ee7fae',magenta:'#d4237f',brown:'#6f4a2f',beige:'#dcc7a1',natural:'#ece6d6',copper:'#b0683c',lime:'#9bd32f',mint:'#8fdcb8',turquoise:'#27b9b0',lavender:'#b9a3e3',lilac:'#c3a2dc',burgundy:'#6e1626',maroon:'#6e1626',cream:'#f1e6c8',ivory:'#f3ecd8',bronze:'#8c6239',coral:'#f2705c',peach:'#f7b48f',sky:'#7cc3ee',charcoal:'#36393d',anthracite:'#36393d',jade:'#1f8f6b',sand:'#d8c199',cobalt:'#1f45b0'};

/* ---------- helpers ---------- */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hx=(v,d='#888888')=>/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():d;
const num=(v,d=null)=>{if(v===''||v==null)return d;const n=Number(v);return Number.isFinite(n)&&n>=0?n:d};
const str=(v,n=120)=>typeof v==='string'||typeof v==='number'?String(v).trim().slice(0,n):'';
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const ymd=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=v=>/^\d{4}-\d\d-\d\d$/.test(v)?v:'';
const toDate=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const ago=s=>Math.round((toDate(ymd())-toDate(s))/864e5);
const nice=d=>d.toLocaleDateString(undefined,{day:'numeric',month:'short',year:d.getFullYear()===new Date().getFullYear()?undefined:'numeric'});
const g=n=>n>=10000?(n/1000).toLocaleString(undefined,{maximumFractionDigits:1})+' kg':Math.round(n).toLocaleString()+' g';
const many=(n,a,b=a+'s')=>n.toLocaleString()+' '+(n===1?a:b);
const cash=n=>C().cur+n.toFixed(2);
const metres=(gr,f)=>gr/(f.density||1.24)/(Math.PI*f.dia**2/4);

/* ---------- data ---------- */
const normF=d=>({brand:str(d.brand),material:str(d.material,40)||'Other',name:str(d.name)||'Unnamed',hex:hx(d.hex),hex2:hx(d.hex2,''),finish:str(d.finish,40),shell:SHELLS.includes(d.shell)?d.shell:'Black',dia:num(d.dia,1.75)||1.75,density:num(d.density,1.24)||1.24,nozzle:str(d.nozzle,30),bed:str(d.bed,30),dryT:num(d.dryT),dryH:num(d.dryH),dryDays:num(d.dryDays),net:num(d.net,1000)||1000,tare:num(d.tare),price:num(d.price),min:num(d.min,0),notes:str(d.notes,2000),want:!!d.want,stocked:!!d.stocked,ordered:num(d.ordered,0),made:num(d.made,0),rev:str(d.rev)});
const normS=d=>({fid:str(d.fid),code:num(d.code,0),format:d.format==='refill'?'refill':'spool',mounted:!!d.mounted,net:num(d.net,1000)||1000,left:num(d.left,0),tare:num(d.tare),state:['sealed','open','empty'].includes(d.state)?d.state:'open',loc:str(d.loc),bought:day(d.bought),opened:day(d.opened),dried:day(d.dried),price:num(d.price),note:str(d.note,1000),made:num(d.made,0),log:(Array.isArray(d.log)?d.log:[]).slice(-60).map(l=>({t:num(l?.t,0),text:str(l?.text,200)})),rev:str(d.rev)});
const normC=d=>({cores:num(d?.cores,0),coreTare:num(d?.coreTare),cur:str(d?.cur,4)||'$',locs:(Array.isArray(d?.locs)?d.locs:[]).map(l=>({id:str(l?.id)||rid(),name:str(l?.name,60)||'Location',kind:KINDS[l?.kind]?l.kind:'shelf',cap:num(l?.cap)})),rev:str(d?.rev)});
const NORM={filaments:normF,spools:normS,config:normC};
const S={filaments:new Map(),spools:new Map(),config:new Map()};
const C=()=>S.config.get('main')||normC({});
const fil=s=>S.filaments.get(s.fid)||normF({name:'Missing library entry'});
const locOf=s=>C().locs.find(l=>l.id===s.loc);
const live=()=>[...S.spools].filter(([,s])=>s.state!=='empty');
const stockOf=fid=>live().filter(([,s])=>s.fid===fid);
const grams=l=>l.reduce((a,[,s])=>a+s.left,0);
const full=f=>[f.brand,f.material,f.name].filter(Boolean).join(' ');
const isLow=s=>s.left<=s.net*.15;
const dryDue=s=>{const f=fil(s),from=[s.opened,s.dried].filter(Boolean).sort().pop();return s.state==='open'&&f.dryDays&&from&&locOf(s)?.kind!=='dry'&&ago(from)>=f.dryDays};
const nextCode=()=>1+Math.max(0,...[...S.spools.values()].map(s=>s.code));

let db=null,dl=null,mem=false,demo=false,local=false;const got={};
const ready=()=>mem||demo||(got.filaments&&got.spools&&got.config);
// Outside Claude there is no artifact database, so the rack is kept in this browser.
// Same calls as the artifact database, one localStorage entry per document, so two tabs never overwrite each other's whole rack.
function browserDb(){
  const P='filament-rack/',subs=[],dirty=new Set();let due=null;
  try{localStorage.length}catch{return null}
  const read=c=>{const at=P+c+'/',docs=[];
    for(const k of Object.keys(localStorage).filter(k=>k.startsWith(at)).sort())try{const d=JSON.parse(localStorage.getItem(k));if(d&&typeof d==='object')docs.push({id:k.slice(at.length),data:()=>d})}catch{}
    return{docs,metadata:{fromCache:false}}};
  const tell=c=>subs.forEach(([x,f])=>{if(x===c)f(read(c))});
  const put=fn=>async(k,v)=>{
    try{fn(P+k,v)}catch(e){throw{code:/quota/i.test(e?.name)?'quota_exceeded':'blocked'}}
    dirty.add(k.split('/')[0]);
    await(due||=Promise.resolve().then(()=>{due=null;const l=[...dirty];dirty.clear();l.forEach(tell)}))};
  const set=put((k,v)=>localStorage.setItem(k,JSON.stringify(v))),del=put(k=>localStorage.removeItem(k));
  addEventListener('storage',e=>{if(e.key===null)['filaments','spools','config'].forEach(tell);else if(e.key.startsWith(P))tell(e.key.split('/')[1])});
  return{doc:k=>({set:v=>set(k,v),delete:()=>del(k)}),collection:c=>({onSnapshot(f){subs.push([c,f]);f(read(c))}})}}
const chain={};
function write(c,id,doc){ // one write at a time per document
  const k=c+'/'+id,go=async()=>{
    if(mem||demo){doc?S[c].set(id,NORM[c](doc)):S[c].delete(id);changed();return}
    const r=db.doc(k),op=()=>doc?r.set(JSON.parse(JSON.stringify(doc))):r.delete();
    for(let n=0;;n++)try{await op();break}catch(e){ // back off when busy or rate limited
      if(n>=(e?.code==='resource_exhausted'?6:e?.code==='unavailable'?1:0))throw e;
      await new Promise(r=>setTimeout(r,(400+Math.random()*400)*2**n))}
  };
  const p=(chain[k]||Promise.resolve()).then(go,go);chain[k]=p;return p}
async function writeAll(list){for(let i=0;i<list.length;i+=4)await Promise.all(list.slice(i,i+4).map(x=>write(...x)))}

const undoStack=[];
async function commit(msg,list){
  if(!ready()){toast('Still connecting to your saved data. Try again in a moment.');return false}
  const rec=list.map(([c,id,doc])=>{const before=S[c].get(id)||null,next=doc?{...doc,rev:rid()}:null;return{c,id,before,next}});
  try{await writeAll(rec.map(r=>[r.c,r.id,r.next]))}
  catch(e){toast(e?.code==='invalid_argument'?"Not saved. You may only have view access to this rack.":e?.code==='quota_exceeded'?'Not saved. Storage is full; delete some used-up spools.':e?.code==='blocked'?'Not saved. This browser is blocking storage for this page.':(list.length>1?'Some of this may not have been saved. ':'Not saved. ')+(e?.code==='resource_exhausted'?'Too many changes at once; wait a minute and try again.':'Check your connection and try again.'));return false}
  undoStack.push({msg,rec});if(undoStack.length>30)undoStack.shift();
  toast(msg,true);return true}
let undoing=false;
async function undo(){
  if(undoing)return;const u=undoStack.pop();if(!u){toast('Nothing to undo');return}
  if(u.rec.some(r=>(S[r.c].get(r.id)?.rev||'')!==(r.next?.rev||''))){toast('That item has changed since, so it was not undone.');return}
  undoing=true;
  try{await writeAll(u.rec.map(r=>[r.c,r.id,r.before]));toast('Undone: '+u.msg)}catch{undoStack.push(u);toast(local?'Could not undo. The browser did not save the change.':'Could not undo. Check your connection and try again.')}
  undoing=false}
let tt;function toast(m,canUndo){const t=$('#toast');t.innerHTML=`<span>${esc(m)}</span>`+(canUndo?'<button data-a="undo">Undo</button>':'');
  try{if(t.matches(':popover-open'))t.hidePopover();const d=$('#stage');(d.open?d:document.body).append(t);t.showPopover()}catch{}
  clearTimeout(tt);tt=setTimeout(()=>{try{t.hidePopover()}catch{}},canUndo?8000:5000)}
// Anything outside an open dialog can't be clicked, so the message lives inside it and is moved out before it closes.
function freeToast(){const t=$('#toast');if(t.parentNode===document.body)return;const on=t.matches(':popover-open');document.body.append(t);if(on)try{t.showPopover()}catch{}}
const logged=(s,text)=>[...s.log,{t:Date.now(),text}].slice(-60);

/* ---------- colour, and a flat drawing for browsers without 3D ---------- */
function draw(hex,hex2,frac,kind){
  const r0=kind==='refill'?19:17,R=44,r=Math.sqrt(r0**2+Math.max(0,Math.min(1,frac))*(R**2-r0**2));let o='';
  if(kind!=='refill')o+=`<circle cx="50" cy="50" r="48" fill="#b9bcc0"/><circle cx="50" cy="50" r="48" fill="none" stroke="#000" stroke-opacity=".25"/>`+
    [0,60,120,180,240,300].map(a=>`<ellipse cx="50" cy="19" rx="8" ry="5" fill="#777" opacity=".75" transform="rotate(${a} 50 50)"/>`).join('');
  else o+=`<circle cx="50" cy="50" r="${R}" fill="none" stroke="#777" stroke-dasharray="3 4" opacity=".7"/>`;
  if(frac>0){o+=`<circle cx="50" cy="50" r="${r}" fill="${hx(hex)}"/>`;
    if(hx(hex2,''))o+=`<path d="M50 ${50-r}A${r} ${r} 0 0 1 50 ${50+r}Z" fill="${hx(hex2)}"/>`;
    for(let q=r-3;q>r0+1;q-=3.4)o+=`<circle cx="50" cy="50" r="${q}" fill="none" stroke="#000" stroke-opacity=".16" stroke-width=".8"/>`;
    o+=`<circle cx="50" cy="50" r="${r-.5}" fill="none" stroke="#808890" stroke-opacity=".65"/><path d="M${50-r*.72} ${50-r*.52}A${r*.89} ${r*.89} 0 0 1 ${50-r*.1} ${50-r*.88}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2.4" stroke-linecap="round"/>`}
  const core=kind==='spool'?'#b9bcc0':'#b78d5c';
  o+=`<circle cx="50" cy="50" r="${r0}" fill="${core}" stroke="#000" stroke-opacity=".3"/><circle cx="50" cy="50" r="${kind==='refill'?15:9}" fill="#777" stroke="#000" stroke-opacity=".3"/>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${o}</svg>`}
function hsl(h){const[r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255),M=Math.max(r,g,b),m=Math.min(r,g,b),d=M-m,l=(M+m)/2;
  let H=0;if(d)H=M===r?((g-b)/d+6)%6:M===g?(b-r)/d+2:(r-g)/d+4;return[H*60,d?d/(1-Math.abs(2*l-1)):0,l,d]}
function family(h){const[H,,l,d]=hsl(h);if(d<.1)return l>.85?'White':l<.2?'Black':'Grey';if(l<.1)return'Black';
  if(l>.8&&H>300)return'Pink';if(H>=12&&H<50&&l<.4)return'Brown';
  return H<12||H>=350?'Red':H<42?'Orange':H<68?'Yellow':H<170?'Green':H<255?'Blue':H<295?'Purple':'Pink'}
const colorKey=f=>FAM.indexOf(family(f.hex))*1000+hsl(f.hex)[2]*100;
const short=(id,f)=>f.min>0&&grams(stockOf(id))<f.min&&(f.stocked||[...S.spools.values()].some(s=>s.fid===id));
const buyQty=(id,f)=>Math.max(1,Math.ceil((f.min-grams(stockOf(id)))/f.net));
const buyList=()=>[...S.filaments].filter(([id,f])=>!f.ordered&&(f.want||short(id,f))).sort(([,a],[,b])=>full(a).localeCompare(full(b)));
const onOrder=()=>[...S.filaments].filter(([,f])=>f.ordered);
