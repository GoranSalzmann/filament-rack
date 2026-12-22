'use strict';
/* The room: a WebGL rack that follows the page's own layout. One scene unit is one CSS pixel at z = 0,
   so a spool sits exactly where its element is, and text on the page lines up with the shelf it labels. */
window.makeRoom=function(canvas,{still=false,onlost}={}){
  const T=window.THREE;if(!T)return null;
  let gl;try{gl=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})}catch{return null}
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();dead=true;onlost?.()});
  let dead=false,dark=false,W=1,VH=1,CH=1,D=1,cx=0,cy=0;
  const PAD=170,WIDE=.62,WALL=-200,SEAT=-104,FLOOD=230;
  gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap;gl.toneMapping=T.NoToneMapping;
  let raf=0,last=0,slow=0,dpr=Math.min(devicePixelRatio||1,2);
  let wallZ=WALL;const scene=new T.Scene(),cam=new T.PerspectiveCamera(28,1,50,6000);
  const key=new T.DirectionalLight(0xffffff,2.1);key.castShadow=true;key.shadow.radius=7;key.shadow.bias=-.0006;key.shadow.normalBias=1.2;
  key.shadow.mapSize.set(2048,2048);scene.add(key,key.target);
  const hemi=new T.HemisphereLight(0xffffff,0x8a8a8a,.55);scene.add(hemi);

  /* ---- light that shows up in reflections: a big window, a strip and a dim room ---- */
  let env;
  function lightRoom(){
    const s=new T.Scene(),box=(x,y,z,w,h,d,c,i)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};
    s.background=new T.Color(dark?'#2b2b2e':'#8d8e90');
    box(-7,8,6,8,5,.1,'#ffffff',dark?7:8);box(9,2,5,1.6,9,.1,'#ffffff',dark?3.4:4.5);box(0,-9,3,18,18,.1,dark?'#141416':'#6f7072',1);box(2,9,-6,9,2,.1,'#ffffff',2.4);
    const p=new T.PMREMGenerator(gl);env?.dispose();env=p.fromScene(s,.03);p.dispose();scene.environment=env.texture;
  }

  /* ---- textures ---- */
  const cv=(w,h,fn)=>{const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);return c};
  const tex=(c,srgb,ru=1,rv=1)=>{const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(ru,rv);t.anisotropy=Math.min(8,gl.capabilities.getMaxAnisotropy());if(srgb)t.colorSpace=T.SRGBColorSpace;return t};
  const LINES=8;
  const wound=cv(64,256,(x,w,h)=>{const im=x.createImageData(w,h);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){const u=i/w*Math.PI*2,v=1-(j+.5)/h,p=v*LINES+.13*Math.sin(u)+.07*Math.sin(2*u+Math.PI*2*v),t=(p-Math.floor(p))*2-1,s=Math.max(-1.5,Math.min(1.5,t/Math.sqrt(1.02-t*t)))*.9,n=Math.hypot(s,1),k=(j*w+i)*4;
      im.data[k]=128;im.data[k+1]=128+127*s/n;im.data[k+2]=128+127/n;im.data[k+3]=255}
    x.putImageData(im,0,0)});
  const nWound=tex(wound,false,3,1);
  const grooves=(x,w,h)=>{for(let j=0;j<h;j++){const p=(1-(j+.5)/h)*LINES,t=Math.abs((p-Math.floor(p))*2-1);x.fillStyle=`rgba(0,0,0,${.5*t**5})`;x.fillRect(0,j,w,1)}};
  const crinkle=cv(256,256,(x,w,h)=>{x.fillStyle='rgb(128,128,255)';x.fillRect(0,0,w,h);let r=7;const R=()=>(r=(r*16807)%2147483647)/2147483647;
    for(let i=0;i<70;i++){const a=R()*6.28,X=R()*w,Y=R()*h,l=20+R()*70;x.strokeStyle=`rgba(${128+Math.cos(a)*100|0},${128+Math.sin(a)*100|0},215,.55)`;x.lineWidth=1+R()*5;x.beginPath();x.moveTo(X,Y);x.quadraticCurveTo(X+R()*40-20,Y+R()*40-20,X+Math.sin(a)*l,Y-Math.cos(a)*l);x.stroke()}});
  const nCrinkle=tex(crinkle,false,3,2);

  /* ---- filament materials ---- */
  const mats=new Map();
  function look(f){
    const fin=(f.finish||'').toLowerCase(),mat=(f.material||'').toUpperCase(),k=[f.hex,f.hex2,fin,mat].join('|');if(mats.has(k))return mats.get(k);
    const m=new T.MeshPhysicalMaterial({color:f.hex,roughness:.46,normalMap:nWound,normalScale:new T.Vector2(1,1),envMapIntensity:.85});
    let two=null,spots=null;
    if(/PETG|PC|PVA/.test(mat))m.roughness=.26;if(/ABS|ASA|HIPS/.test(mat))m.roughness=.55;if(/CF|GF/.test(mat)){m.roughness=.85;m.specularIntensity=.5;spots=['#000000',.18,260,2]}
    if(/silk|satin|metal/.test(fin)){m.roughness=.3;m.metalness=.35;m.anisotropy=.85;m.anisotropyRotation=Math.PI/2;m.clearcoat=.25;m.clearcoatRoughness=.35}
    else if(/matte/.test(fin)){m.roughness=.95;m.specularIntensity=.25}
    else if(/gloss/.test(fin)){m.roughness=.16;m.clearcoat=.6;m.clearcoatRoughness=.1}
    else if(/transl|transp|clear/.test(fin)){m.transparent=true;m.opacity=.7;m.roughness=.1;m.clearcoat=1;m.clearcoatRoughness=.06}
    else if(/glitter|sparkle|galaxy/.test(fin)){m.roughness=.3;spots=['#ffffff',.85,420,1.5]}
    else if(/marble|stone/.test(fin))spots=['#26262a',.7,240,3];
    else if(/wood/.test(fin)){m.roughness=.95;spots=['#3a2413',.35,320,4]}
    else if(/glow/.test(fin)){m.emissive=new T.Color(f.hex);m.emissiveIntensity=dark?.55:.12}
    if(f.hex2)two=(x,w,h)=>{const q=x.createLinearGradient(0,0,w,0);for(let i=0;i<=6;i++){q.addColorStop(Math.max(0,i/6-.055),i%2?f.hex2:f.hex);q.addColorStop(Math.min(1,i/6+.055),i%2?f.hex2:f.hex)}x.fillStyle=q;x.fillRect(0,0,w,h)};
    if(spots){let r=11;const R=()=>(r=(r*16807)%2147483647)/2147483647;m.color.set('#ffffff');
      m.map=tex(cv(512,256,(x,w,h)=>{x.fillStyle=f.hex;x.fillRect(0,0,w,h);if(two)two(x,w,h);x.fillStyle=spots[0];for(let i=0;i<spots[2];i++){x.globalAlpha=spots[1]*(.35+R()*.65);const z=.5+R()*spots[3];x.beginPath();x.ellipse(R()*w,R()*h,z*(1+R()),z,R()*3,0,7);x.fill()}}),true,6,.25)}
    else m.map=tex(cv(two?512:4,256,(x,w,h)=>{x.fillStyle='#fff';x.fillRect(0,0,w,h);if(two){two(x,w,h);m.color.set('#ffffff')}grooves(x,w,h)}),true);
    m.userData.fin=fin;mats.set(k,m);return m}
  const flatLook=f=>{const m=look(f);if(!m.userData.flat){const c=m.userData.flat=m.clone();c.normalScale=new T.Vector2(.42,.42);c.anisotropy=0;c.clearcoat=0;c.metalness*=.4;c.roughness=Math.max(.5,m.roughness)}return m.userData.flat};
  const plain=(color,roughness,o={})=>new T.MeshPhysicalMaterial({color,roughness,...o});
  const SHELL={Black:plain('#202124',.42),White:plain('#efefec',.45),Clear:plain('#dfe6ea',.06,{transparent:true,opacity:.3,clearcoat:1,envMapIntensity:1.8}),Cardboard:plain('#b48a5c',.95,{specularIntensity:.3}),Reusable:plain('#c9ccd0',.35)};
  const card=plain('#ad8457',.95,{specularIntensity:.3}),strapM=plain('#e9e9e6',.5),steel=plain('#c6c8cb',.28,{metalness:.9});
  const wrapM=plain('#000000',.09,{transparent:true,opacity:.34,blending:T.AdditiveBlending,normalMap:nCrinkle,normalScale:new T.Vector2(1.1,1.1),envMapIntensity:1.5,depthWrite:false});

  /* ---- geometry, unit radius ---- */
  const flangeG=(()=>{const make=(cut)=>{const ring=[];for(let i=0;i<84;i++)ring.push(new T.Vector2(Math.cos(i/84*Math.PI*2),Math.sin(i/84*Math.PI*2)));const s=new T.Shape(ring);cut(s);s.holes=s.holes.map(h=>{const q=[];for(const c of h.curves){const n=c.isEllipseCurve?Math.max(6,Math.ceil(Math.abs(c.aEndAngle-c.aStartAngle)*9)):c.isLineCurve?1:4;for(const v of c.getPoints(n))if(!q.length||q[q.length-1].distanceTo(v)>.002)q.push(v)}if(q[0].distanceTo(q[q.length-1])<.002)q.pop();return new T.Path(q)});const g=new T.ExtrudeGeometry(s,{depth:.03,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelOffset:-.012,bevelSegments:1,curveSegments:1});g.translate(0,0,-.015);return g};
    const hole=(s,r,x=0,y=0)=>{const h=new T.Path();h.absarc(x,y,r,0,Math.PI*2,true);s.holes.push(h)};
    const slots=(n,a,b,web)=>s=>{hole(s,.215);for(let i=0;i<n;i++){const c=i/n*Math.PI*2+.3,w1=Math.PI/n-web/a,w2=Math.PI/n-web/b,h=new T.Path(),e=.05;
      h.absarc(0,0,b,c-w2+e/b,c+w2-e/b,false);h.quadraticCurveTo(Math.cos(c+w2)*b,Math.sin(c+w2)*b,Math.cos(c+w2)*(b-e),Math.sin(c+w2)*(b-e));
      h.lineTo(Math.cos(c+w1)*(a+e),Math.sin(c+w1)*(a+e));h.quadraticCurveTo(Math.cos(c+w1)*a,Math.sin(c+w1)*a,Math.cos(c+w1-e/a)*a,Math.sin(c+w1-e/a)*a);
      h.absarc(0,0,a,c+w1-e/a,c-w1+e/a,true);h.quadraticCurveTo(Math.cos(c-w1)*a,Math.sin(c-w1)*a,Math.cos(c-w1)*(a+e),Math.sin(c-w1)*(a+e));
      h.lineTo(Math.cos(c-w2)*(b-e),Math.sin(c-w2)*(b-e));h.quadraticCurveTo(Math.cos(c-w2)*b,Math.sin(c-w2)*b,Math.cos(c-w2+e/b)*b,Math.sin(c-w2+e/b)*b);s.holes.push(h)}};
    return{std:make(slots(5,.37,.9,.045)),re:make(slots(3,.52,.9,.06)),card:make(s=>{hole(s,.215);for(let i=0;i<6;i++){const a=i/6*Math.PI*2;hole(s,.15,Math.cos(a)*.62,Math.sin(a)*.62)}})}})();
  function rings(pts,seg,vs){ // spin a profile of [r,z,nr,nz] round z
    const pos=[],nor=[],uv=[],tan=[],idx=[],n=pts.length;
    for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2,c=Math.cos(a),s=Math.sin(a);pts.forEach(([r,z,nr,nz],j)=>{pos.push(c*r,s*r,z);nor.push(c*nr,s*nr,nz);uv.push(i/seg,vs[j]);tan.push(-s,c,0,1)})}
    for(let i=0;i<seg;i++)for(let j=0;j<n-1;j++){const a=i*n+j,b=a+n;idx.push(a,b,a+1,b,b+1,a+1)}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('tangent',new T.Float32BufferAttribute(tan,4));g.setIndex(idx);return g}
  const tube=(ro,ri,w)=>{const h=w/2,p=[[ri,-h,0,-1],[ro,-h,0,-1],[ro,-h,1,0],[ro,h,1,0],[ro,h,0,1],[ri,h,0,1],[ri,h,-1,0],[ri,-h,-1,0]];return rings(p,56,p.map((_,i)=>i/7))};
  const hubG=tube(.285,.215,WIDE),coreG=tube(.47,.43,WIDE*.97),wrapG=(()=>{const h=WIDE/2+.045,r=1.025,p=[[.2,-h,0,-1],[r-.05,-h,0,-1],[r-.012,-h+.015,.7,-.7],[r,-h+.05,1,0],[r,h-.05,1,0],[r-.012,h-.015,.7,.7],[r-.05,h,0,1],[.2,h,0,1]];return rings(p,48,p.map((_,i)=>i/7))})();
  const RC={spool:.29,refill:.47},RF=.95,STEPS=160,coils=new Map(),PITCH=.0245;
  const radius=(kind,fr)=>{const a=RC[kind];return Math.sqrt(a*a+Math.max(0,Math.min(1,fr))*(RF*RF-a*a))};
  function coilG(kind,fr){const q=Math.round(Math.max(0,Math.min(1,fr))*STEPS),k=kind+q;if(coils.has(k))return coils.get(k);
    const rc=RC[kind]-.01,r=radius(kind,q/STEPS),h=WIDE/2-.03,e=Math.min(.035,(r-rc)*.6),p=[[rc,-h,0,-1]];
    p.push([r-e,-h,0,-1]);for(let i=1;i<4;i++){const a=i/4*Math.PI/2;p.push([r-e+e*Math.sin(a),-h+e-e*Math.cos(a),Math.sin(a),-Math.cos(a)])}
    p.push([r,-h+e,1,0],[r,h-e,1,0]);for(let i=1;i<4;i++){const a=i/4*Math.PI/2;p.push([r-e+e*Math.cos(a),h-e+e*Math.sin(a),Math.cos(a),Math.sin(a)])}
    p.push([r-e,h,0,1],[rc,h,0,1]);let L=0;const vs=p.map((q,i)=>{if(i)L+=Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1]);return L/(LINES*PITCH)});
    const g=rings(p,88,vs);coils.set(k,g);return g}
  const swatchG=(()=>{const s=new T.Shape(),w=.98,h=.66,r=.12;s.moveTo(-w+r,-h);s.lineTo(w-r,-h);s.quadraticCurveTo(w,-h,w,-h+r);s.lineTo(w,h-r);s.quadraticCurveTo(w,h,w-r,h);s.lineTo(-w+r,h);s.quadraticCurveTo(-w,h,-w,h-r);s.lineTo(-w,-h+r);s.quadraticCurveTo(-w,-h,-w+r,-h);
    const o=new T.Path();o.absarc(0,h-.17,.085,0,Math.PI*2,true);s.holes.push(o);
    const g=new T.ExtrudeGeometry(s,{depth:.1,bevelEnabled:true,bevelThickness:.015,bevelSize:.015,bevelSegments:2,curveSegments:16});g.translate(0,-(h-.17),-.05);
    const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,(u.getX(i)+1)/6,u.getY(i)/(LINES*.075));return g})();
  const boxG=new T.BoxGeometry(1,1,1),peg=new T.CylinderGeometry(.05,.05,.6,16);peg.rotateX(Math.PI/2);

  /* ---- things on the rack ---- */
  const things=new Map();
  const spring=(o,k,to,dt,s,d)=>{const v=o.v[k]||0,a=(to-o[k])*s-v*d,nv=v+a*dt;o.v[k]=nv;o[k]+=nv*dt;if(Math.abs(nv)<.002&&Math.abs(to-o[k])<.0008){o[k]=to;o.v[k]=0;return false}return true};
  const mesh=(g,m,cast=true)=>{const x=new T.Mesh(g,m);x.castShadow=cast;x.receiveShadow=true;return x};
  function build(o){
    o.root.remove(o.tilt);const tilt=o.tilt=new T.Group(),spin=o.spin=new T.Group();o.root.add(tilt);tilt.add(spin);const fm=look(o.look);o.coil=o.wrap=o.straps=null;
    if(o.kind==='swatch'){spin.add(mesh(swatchG,flatLook(o.look)));const p=mesh(peg,steel);p.position.z=-.12;tilt.add(p);return}
    if(o.kind==='box'){const b=mesh(boxG,card);b.scale.set(1.5,1.36,1);const t=mesh(boxG,plain(o.look.hex,.35),false);t.scale.set(1.505,.17,1.005);t.position.y=.12;spin.add(b,t);return}
    const type=o.kind==='spool'?'spool':'refill';o.type=type;
    o.coil=mesh(coilG(type,o.fr),fm);spin.add(o.coil);
    if(o.kind==='refill'){spin.add(mesh(coreG,card));o.straps=new T.Group();for(let i=0;i<4;i++){const s=new T.Group();s.rotation.z=i*Math.PI/2+.5;for(let j=0;j<3;j++)s.add(mesh(boxG,strapM,false));o.straps.add(s)}spin.add(o.straps)}
    else{const sh=o.kind==='mounted'?'Reusable':SHELL[o.look.shell]?o.look.shell:'Black',m=SHELL[sh],g=o.kind==='mounted'?flangeG.re:sh==='Cardboard'?flangeG.card:flangeG.std;
      for(const z of[-WIDE/2,WIDE/2]){const f=mesh(g,m,sh!=='Clear');f.position.z=z;spin.add(f)}
      spin.add(mesh(o.kind==='mounted'?coreG:hubG,m))}
    o.wrap=mesh(wrapG,wrapM,false);o.wrap.receiveShadow=false;o.wrap.renderOrder=3;spin.add(o.wrap)}
  const sig=i=>[i.kind,i.look.hex,i.look.hex2,i.look.finish,i.look.material,i.look.shell].join('|');
  function thing(i){
    let o=things.get(i.key);
    if(!o){o={key:i.key,v:{},x:0,y:0,z:SEAT,ry:-.52,rx:0,rz:0,s:1,fr:i.frac,wr:i.sealed?1:0,a:(i.key.length*7+[...i.key].reduce((a,c)=>a+c.charCodeAt(0),0))%7,av:0,wait:0,fresh:true,root:new T.Group(),tilt:new T.Group()};o.root.add(o.tilt);things.set(i.key,o);scene.add(o.root)}
    const g=sig(i);o.kind=i.kind;o.look=i.look;o.frac=i.frac;o.sealed=!!i.sealed;o.best=!!i.up;if(o.sig!==g){o.sig=g;if(o.fresh)o.fr=i.frac;build(o)}
    return o}
  const drop=o=>{scene.remove(o.root);things.delete(o.key)};

  /* ---- wall and shelves ---- */
  const wall=new T.Mesh(new T.PlaneGeometry(1,1),plain('#fff',.96,{specularIntensity:.15}));wall.receiveShadow=true;scene.add(wall);
  const boardM=plain('#fff',.6),railM=plain('#fff',.5),glassTex=tex(cv(1024,128,(x,w,h)=>{x.clearRect(0,0,w,h);for(const[a,b,o]of[[90,60,.5],[170,16,.35],[620,120,.4],[770,20,.3]]){x.fillStyle=`rgba(255,255,255,${o})`;x.beginPath();x.moveTo(a+50,0);x.lineTo(a+50+b,0);x.lineTo(a+b-50,h);x.lineTo(a-50,h);x.fill()}}),true);
  const glassM=new T.MeshBasicMaterial({map:glassTex,transparent:true,opacity:.3,depthWrite:false});
  const boards=[];
  function board(i){let b=boards[i];if(!b){b={g:new T.Group(),top:mesh(boxG,boardM),rail:mesh(boxG,railM),glass:new T.Mesh(new T.PlaneGeometry(1,1),glassM),lid:mesh(boxG,railM)};b.g.add(b.top,b.rail,b.glass,b.lid);boards[i]=b;scene.add(b.g)}return b}

  /* ---- the colour flood, the scale and the strand ---- */
  const floodM=new T.MeshBasicMaterial({color:'#fff'}),disc=new T.Mesh(new T.CircleGeometry(1,120),floodM),discS=new T.Mesh(disc.geometry,new T.ShadowMaterial({opacity:.3}));
  discS.receiveShadow=true;disc.visible=discS.visible=false;scene.add(disc,discS);
  const fl={v:{},r:0,to:0,x:0,y:0,c:new T.Color(),ct:new T.Color()};
  const plate=new T.Group(),plateM=plain('#26272a',.35),panM=plain('#d9dbde',.22,{metalness:.7});
  const pb=mesh(boxG,plateM),pp=mesh(boxG,panM),pg=mesh(boxG,plain('#0d0f10',.08,{clearcoat:1}),false);plate.add(pb,pp,pg);plate.visible=false;scene.add(plate);const pl={v:{},y:-1,to:-1};
  const strandM=[];let strand=null,strandEl=null;
  let held=null,standEl=null,weighing=false,look0={x:0,y:0},orbit={x:0,y:0},items=[],extras=[];

  /* ---- layout ---- */
  const world=(px,py,z)=>{const f=(D-z)/D;return[(px-W/2-cx)*f+cx,cy+(-py-cy)*f]};
  function size(){W=document.documentElement.clientWidth;VH=innerHeight;CH=VH+PAD*2;gl.setPixelRatio(dpr);gl.setSize(W,CH);D=CH/2/Math.tan(14*Math.PI/180);cam.aspect=W/CH;cam.updateProjectionMatrix();
    const e=Math.max(W,CH)*.62+120,c=key.shadow.camera;c.left=-e;c.right=e;c.top=e;c.bottom=-e;c.near=10;c.far=4200;c.updateProjectionMatrix();measure()}
  const SIZES={swatch:.5,box:.42};
  function measure(){for(const i of items){const o=things.get(i.key);if(!o||!i.el)continue;const r=i.el.getBoundingClientRect(),X=r.left+r.width/2,B=r.bottom+scrollY,R=Math.min(r.width,r.height)*(SIZES[i.kind]||.47);
      o.home={x:X-W/2,y:i.kind==='swatch'?-(r.top+scrollY+R*.36):i.kind==='box'?-B+R*.7:-B+R,z:i.kind==='swatch'?wallZ+24:SEAT,s:R,ry:i.kind==='swatch'?-.12:i.kind==='box'?-.5:-.52};
      if(o.home.x*=(D-o.home.z)/D,o.fresh){o.fresh=false;Object.assign(o,o.home);if(o.enter!=='none'&&!still){if(i.kind==='swatch')o.v.rz=(Math.random()-.5)*5;else{o.x+=W*.55+Math.max(0,o.home.x);o.v.x=-300}}}}
    kick()}
  function setItems(list,bs){
    const keep=new Set(list.map(i=>i.key));items=list;wallZ=bs.length||!list.length?WALL:-44;
    for(const o of[...things.values()])if(!keep.has(o.key)&&o!==held&&!(o.exit>0)&&!extras.includes(o))drop(o);else if(!keep.has(o.key))o.home=null;
    list.forEach((i,n)=>{const o=thing(i);if(o.fresh&&o.enter!=='none')o.wait=Math.min(.5,n*.018)});
    bs.forEach((b,i)=>{const m=board(i);m.g.visible=true;m.g.position.y=-b.y;m.top.scale.set(W*1.7+400,7,-WALL);m.top.position.set(0,-3.5,WALL/2);m.rail.scale.set(W*1.7+400,b.rail,5);m.rail.position.set(0,-b.rail/2+1,-2.5);
      const gls=b.kind==='dry';m.glass.visible=m.lid.visible=gls;if(gls){m.glass.scale.set(W*1.1,b.h,1);m.glass.position.set(0,b.h/2,-4);m.lid.scale.set(W*1.7+400,7,-WALL);m.lid.position.set(0,b.h,WALL/2)}});
    for(let i=bs.length;i<boards.length;i++)boards[i].g.visible=false;
    measure()}

  /* ---- frame ---- */
  const kick=()=>{if(!raf&&!dead){raf=requestAnimationFrame(frame)}};
  function stand(){if(!standEl)return null;const r=standEl.getBoundingClientRect(),h=weighing?r.height*.8:r.height,R=Math.min(r.width*.4,h*.44),z=FLOOD+R*.75;const[x,y]=world(r.left+r.width/2,r.top+scrollY+(weighing?h-R-r.height*.035:h/2),z),f=(D-z)/D;return{x,y,z,s:R*f,rect:r,f}}
  function step(dt){
    let on=false;const st=stand();
    for(const o of things.values()){
      if(o.wait>0){o.wait-=dt;on=true;continue}
      let h=o.home,k=120,c=17;if(o.exit>0&&!st)o.exit=0;if(!h&&!(st&&(o===held||o.exit>0||extras.includes(o)))){if(o!==held)drop(o);continue}
      let ry,rx=0,rz=0;
      if(o.exit>0&&st){o.exit-=dt;h={x:st.x+o.dir*W*1.1,y:st.y,z:st.z,s:st.s};ry=-.42;k=60;if(o.exit<=0){if(o.home)Object.assign(o,o.home,{v:{}});else{drop(o);continue}}on=true}
      else if(o===held&&st){h=st;ry=(o.kind==='box'?-.45:-.42)+orbit.x+look0.x*.22;rx=orbit.y+look0.y*.14+.06;k=weighing?150:95;c=weighing?11:15}
      else if(extras.includes(o)&&st){const n=extras.indexOf(o)+1;h={x:st.x-n*st.s*.42,y:st.y+n*st.s*.1,z:st.z-n*st.s*.5,s:st.s*(1-n*.05)};ry=-.42+look0.x*.22;rx=.06}
      else if(o.drag){const[x,y]=world(o.drag.x,o.drag.y,150);h={x,y,z:150,s:o.home.s*.95};ry=-.2;rz=Math.max(-.4,Math.min(.4,-(o.v.x||0)*.0006));k=300;c=26}
      else{ry=o.home.ry;if(o.hover){h={...o.home,z:o.home.z+(o.kind==='swatch'?14:42),s:o.home.s*1.03,y:o.home.y+(o.kind==='swatch'?0:3)};ry=o.kind==='swatch'?.18:-.1}if(o.best)h={...h,z:h.z+46}}
      const x0=o.x,m=(...a)=>{if(spring(...a))on=true};
      m(o,'x',h.x,dt,k,c);m(o,'y',h.y,dt,k,c);m(o,'z',h.z,dt,k,c);m(o,'s',h.s,dt,k,c+3);m(o,'ry',ry,dt,90,12);m(o,'rx',rx,dt,90,13);m(o,'rz',rz,dt,o.kind==='swatch'?60:120,o.kind==='swatch'?2.4:13);
      m(o,'fr',o.frac,dt,130,22);m(o,'wr',o.sealed?1:0,dt,60,14);
      if(o!==held&&!o.drag&&(o.coil)&&o.home)o.a-=(o.x-x0)/o.s;
      if(o.hover&&o.coil)o.av+=(-1.1-o.av)*Math.min(1,dt*4);else if(o!==held)o.av*=Math.exp(-dt*3);
      if(o===held){o.av*=Math.exp(-dt*2.2)}else if((o.exit>0)&&o.coil)o.a-=(o.x-x0)/o.s;if(Math.abs(o.av)>.01){o.a+=o.av*dt;on=true}}
    if(fl.to||fl.r>.5){const full=Math.hypot(W,CH)*1.05;if(spring(fl,'r',fl.to?full:0,dt,fl.to?62:80,fl.to?15:17))on=true;if(fl.r<0)fl.r=0;const q=Math.min(1,dt*9);fl.c.lerp(fl.ct,q);if(Math.abs(fl.c.r-fl.ct.r)+Math.abs(fl.c.g-fl.ct.g)+Math.abs(fl.c.b-fl.ct.b)>.002)on=true;else fl.c.copy(fl.ct)}
    if(spring(pl,'y',pl.to,dt,120,17))on=true;
    return on}
  function snap(){for(let i=0;i<240;i++)step(.02)}
  function place(){
    const top=scrollY-PAD;canvas.style.transform=`translateY(${top}px)`;cy=-(scrollY+VH/2);cx=0;cam.position.set(0,cy,D);
    const near=Math.min(1,fl.r/600);key.position.set(-620+near*330,cy+900-near*220,1250+near*250);key.target.position.set(0,cy,0);wall.scale.set(W*1.8+600,CH*1.7,1);wall.position.set(0,cy,wallZ);
    const st=stand(),covered=fl.r>Math.hypot(W,CH)*.98;
    for(const o of things.values()){
      const mine=o===held||o.exit>0||extras.includes(o);o.root.visible=!(o.wait>0&&o.enter!=='none'&&!mine)&&(mine||!covered&&Math.abs(o.y-cy)<CH/2+220);if(!o.root.visible)continue;
      o.root.position.set(o.x,o.y,o.z);o.root.scale.setScalar(Math.max(.01,o.s));o.tilt.rotation.set(o.rx,o.ry,o.rz);
      if(o.coil){o.spin.rotation.z=o.a;const f=Math.max(0,Math.min(1,o.fr));o.coil.geometry=coilG(o.type,f);o.coil.visible=f>.004;
        if(o.straps){const r=radius('refill',f),a=.42;o.straps.visible=!o.look.bare;for(const s of o.straps.children){const[A,B,E]=s.children;A.scale.set(.018,.075,WIDE);A.position.set(r+.006,0,0);for(const[m,z]of[[B,1],[E,-1]]){m.scale.set(r-a+.012,.075,.016);m.position.set((r+a)/2,0,z*(WIDE/2-.018))}}}
        o.wrap.visible=o.wr>.02;o.wrap.scale.setScalar(1+(1-o.wr)*.35)}}
    for(const b of boards)if(covered&&b.g.visible)b.hid=true,b.g.visible=false;else if(!covered&&b.hid)b.hid=false,b.g.visible=true;
    wall.visible=!covered;disc.visible=discS.visible=fl.r>.5;
    if(disc.visible){const[x,y]=world(fl.x,fl.y+scrollY,FLOOD),k=covered?1:1;disc.position.set(x*k,y,FLOOD);discS.position.set(x*k,y,FLOOD+1);disc.scale.setScalar(fl.r);discS.scale.setScalar(fl.r);floodM.color.copy(fl.c)}
    plate.visible=pl.y>-.98&&!!st;
    if(plate.visible){const r=st.rect,w=Math.min(r.width*.86,st.s*2.3),h=r.height*.2,z=FLOOD+20,dz=st.s*1.5,[x,y]=world(r.left+r.width/2,r.bottom+scrollY-h/2,st.z+dz/2),f=(D-st.z-dz/2)/D,q=(pl.y)*r.height*.9;plate.position.set(x,y+q,st.z);plate.scale.setScalar(f);pb.scale.set(w,h*.84,dz);pp.scale.set(w*.94,h*.1,dz*.92);pp.position.y=h*.46;pg.scale.set(Math.min(w*.62,300),h*.5,4);pg.position.set(0,-h*.02,dz/2+.5)}
    if(strand){strand.geometry.dispose();scene.remove(strand);strand=null}
    if(strandEl&&held&&held.coil&&st&&held.fr>.004&&!weighing&&fl.r>400){
      held.root.updateMatrixWorld(true);const r=radius(held.type,held.fr),a=held.tilt.localToWorld(new T.Vector3(r+.004,0,Math.sin(held.a*.07)*WIDE*.3)),e=strandEl.getBoundingClientRect(),z=a.z,[x,y]=world(e.left+e.width/2,e.top+scrollY+6,z),b=new T.Vector3(x,y,z),dy=Math.max(30,a.y-b.y),sag=Math.max(0,1-dy/(st.s*2.4));
      const curve=new T.CubicBezierCurve3(a,new T.Vector3(a.x+4,a.y-dy*(.45+sag*.5),z),new T.Vector3(b.x-(b.x-a.x)*.1,b.y+dy*(.4-sag*.3),z),b);
      const fm=look(held.look),k=held.look.hex2||fm.map?.repeat.x===6?held.look.hex:fm.color;strand=new T.Mesh(new T.TubeGeometry(curve,40,Math.max(2.2,held.s*.015),8),plain(k,fm.roughness,{metalness:fm.metalness}));strand.castShadow=true;scene.add(strand)}
  }
  function frame(t){raf=0;if(dead)return;const dt=Math.min(.25,Math.max(.004,(t-last)/1000||.016));last=t;let on=false;
    if(still)snap();else for(let r=dt;r>0;r-=.008)on=step(Math.min(r,.008))||on;
    place();gl.render(scene,cam);api.onframe?.();if(on){kick();const ms=performance.now()-wasAt;wasAt=performance.now();slow=ms>40&&ms<60?slow+1:Math.max(0,slow-1);if(slow>24){slow=0;if(dpr>1){dpr=Math.max(1,dpr-.5);size()}else if(key.shadow.mapSize.x>1024){key.shadow.mapSize.set(1024,1024);key.shadow.map?.dispose();key.shadow.map=null}}}else last=0}
  let wasAt=0;
  function theme(d){dark=d;lightRoom();wall.material.color.set(d?'#3a3b3e':'#d3d4d5');boardM.color.set(d?'#4a4b4f':'#e4e5e6');railM.color.set(d?'#2c2d30':'#f4f4f4');key.intensity=d?1.55:1.5;hemi.intensity=d?.12:.36;hemi.groundColor.set(d?'#222':'#9a9a9a');discS.material.opacity=.2;for(const m of mats.values())if(/glow/.test(m.userData.fin))m.emissiveIntensity=d?.55:.12;glassM.opacity=d?.16:.42;kick()}

  const api={setItems,measure,size,theme,kick,
    hover(k,on){const o=things.get(k);if(o&&o.hover!==on){o.hover=on;kick()}},
    drag(k,p){const o=things.get(k);if(o){o.drag=p;kick()}},
    frac(k,f){const o=things.get(k);if(o){o.frac=f;kick()}},
    // Take a thing in hand. `item` can describe one that is not on the rack yet.
    hold(k,el,item,dir=0){if(dir&&held&&held.key!==k&&!still){held.exit=.55;held.dir=-dir}if(item){const had=things.get(k),o=thing(item);if(!had){o.fresh=false;o.enter='none';const r=el.getBoundingClientRect(),[x,y]=world(r.left+r.width/2,r.top+scrollY+r.height/2,FLOOD+200);Object.assign(o,{x,y,z:FLOOD+200,s:item.from||30})}}held=things.get(k)||null;standEl=el;orbit={x:0,y:0};const st=stand();if(dir&&held&&st&&!still){held.exit=0;Object.assign(held,{x:st.x+dir*W*.75,y:st.y,z:st.z,s:st.s});held.v={x:-dir*900};held.a+=dir*2}kick()},
    update(i){if(things.has(i.key)){thing(i);kick()}},
    letgo(){const o=held;held=null;standEl=null;strandEl=null;weighing=false;pl.to=-1;for(const e of extras)if(!e.home)drop(e);extras=[];if(o&&!(o.exit>0)&&!items.some(i=>i.key===o.key))drop(o);kick()},
    extras(n,item){while(extras.length>n){const e=extras.pop();if(!e.home)drop(e)}for(let i=0;i<n;i++){const o=thing({...item,key:'extra'+i});if(!extras.includes(o)){o.fresh=false;o.enter='none';if(held)Object.assign(o,{x:held.x,y:held.y,z:held.z-60,s:held.s*.8});extras.push(o)}}kick()},
    rename(from,to,wait=0){const o=things.get(from);if(!o)return;things.delete(from);o.key=to;o.wait=wait;things.set(to,o);extras=extras.filter(e=>e!==o)},
    flood(hex,x=W/2,y=VH/2){if(hex){fl.ct.set(hex);if(!fl.to&&fl.r<2){fl.c.copy(fl.ct);fl.x=x;fl.y=y}fl.to=1}else{fl.to=0;if(x!=null){fl.x=x;fl.y=y}}kick()},
    strand(el){strandEl=el;kick()},
    weigh(on){weighing=on;pl.to=on?0:-1;if(on&&held&&!still){held.y+=held.s*.6;held.v.y=-200}kick()},
    roll(px){if(held){const r=held.s*(held.coil?radius(held.type,held.fr):1);held.a-=px/r;held.av=-Math.min(9,Math.max(-9,px*1.4))/1;kick()}},
    flick(v){if(held){held.av=v;kick()}},
    orbit(dx,dy){orbit.x=Math.max(-1.6,Math.min(2.2,orbit.x+dx*.008));orbit.y=Math.max(-.9,Math.min(.9,orbit.y+dy*.008));kick()},
    face(){orbit={x:0,y:0};kick()},
    gaze(x,y){look0={x,y};if(held)kick()},
    at(k){const o=things.get(k);if(!o)return null;const f=D/(D-o.z);return{x:o.x*f+W/2,y:-(cy+(o.y-cy)*f)-scrollY,r:o.s*f}},
    get busy(){return!!raf},get info(){return gl.info.render}};
  theme(false);size();return api};
