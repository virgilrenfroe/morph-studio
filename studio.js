import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
const $=id=>document.getElementById(id), val=id=>+$(id).value;
let statusTimer;
const status=m=>{const e=$('status');e.textContent=m;e.classList.remove('quiet');clearTimeout(statusTimer);statusTimer=setTimeout(()=>e.classList.add('quiet'),7000);};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;
try{renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,preserveDrawingBuffer:true});}
catch(e){$('fallback').hidden=false;status('WebGL is not available in this browser.');throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene(), camera=new T.PerspectiveCamera(38,1,.05,100);
camera.position.set(4.2,2.4,10.2);
const controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;controls.target.set(0,-.55,0);controls.minDistance=3;controls.maxDistance=14;controls.maxPolarAngle=1.62;
const hemi=new T.HemisphereLight(0xcbdfff,0x33283e,2);
const keyLight=new T.DirectionalLight(0xffdbba,4);keyLight.position.set(3,5,4);
const rim=new T.DirectionalLight(0x819fff,3);rim.position.set(-4,2,-2);
scene.add(hemi,keyLight,rim);
const group=new T.Group();scene.add(group);
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new T.Vector2(1,1),.9,.4,.8);composer.addPass(bloom);composer.addPass(new OutputPass());
let mesh,wire,material,baseWeights=[],names=[],keys=[],playing=false,playhead=0,imported=[],sourceLabel='',recording=false;
let sim=0,elapsed=0,last=performance.now(),echoClock=0,emitCarry=0,shader;
const budget=1200,particles=[];
let glitchT=0,glitchI=0,glitchV=0;
const effects=['Weight jitter','Wobble','Breathing blend','Surface shiver','Glitch','Echo'];
const motion={};
for(const name of effects){
 const box=document.createElement('div');box.innerHTML='<label>'+name+' amount<input type="range" min="0" max="1" step=".01" value="0"></label><label>Speed<input type="range" min=".1" max="6" step=".1" value="1"></label>';
 $('motion').append(box);const inputs=box.querySelectorAll('input');motion[name]={amount:inputs[0],speed:inputs[1]};
}
const maps=[];
for(const band of ['Bass','Mids','Treble']){
 const box=document.createElement('label');box.innerHTML=band+' <select></select><input aria-label="'+band+' sensitivity" type="range" min="0" max="3" step=".01" value="1">';
 $('audioMaps').append(box);maps.push({select:box.querySelector('select'),gain:box.querySelector('input')});
}
const uniforms={uTime:{value:0},uShiver:{value:0},uShiverSpeed:{value:1},uHeat:{value:0},uGlow:{value:0},uGlowMode:{value:0},uGlowHeat:{value:0},uGlowSpeed:{value:1},uBeat:{value:0}};
function makeMaterial(){
 const m=new T.MeshStandardMaterial({color:$('color').value,roughness:val('roughness'),metalness:val('metalness')});
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,uniforms);
  s.vertexShader='varying float vMove; varying vec3 vLocal; uniform float uTime,uShiver,uShiverSpeed;\n'+s.vertexShader;
  s.vertexShader=s.vertexShader.replace('#include <morphtarget_vertex>','#include <morphtarget_vertex>\nvMove=length(transformed-position); vLocal=transformed; transformed+=normal*sin(dot(position,vec3(37.1,57.3,23.7))+uTime*32.0*uShiverSpeed)*uShiver*0.025;');
  s.fragmentShader='varying float vMove; varying vec3 vLocal; uniform float uTime,uHeat,uGlow,uGlowMode,uGlowHeat,uGlowSpeed,uBeat;\n'+s.fragmentShader;
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec3 heat=mix(vec3(0.06,0.22,0.65),vec3(1.0,0.16,0.025),clamp(vMove*1.8,0.0,1.0)); diffuseColor.rgb=mix(diffuseColor.rgb,heat,uHeat);');
  s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat t=uTime*uGlowSpeed; float g=0.0; if(uGlowMode<1.5) g=pow(max(0.0,sin(t*5.0+dot(vLocal,vec3(19.,27.,13.)))),12.); else if(uGlowMode<2.5) g=0.5+0.5*sin(t*3.); else if(uGlowMode<3.5) g=pow(max(0.,sin(vLocal.y*5.-t*4.)),8.); else if(uGlowMode<4.5) g=uBeat; else{float spread=.5+.5*cos(t*.35);g=pow(max(0.,sin(t*3.+dot(vLocal,vec3(19.,27.,13.))*spread)),10.);} g*=mix(1.,clamp(vMove*2.,0.,1.),uGlowHeat); totalEmissiveRadiance+=diffuseColor.rgb*g*uGlow;');
  shader=s;
 };
 return m;
}
function builtGeometry(type){
 let g=type==='Torus'?new T.TorusGeometry(.82,.33,32,72):new T.SphereGeometry(1,64,40);
 const p=g.attributes.position,v=new T.Vector3();
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i);
  if(type==='Rounded cube'){const k=Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z));v.multiplyScalar(.82/(.3+.7*k));}
  if(type==='Creature'){v.x*=.82;v.y*=1.12;v.z*=.78;const cheek=Math.exp(-((Math.abs(v.x)-.45)**2+(v.y+.15)**2)*16);v.z+=cheek*.18*Math.max(0,v.z);}
  p.setXYZ(i,v.x,v.y,v.z);
 }
 g.computeVertexNormals();
 names=type==='Creature'?['Smile','Blink','Brow raise','Puff','Twist']:['Twist','Bulge','Spikes','Squash','Melt'];
 g.morphTargetsRelative=true;g.morphAttributes.position=[];
 for(let n=0;n<names.length;n++){
  const a=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){
   const b=new T.Vector3().fromBufferAttribute(p,i),q=b.clone();
   if(type==='Creature'&&n<3){
    const front=Math.max(0,b.z),side=Math.exp(-((Math.abs(b.x)-.35)**2)*22);
    if(n===0){q.y+=.25*front*side*Math.exp(-((b.y+.25)**2)*18);q.x*=1+.13*front;}
    if(n===1)q.y+=(.34-b.y)*.9*front*side*Math.exp(-((b.y-.34)**2)*45);
    if(n===2)q.y+=.28*front*side*Math.exp(-((b.y-.58)**2)*30);
   }else{
    const mode=type==='Creature'?n===3?1:0:n;
    if(mode===0)q.applyAxisAngle(new T.Vector3(0,1,0),b.y*1.6);
    if(mode===1)q.multiplyScalar(1+.42*Math.exp(-b.y*b.y*4));
    if(mode===2)q.multiplyScalar(1+.22*Math.sin(b.x*13)*Math.sin(b.y*13)*Math.sin(b.z*13));
    if(mode===3){q.y*=.42;q.x*=1.25;q.z*=1.25;}
    if(mode===4){q.y-=.4*(1-b.y*.5);q.x*=1+.38*(1-b.y)*.5;q.z*=1+.38*(1-b.y)*.5;}
   }
   q.sub(b);a.set([q.x,q.y,q.z],i*3);
  }
  const target=new T.Float32BufferAttribute(a,3);target.name=names[n];g.morphAttributes.position.push(target);
 }
 return g;
}
const mk=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
/* ---------- dope sheet ---------- */
let selKey=-1,bars=[];
const rowsEl=$('rows'),sheet=$('sheet');
function updateBars(){const top=$('exaggerate').checked?2:1;bars.forEach((b,i)=>b.style.setProperty('--w',Math.min(1,Math.abs(baseWeights[i]||0)/top).toFixed(3)));}
function drawKeys(){
 const dur=val('duration')||5;sheet.style.setProperty('--dur',dur);
 const ruler=$('ruler');ruler.replaceChildren();
 for(let i=0;i<=dur;i++){const t=mk('i','',i+'s');t.style.left=(i/dur*100)+'%';ruler.append(t);}
 rowsEl.replaceChildren();bars=[];
 const sumRow=mk('div','drow sum'),st=mk('div','tr');sumRow.append(mk('span','rn','KEYS'),st);
 if(!keys.length)st.append(mk('span','empty','Press Set key to record the mix at the playhead.'));
 keys.forEach((k,i)=>{const d=mk('button','dia'+(i===selKey?' sel':''));d.type='button';d.style.left=(k.t*100)+'%';d.title='Key at '+(k.t*dur).toFixed(2)+' seconds. Drag to move it. Press Delete to remove it.';d.setAttribute('aria-label','Key at '+(k.t*dur).toFixed(2)+' seconds');wireKey(d,i,st);st.append(d);});
 rowsEl.append(sumRow);
 names.forEach((n,r)=>{
  const row=mk('div','drow'),rn=mk('span','rn',n),em=mk('em');rn.append(em);bars.push(em);const tr=mk('div','tr');
  keys.forEach(k=>{const w=k.w[r]||0,d=mk('span','dia');d.style.left=(k.t*100)+'%';d.style.setProperty('--a',(.12+.88*Math.min(1,Math.abs(w))).toFixed(2));d.style.pointerEvents='none';tr.append(d);});
  row.append(rn,tr);rowsEl.append(row);
 });
 rowsEl.querySelectorAll('.tr').forEach(scrubTrack);
 updateBars();$('delKey').disabled=selKey<0||selKey>=keys.length;
}
function scrubTrack(tr){
 let down=false;const set=e=>{const r=tr.getBoundingClientRect();$('time').value=T.MathUtils.clamp((e.clientX-r.left)/r.width,0,1);$('time').oninput();};
 tr.addEventListener('pointerdown',e=>{if(e.target.closest('.dia'))return;down=true;tr.setPointerCapture(e.pointerId);set(e);});
 tr.addEventListener('pointermove',e=>{if(down)set(e);});tr.addEventListener('pointerup',()=>down=false);tr.addEventListener('pointercancel',()=>down=false);
}
function wireKey(d,i,track){
 let drag=null;
 d.addEventListener('pointerdown',e=>{e.stopPropagation();d.setPointerCapture(e.pointerId);drag={x:e.clientX,moved:false};selKey=i;playhead=keys[i].t;baseWeights=[...keys[i].w];updateMixer();
  rowsEl.querySelectorAll('.sum .dia').forEach((x,j)=>x.classList.toggle('sel',j===i));$('delKey').disabled=false;});
 d.addEventListener('pointermove',e=>{if(!drag)return;if(Math.abs(e.clientX-drag.x)>3)drag.moved=true;if(drag.moved){const r=track.getBoundingClientRect(),t=T.MathUtils.clamp((e.clientX-r.left)/r.width,0,1);keys[i].t=t;d.style.left=(t*100)+'%';playhead=t;}});
 const end=()=>{if(drag?.moved){const key=keys[i];keys.sort((a,b)=>a.t-b.t);selKey=keys.indexOf(key);drawKeys();}drag=null;};
 d.addEventListener('pointerup',end);d.addEventListener('pointercancel',end);
 d.addEventListener('keydown',e=>{if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();keys.splice(i,1);selKey=-1;drawKeys();$('addKey').focus();}if(e.key==='Enter'||e.key===' '){e.preventDefault();selKey=i;playhead=keys[i].t;baseWeights=[...keys[i].w];updateMixer();drawKeys();}});
}
$('delKey').onclick=()=>{if(selKey>=0&&selKey<keys.length){keys.splice(selKey,1);selKey=-1;drawKeys();}};
/* ---------- shape carousel ---------- */
const ringEl=$('ring'),ringNames=['Sphere','Rounded cube','Torus','Creature'],ringItems=[];
let ringPos=0,ringTarget=0,ringIdx=0,ringMoved=false,popT=0,wheelLock=0;
ringNames.forEach((n,i)=>{const b=mk('button','card');b.type='button';b.innerHTML='<i>'+String(i+1).padStart(2,'0')+'</i><b></b>';b.querySelector('b').textContent=n;b.setAttribute('aria-label','Base shape '+n);b.onclick=()=>{if(!ringMoved)chooseShape(i);};$('ringDrum').append(b);ringItems.push(b);});
function chooseShape(i){i=T.MathUtils.clamp(i,0,ringNames.length-1);ringIdx=i;ringTarget=i;if($('shape').value!==ringNames[i]||!$('meshLabel').hidden){$('shape').value=ringNames[i];$('shape').onchange();}}
function syncRing(){const i=ringNames.indexOf($('shape').value);if(i>=0){ringIdx=i;ringTarget=i;}}
$('shape').addEventListener('change',syncRing);
{
 let down=null;
 ringEl.addEventListener('wheel',e=>{e.preventDefault();const now=performance.now();if(now<wheelLock)return;wheelLock=now+260;chooseShape(ringIdx+Math.sign(e.deltaY||e.deltaX));},{passive:false});
 ringEl.addEventListener('pointerdown',e=>{down={x:e.clientX,p:ringTarget};ringMoved=false;});
 ringEl.addEventListener('pointermove',e=>{if(!down)return;const dx=e.clientX-down.x;if(Math.abs(dx)>8)ringMoved=true;if(ringMoved){ringTarget=T.MathUtils.clamp(down.p-dx/120,0,ringNames.length-1);ringPos=ringTarget;}});
 const up=()=>{if(down&&ringMoved)chooseShape(Math.round(ringTarget));down=null;setTimeout(()=>ringMoved=false,30);};
 ringEl.addEventListener('pointerup',up);ringEl.addEventListener('pointercancel',up);ringEl.addEventListener('pointerleave',up);
 ringEl.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowDown'){e.preventDefault();chooseShape(ringIdx+1);}if(e.key==='ArrowLeft'||e.key==='ArrowUp'){e.preventDefault();chooseShape(ringIdx-1);}});
}
function ringFrame(){
 ringPos+=(ringTarget-ringPos)*.16;if(Math.abs(ringTarget-ringPos)<.002)ringPos=ringTarget;
 const R=Math.min(ringEl.clientWidth*.4,300);
 ringItems.forEach((b,i)=>{const t=i-ringPos,a=t*.55,c=Math.cos(a);
  b.style.transform='translate3d('+(R*Math.sin(a))+'px,0,'+(R*c-R)+'px) rotateY('+(a*57.2958)+'deg)';
  const o=Math.max(0,Math.min(1,c*2-.6));b.style.opacity=o.toFixed(3);b.style.pointerEvents=o<.15?'none':'auto';b.style.zIndex=String(50-Math.round(Math.abs(t)*4));b.classList.toggle('front',Math.abs(t)<.5&&$('meshLabel').hidden);});
}
/* ---------- accordion and sheet ---------- */
document.querySelectorAll('.sec .head').forEach(h=>{h.onclick=()=>{const sec=h.parentElement,open=!sec.classList.contains('open');document.querySelectorAll('.sec.open').forEach(x=>{x.classList.remove('open');x.querySelector('.head').setAttribute('aria-expanded','false');});if(open){sec.classList.add('open');h.setAttribute('aria-expanded','true');}};});
const deck=$('deck');
{
 const handle=$('handle');let y0=null,was=false;const peek=()=>parseFloat(getComputedStyle(deck).getPropertyValue('--peek'))||80;
 handle.addEventListener('pointerdown',e=>{y0=e.clientY;was=deck.classList.contains('open');deck.style.transition='none';handle.setPointerCapture(e.pointerId);});
 handle.addEventListener('pointermove',e=>{if(y0===null)return;const max=deck.offsetHeight-peek(),off=Math.max(0,Math.min(max,(was?0:max)+e.clientY-y0));deck.style.transform='translateY('+off+'px)';});
 const end=e=>{if(y0===null)return;handle._t=true;const dy=e.clientY-y0,moved=Math.abs(dy)>8;deck.style.transition='';deck.style.transform='';deck.classList.toggle('open',moved?(was?dy<50:dy<-50):!was);y0=null;};
 handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);
 handle.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();deck.classList.toggle('open');}});
 new MutationObserver(()=>{const o=deck.classList.contains('open');document.body.classList.toggle('deckopen',o);wordMat.opacity=o&&innerWidth<innerHeight?.18:1;}).observe(deck,{attributes:true,attributeFilter:['class']});
 handle.addEventListener('click',()=>{if(!handle._t)deck.classList.toggle('open');handle._t=false;});
}
/* ---------- turntable, backdrop type ---------- */
const themes={
 'Cobalt':{bg:0x1d2cf0,key:0xfff1e4,rim:0x9db0ff,ki:3.6,ri:2.2,hemi:1.7,sky:0xd6deff,ground:0x1a1f6e,bloom:false,ui:'dark',t1:'#ffffff'},
 'Studio white':{bg:0xe6e9ef,key:0xffffff,rim:0xd9edff,ki:4,ri:2,hemi:1.7,sky:0xffffff,ground:0x9aa4b5,bloom:false,ui:'light',t1:'#07081a'},
 'Night neon':{bg:0x04040c,key:0xe85cff,rim:0x20e5ff,ki:4,ri:4,hemi:1.2,sky:0x7a7aff,ground:0x08091a,bloom:true,ui:'dark',t1:'#19e3ff'},
 'Overcast':{bg:0x7f8a96,key:0xe4edff,rim:0xc4d1dc,ki:1.5,ri:1,hemi:3,sky:0xe6edf5,ground:0x56606b,bloom:false,ui:'dark',t1:'#ffffff'}
};
const discTop=-1.32,table=new T.Group();scene.add(table);
function ticksTexture(){
 const c=document.createElement('canvas');c.width=c.height=1024;const x=c.getContext('2d');x.translate(512,512);x.strokeStyle='#07081a';x.fillStyle='#07081a';
 for(let d=0;d<360;d+=2){const big=d%10===0,a=d*Math.PI/180;x.lineWidth=big?5:2;x.beginPath();x.moveTo(Math.sin(a)*(big?458:480),-Math.cos(a)*(big?458:480));x.lineTo(Math.sin(a)*500,-Math.cos(a)*500);x.stroke();}
 x.font='500 30px "IBM Plex Mono",monospace';x.textAlign='center';x.textBaseline='middle';
 for(let d=0;d<360;d+=30){const a=d*Math.PI/180;x.save();x.translate(Math.sin(a)*420,-Math.cos(a)*420);x.rotate(a);x.fillText(String(d),0,0);x.restore();}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
{
 const disc=new T.Mesh(new T.CylinderGeometry(2.25,2.3,.14,96),new T.MeshStandardMaterial({color:0xe9ecf4,roughness:.45,metalness:.1}));disc.position.y=discTop-.07;
 const ticks=new T.Mesh(new T.CircleGeometry(2.25,96),new T.MeshBasicMaterial({map:ticksTexture(),transparent:true,depthWrite:false,toneMapped:false}));ticks.rotation.x=-Math.PI/2;ticks.position.y=discTop+.003;
 const base=new T.Mesh(new T.CylinderGeometry(1.5,1.75,.34,64),new T.MeshStandardMaterial({color:0x0b0c18,roughness:.6}));base.position.y=discTop-.31;
 const stripe=new T.Mesh(new T.CylinderGeometry(2.31,2.31,.035,96),new T.MeshStandardMaterial({color:0xff5a1f,roughness:.4,emissive:0xff5a1f,emissiveIntensity:.3}));stripe.position.y=discTop-.14;
 table.add(disc,ticks,base,stripe);
}
const wordMat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false,fog:false,side:T.DoubleSide}),word=new T.Mesh(new T.PlaneGeometry(1,1),wordMat);scene.add(word);
let wordKey='';
const camStart=camera.position.clone(),wordHome=controls.target.clone().add(controls.target.clone().sub(camStart).normalize().multiplyScalar(-1).negate().multiplyScalar(4.4)).add(new T.Vector3(0,innerWidth<innerHeight?2.5:1.5,0));
function drawWord(){
 const th=themes[$('light').value]||themes.Cobalt,tall=innerWidth<innerHeight,k=[$('light').value,tall,document.fonts?.status].join('|');if(k===wordKey)return;wordKey=k;
 const c=document.createElement('canvas'),w=2048,h=512;c.width=w;c.height=h;const x=c.getContext('2d');
 x.font='400 400px "Archivo Black","Arial Black",Impact,sans-serif';const mw=x.measureText('MORPH').width,size=Math.floor(400*Math.min(1,(tall?1960:1960)/mw));
 x.font='400 '+size+'px "Archivo Black","Arial Black",Impact,sans-serif';x.textAlign='center';x.textBaseline='middle';x.translate(w/2,h/2);x.fillStyle=th.t1;x.fillText('MORPH',0,size*.04);
 wordMat.map?.dispose();wordMat.map=new T.CanvasTexture(c);wordMat.map.colorSpace=T.SRGBColorSpace;wordMat.map.anisotropy=4;wordMat.needsUpdate=true;
 const ww=tall?7.4:10;word.scale.set(ww,ww/4,1);word.position.copy(wordHome);word.lookAt(camStart);
}
document.fonts?.load('400 120px "Archivo Black"').then(()=>{wordKey='';drawWord();}).catch(()=>{});
/* ---------- placing the form between the panels ---------- */
let lastBox='',frameN=0;
function applyOffset(){
 const W=innerWidth,H=innerHeight,mobile=matchMedia('(max-width:720px)').matches;let fr=W,fb=H;const rr=ringEl.getBoundingClientRect();
 if(mobile)fb=deck.getBoundingClientRect().top;else{fr=$('panel').getBoundingClientRect().left;fb=$('dope').getBoundingClientRect().top;}
 const cx=fr/2-W/2,cy=(rr.bottom+fb)/2-H/2,key=[W,H,Math.round(cx),Math.round(cy)].join();if(key===lastBox)return;lastBox=key;
 camera.setViewOffset(W,H,-cx,-cy,W,H);camera.updateProjectionMatrix();
}

const echoes=[];
function clearEchoes(){for(const e of echoes){group.remove(e.mesh);e.mesh.material.dispose();}echoes.length=0;}
function install(next,keep=false){
 clearEchoes();
 if(mesh){group.remove(mesh);group.remove(wire);mesh.geometry.dispose();material.dispose();wire.material.dispose();}
 mesh=next;mesh.name='MorphForm';material=makeMaterial();mesh.material=material;mesh.updateMorphTargets();group.add(mesh);
 wire=new T.Mesh(mesh.geometry,new T.MeshBasicMaterial({color:0xe7fbff,wireframe:true,transparent:true,opacity:.23,depthWrite:false}));
 wire.morphTargetInfluences=mesh.morphTargetInfluences;group.add(wire);
 names=mesh.geometry.morphAttributes.position.map((a,i)=>Object.keys(mesh.morphTargetDictionary).find(k=>mesh.morphTargetDictionary[k]===i)||a.name||'Target '+(i+1));
 baseWeights=names.map(()=>0);if(!keep)keys=[];playing=false;$('play').textContent='Play';playhead=0;
 $('weights').replaceChildren();
 names.forEach((name,i)=>{
  const label=document.createElement('label'),head=document.createElement('span'),out=document.createElement('output'),input=document.createElement('input');
  head.append(document.createTextNode(name),out);input.type='range';input.min=0;input.max=1;input.step=.001;input.value=0;
  input.oninput=()=>{baseWeights[i]=+input.value;updateMixer();};label.append(head,input);$('weights').append(label);
 });
 maps.forEach((m,j)=>{m.select.replaceChildren();names.forEach((n,i)=>m.select.add(new Option(n,i)));m.select.value=String(j%names.length);});
 wobble=names.map(()=>0);velocity=names.map(()=>0);updateMixer();drawKeys();particles.length=0;popT=performance.now();status(sourceLabel?sourceLabel+' is loaded.':'Ready. Drag the form to orbit it.');
}
function updateMixer(){
 const sliders=$('weights').querySelectorAll('input'),outs=$('weights').querySelectorAll('output');
 sliders.forEach((s,i)=>{s.min=$('exaggerate').checked?-1:0;s.max=$('exaggerate').checked?2:1;s.value=baseWeights[i];outs[i].value=baseWeights[i].toFixed(3);});
 $('formula').textContent='Final = base + '+names.map((n,i)=>baseWeights[i].toFixed(2)+' × Δ'+n).join(' + ');updateBars();
}
function clampWeights(){baseWeights=baseWeights.map(w=>T.MathUtils.clamp(w,$('exaggerate').checked?-1:0,$('exaggerate').checked?2:1));updateMixer();}
$('exaggerate').onchange=clampWeights;
$('shape').onchange=()=>{sourceLabel='';$('meshLabel').hidden=true;install(new T.Mesh(builtGeometry($('shape').value)));};
let wobble=[],velocity=[];
install(new T.Mesh(builtGeometry('Sphere')));
$('shuffle').onclick=()=>{baseWeights=names.map(()=>Math.random());updateMixer();};
$('reset').onclick=()=>{playing=false;$('play').textContent='Play';keys=[];playhead=0;baseWeights.fill(0);Object.values(motion).forEach(m=>m.amount.value=0);$('glow').value='Off';$('emitter').value='Off';$('heat').checked=false;$('wire').checked=false;$('rotate').checked=true;selKey=-1;particles.length=0;clearEchoes();stopAudio();updateMixer();drawKeys();status('The weights, timeline and effects are reset.');};
$('addKey').onclick=()=>{const existing=keys.find(k=>Math.abs(k.t-playhead)<.005);if(existing)existing.w=[...baseWeights];else if(keys.length<6)keys.push({t:playhead,w:[...baseWeights]});else return status('Six keys is the maximum. Remove a key to add another.');keys.sort((a,b)=>a.t-b.t);selKey=keys.findIndex(k=>Math.abs(k.t-playhead)<.005);drawKeys();};
$('clearKeys').onclick=()=>{keys=[];selKey=-1;drawKeys();};
$('time').oninput=()=>{playhead=val('time');if(keys.length)baseWeights=sample(playhead);updateMixer();};
$('duration').onchange=()=>{$('duration').value=T.MathUtils.clamp(val('duration')||5,2,12);drawKeys();};
$('play').onclick=()=>{playing=!playing;$('play').textContent=playing?'Pause':'Play';};
function curve(t){
 if($('curve').value==='Linear')return t;
 if($('curve').value==='Ease')return t*t*(3-2*t);
 const c=1.70158;return 1+(c+1)*(t-1)**3+c*(t-1)**2;
}
function sample(t){
 if(!keys.length)return [...baseWeights];
 if(keys.length===1)return [...keys[0].w];
 let a,b,tt=t;
 for(let i=0;i<keys.length-1;i++)if(t>=keys[i].t&&t<=keys[i+1].t){a=keys[i];b=keys[i+1];break;}
 if(!a){if(!$('loop').checked)return [...(t<keys[0].t?keys[0]:keys.at(-1)).w];a=keys.at(-1);b={t:keys[0].t+1,w:keys[0].w};if(tt<a.t)tt++;}
 const f=curve(T.MathUtils.clamp((tt-a.t)/(b.t-a.t||1),0,1));return a.w.map((w,i)=>T.MathUtils.lerp(w,b.w[i],f));
}
$('glb').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  const gltf=await new GLTFLoader().parseAsync(await file.arrayBuffer(),'');
  gltf.scene.updateMatrixWorld(true);imported=[];
  gltf.scene.traverse(o=>{if(o.isMesh&&o.geometry.morphAttributes.position?.length)imported.push(o);});
  if(!imported.length)throw Error('This GLB file has no morph targets.');
  $('meshPick').replaceChildren();imported.forEach((m,i)=>$('meshPick').add(new Option(m.name||'Mesh '+(i+1),i)));
  $('meshLabel').hidden=false;sourceLabel='Imported '+file.name;useImported(0);
 }catch(err){status('The import failed. '+err.message);}
};
function useImported(i){
 const source=imported[i];if(source.isSkinnedMesh){status('Skinned meshes are not supported. Choose an unskinned morph mesh.');return;}
 const g=source.geometry.clone();g.applyMatrix4(source.matrixWorld);
 g.computeBoundingBox();const center=g.boundingBox.getCenter(new T.Vector3()),size=g.boundingBox.getSize(new T.Vector3()),scale=2/Math.max(size.x,size.y,size.z,.001);
 g.translate(-center.x,-center.y,-center.z);g.scale(scale,scale,scale);g.computeVertexNormals();
 const m=new T.Mesh(g);m.morphTargetDictionary={...source.morphTargetDictionary};install(m);
}
$('meshPick').onchange=()=>useImported(val('meshPick'));
let audioContext,analyser,audioElement,stream,audioURL,bins,levels=[0,0,0];
function stopAudio(){
 if(audioElement){audioElement.pause();audioElement.src='';audioElement=null;}
 stream?.getTracks().forEach(t=>t.stop());stream=null;
 audioContext?.close().catch(()=>{});audioContext=null;analyser=null;levels=[0,0,0];
 if(audioURL)URL.revokeObjectURL(audioURL);audioURL=null;
}
async function startAudio(file){
 stopAudio();audioContext=new AudioContext();await audioContext.resume();let source;
 if(file){audioElement=new Audio();audioURL=URL.createObjectURL(file);audioElement.src=audioURL;audioElement.loop=true;source=audioContext.createMediaElementSource(audioElement);source.connect(audioContext.destination);await audioElement.play();}
 else{stream=await navigator.mediaDevices.getUserMedia({audio:true});source=audioContext.createMediaStreamSource(stream);}
 analyser=audioContext.createAnalyser();analyser.fftSize=1024;source.connect(analyser);bins=new Uint8Array(analyser.frequencyBinCount);status(file?'Audio file active':'Microphone active');
}
$('mic').onclick=()=>startAudio().catch(e=>{stopAudio();status('Audio unavailable: '+e.message);});
$('audioFile').onchange=e=>{if(e.target.files[0])startAudio(e.target.files[0]).catch(err=>{stopAudio();status('Audio failed: '+err.message);});};
$('stopAudio').onclick=()=>{stopAudio();status('Audio stopped');};
function readAudio(){
 if(!analyser)return;
 analyser.getByteFrequencyData(bins);
 const hz=audioContext.sampleRate/analyser.fftSize;
 [[20,250],[250,2000],[2000,12000]].forEach(([lo,hi],j)=>{let sum=0,n=0;for(let i=Math.ceil(lo/hz);i<Math.min(bins.length,hi/hz);i++){sum+=bins[i];n++;}levels[j]=n?sum/n/255:0;});
}

const pp=new Float32Array(budget*3),pc=new Float32Array(budget*4);
const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pp,3));pg.setAttribute('color',new T.BufferAttribute(pc,4));pg.setDrawRange(0,0);
const dot=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(.35,'#ffffffaa');g.addColorStop(1,'#fff0');x.fillStyle=g;x.fillRect(0,0,64,64);return new T.CanvasTexture(c);})();
const pm=new T.PointsMaterial({size:.045,map:dot,vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
const points=new T.Points(pg,pm);points.frustumCulled=false;scene.add(points);
const temp=new T.Vector3();
function emit(dt){
 const type=$('emitter').value,life=val('life');
 emitCarry=type==='Off'?0:emitCarry+dt*val('rate');
 while(emitCarry>=1&&particles.length<budget){
  emitCarry--;const i=Math.floor(Math.random()*mesh.geometry.attributes.position.count);
  mesh.getVertexPosition(i,temp);mesh.localToWorld(temp);
  const normal=new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.normal,i).transformDirection(mesh.matrixWorld);
  const speed=type==='Sparks'?1.8:type==='Fire'?.7:.18;
  particles.push({p:temp.clone(),v:normal.multiplyScalar(speed).add(new T.Vector3((Math.random()-.5)*.15,.15,(Math.random()-.5)*.15)),age:0,life:life*(.6+Math.random()*.4)});
 }
 emitCarry=Math.min(emitCarry,1);
 const col=new T.Color($('particleColor').value);
 for(let i=particles.length-1;i>=0;i--){
  const p=particles[i];p.age+=dt;if(p.age>=p.life){particles.splice(i,1);continue;}
  if(type==='Sparks')p.v.y-=dt*1.4;
  else p.v.y+=dt*(type==='Bubbles'?.2:type==='Pollen'?.01:.12);
  p.p.addScaledVector(p.v,dt);
 }
 particles.forEach((p,i)=>{p.p.toArray(pp,i*3);const fade=Math.pow(1-p.age/p.life,.6)*(type==='Mist'||type==='Smoke'?.4:1);pc[i*4]=col.r;pc[i*4+1]=col.g;pc[i*4+2]=col.b;pc[i*4+3]=fade;});
 pm.size=({Smoke:.34,Mist:.26,Fire:.2,Sparks:.09,Embers:.1,Bubbles:.12,Pollen:.085})[type]||.06;
 pm.blending=(['Smoke','Mist','Bubbles','Pollen'].includes(type)||scene.background.getHSL({h:0,s:0,l:0}).l>.12)?T.NormalBlending:T.AdditiveBlending;
 pg.attributes.position.needsUpdate=true;pg.attributes.color.needsUpdate=true;pg.setDrawRange(0,particles.length);
}
function lighting(){
 const th=themes[$('light').value]||themes.Cobalt;
 scene.background=new T.Color(th.bg);keyLight.color.setHex(th.key);rim.color.setHex(th.rim);keyLight.intensity=th.ki;rim.intensity=th.ri;hemi.intensity=th.hemi;hemi.color.setHex(th.sky);hemi.groundColor.setHex(th.ground);bloom.enabled=th.bloom;
 document.body.dataset.theme=th.ui;document.body.style.background='#'+new T.Color(th.bg).getHexString();wordKey='';drawWord();
}
$('light').onchange=lighting;
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);composer.setSize(w,h);camera.aspect=w/h;lastBox='';applyOffset();wordKey='';drawWord();}
addEventListener('resize',resize);resize();
function render(){composer.render();}
function save(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
$('png').onclick=()=>{
 try{const size=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio();renderer.setPixelRatio(val('pngScale'));renderer.setSize(size.x,size.y,false);composer.setPixelRatio(val('pngScale'));composer.setSize(size.x,size.y);render();renderer.domElement.toBlob(b=>{if(b)save(b,'morph-studio.png');else status('PNG capture failed');});renderer.setPixelRatio(ratio);composer.setPixelRatio(ratio);resize();status('PNG captured');}catch(e){status('PNG failed: '+e.message);}
};
$('webm').onclick=()=>{
 if(recording)return;
 if(!window.MediaRecorder||!renderer.domElement.captureStream)return status('This browser cannot record canvas WebM.');
 const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));if(!mime)return status('WebM recording is unsupported in this browser.');
 const chunks=[],stream=renderer.domElement.captureStream(30);
 try{
  const recorder=new MediaRecorder(stream,{mimeType:mime});recording=true;playhead=0;playing=true;$('play').textContent='Pause';$('webm').disabled=true;
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorder.onstop=()=>{save(new Blob(chunks,{type:mime}),'morph-loop.webm');stream.getTracks().forEach(t=>t.stop());recording=false;$('webm').disabled=false;status('WebM saved');};
  recorder.onerror=()=>status('Recording failed');
  recorder.start();status('Recording one loop. Keep this tab visible.');setTimeout(()=>{if(recorder.state!=='inactive')recorder.stop();},val('duration')*1000);
 }catch(e){stream.getTracks().forEach(t=>t.stop());recording=false;$('webm').disabled=false;status('Recording failed: '+e.message);}
};
$('exportGlb').onclick=async()=>{
 try{
  const out=new T.Mesh(mesh.geometry.clone(),new T.MeshStandardMaterial({color:$('color').value,roughness:val('roughness'),metalness:val('metalness')}));
  out.name='MorphForm';out.morphTargetDictionary={...mesh.morphTargetDictionary};out.morphTargetInfluences=[...baseWeights];
  const animations=[];
  if(keys.length){const times=[],values=[];for(let i=0;i<=120;i++){const t=i/120;times.push(t*val('duration'));values.push(...sample(t));}animations.push(new T.AnimationClip('Morph loop',val('duration'),[new T.NumberKeyframeTrack('MorphForm.morphTargetInfluences',times,values)]));}
  const data=await new GLTFExporter().parseAsync(out,{binary:true,animations,onlyVisible:true});save(new Blob([data],{type:'model/gltf-binary'}),'morph-studio.glb');out.geometry.dispose();out.material.dispose();status('GLB exported');
 }catch(e){status('GLB export failed: '+e.message);}
};
const settingIds=['shape','exaggerate','duration','curve','loop','color','roughness','metalness','light','heat','wire','rotate','glow','glowAmount','glowSpeed','glowHeat','emitter','rate','life','particleColor','pngScale'];
function state(){
 const settings={};for(const id of settingIds)settings[id]=$(id).type==='checkbox'?$(id).checked:$(id).value;
 return {v:1,settings,weights:baseWeights,keys,playhead,motion:Object.fromEntries(Object.entries(motion).map(([k,m])=>[k,[+m.amount.value,+m.speed.value]])),maps:maps.map(m=>[m.select.value,+m.gain.value]),camera:camera.position.toArray(),target:controls.target.toArray(),imported:!$('meshLabel').hidden};
}
$('share').onclick=async()=>{
 if(!$('meshLabel').hidden)return status('Imported files do not fit in a share link. Export a GLB to share this mesh.');
 const data=new TextEncoder().encode(JSON.stringify(state()));const encoded=btoa(Array.from(data,b=>String.fromCharCode(b)).join(''));const url=new URL(location.href);url.searchParams.set('d',encoded);
 try{await navigator.clipboard.writeText(url.href);status('The share link is copied.');}catch{history.replaceState(null,'',url);status('The share link is now in the address bar. Copy it from there.');}
};
function restore(){
 const encoded=new URL(location.href).searchParams.get('d');if(!encoded)return;
 try{
  if(encoded.length>60000)throw Error('Link too large');
  const s=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))));
  if(s.v!==1||!s.settings)throw Error('Unsupported link');
  for(const id of settingIds){if(!(id in s.settings))continue;const e=$(id),v=s.settings[id];if(e.type==='checkbox')e.checked=!!v;else if(e.tagName==='SELECT'){if([...e.options].some(o=>o.value===String(v)))e.value=v;}else if(e.type==='color'){if(/^#[0-9a-f]{6}$/i.test(v))e.value=v;}else if(Number.isFinite(+v)){e.value=T.MathUtils.clamp(+v,+e.min||0,+e.max||12);}}
  $('shape').onchange();
  if(Array.isArray(s.weights)&&s.weights.length===names.length)baseWeights=s.weights.map(w=>Number.isFinite(w)?w:0);clampWeights();
  if(Array.isArray(s.keys))keys=s.keys.slice(0,6).filter(k=>Number.isFinite(k.t)&&k.t>=0&&k.t<=1&&Array.isArray(k.w)&&k.w.length===names.length&&k.w.every(Number.isFinite)).map(k=>({t:k.t,w:k.w.map(w=>T.MathUtils.clamp(w,-1,2))})).sort((a,b)=>a.t-b.t);
  if(s.motion)for(const [k,m]of Object.entries(motion))if(Array.isArray(s.motion[k])){m.amount.value=T.MathUtils.clamp(+s.motion[k][0]||0,0,1);m.speed.value=T.MathUtils.clamp(+s.motion[k][1]||1,.1,6);}
  if(Array.isArray(s.maps))maps.forEach((m,i)=>{if(s.maps[i]){m.select.value=String(T.MathUtils.clamp(+s.maps[i][0]||0,0,names.length-1));m.gain.value=T.MathUtils.clamp(+s.maps[i][1]||0,0,3);}});
  for(const [arr,v]of [[s.camera,camera.position],[s.target,controls.target]])if(Array.isArray(arr)&&arr.length===3&&arr.every(n=>Number.isFinite(n)&&Math.abs(n)<100))v.fromArray(arr);
  playhead=T.MathUtils.clamp(+s.playhead||0,0,1);lighting();drawKeys();status('The shared design is restored.');
 }catch(e){status('The link could not be restored. '+e.message);}
}
restore();syncRing();
if(!new URL(location.href).searchParams.get('d')&&!reduced&&names.length>=4){keys=[{t:0,w:[.5,.3,0,0,0]},{t:.5,w:[0,.1,.45,.3,.1]}];playing=true;$('play').textContent='Pause';}
lighting();drawKeys();resize();
document.addEventListener('visibilitychange',()=>{last=performance.now();});
function frame(now){
 requestAnimationFrame(frame);
 const dt=Math.min((now-last)/1000,.05);last=now;if(document.hidden)return;
 elapsed+=dt;sim+=reduced?0:dt;readAudio();
 if(playing){playhead+=dt/val('duration');if(playhead>1){if($('loop').checked)playhead%=1;else{playhead=1;playing=false;$('play').textContent='Play';}}if(keys.length){baseWeights=sample(playhead);updateMixer();}}
 $('time').value=playhead;$('timeText').value=(playhead*val('duration')).toFixed(2)+' s';
 let w=[...baseWeights];
 const amt=n=>reduced?0:+motion[n].amount.value,spd=n=>+motion[n].speed.value;
 for(let i=0;i<w.length;i++){
  w[i]+=amt('Weight jitter')*.18*(Math.sin(sim*39*spd('Weight jitter')+i*13)+.4*Math.sin(sim*71+i*3));
  const dest=Math.sin(sim*spd('Wobble')*3+i)*amt('Wobble')*.25;
  velocity[i]+=(dest-wobble[i])*70*dt;velocity[i]*=Math.exp(-5*dt);wobble[i]+=velocity[i]*dt;w[i]+=wobble[i];
 }
 const breath=amt('Breathing blend'),phase=.5+.5*Math.sin(sim*spd('Breathing blend'));
 if(w.length>1){w[0]=T.MathUtils.lerp(w[0],phase,breath);w[1]=T.MathUtils.lerp(w[1],1-phase,breath);}
 if(glitchT>0)glitchT-=dt;else if(Math.random()<dt*spd('Glitch')*2*amt('Glitch')){glitchI=Math.floor(Math.random()*w.length);glitchV=Math.random()*2*amt('Glitch');glitchT=.14;}
if(glitchT>0&&amt('Glitch')>0)w[glitchI]=glitchV;
 if(analyser)maps.forEach((m,j)=>{w[+m.select.value]=T.MathUtils.clamp(levels[j]*+m.gain.value,0,2);});
 w.forEach((v,i)=>mesh.morphTargetInfluences[i]=T.MathUtils.clamp(v,-1,2));
 material.color.set($('color').value);material.roughness=val('roughness');material.metalness=val('metalness');wire.visible=$('wire').checked;
 uniforms.uTime.value=sim;uniforms.uShiver.value=amt('Surface shiver');uniforms.uShiverSpeed.value=spd('Surface shiver');uniforms.uHeat.value=+$('heat').checked;
 uniforms.uGlow.value=$('glow').value==='Off'?0:val('glowAmount');uniforms.uGlowMode.value=$('glow').selectedIndex;uniforms.uGlowHeat.value=+$('glowHeat').checked;uniforms.uGlowSpeed.value=val('glowSpeed');uniforms.uBeat.value=levels[0];
 if($('rotate').checked&&!reduced)group.rotation.y+=dt*.2;table.rotation.y=group.rotation.y;
if(popT>0){const k=Math.min(1,(now-popT)/550),e=1-Math.pow(1-k,3)+Math.sin(k*Math.PI)*.1;group.scale.setScalar(.45+.55*e);if(k>=1){popT=0;group.scale.setScalar(1);}}
word.position.x=wordHome.x+Math.sin(elapsed*.3)*.3;$('playhead').style.setProperty('--p',playhead.toFixed(4));ringFrame();if(frameN++%8===0)applyOffset();
 group.updateMatrixWorld(true);
 echoClock+=dt;
 const ea=amt('Echo');
 if(ea&&echoClock>1/(spd('Echo')*8)){
  echoClock=0;const e=new T.Mesh(mesh.geometry,new T.MeshBasicMaterial({color:$('color').value,transparent:true,opacity:ea*.55,wireframe:true,depthWrite:false}));
  e.morphTargetInfluences=[...mesh.morphTargetInfluences];group.add(e);echoes.push({mesh:e,age:0});
  if(echoes.length>8){const old=echoes.shift();group.remove(old.mesh);old.mesh.material.dispose();}
 }
 for(let i=echoes.length-1;i>=0;i--){const e=echoes[i];e.age+=dt*spd('Echo');e.mesh.material.opacity=ea*.55*Math.max(0,1-e.age);if(e.age>=1||!ea){group.remove(e.mesh);e.mesh.material.dispose();echoes.splice(i,1);}}
 emit(reduced?0:dt);controls.update();render();
}
requestAnimationFrame(frame);
if(location.search.includes('debug'))window.__morph={get w(){return [...mesh.morphTargetInfluences]},get keys(){return keys},get playhead(){return playhead},get particles(){return particles.length},camera,group,get playing(){return playing}};
