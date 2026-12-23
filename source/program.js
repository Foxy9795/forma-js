import coast from './coast.json'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import catalog from './catalog.json'
const $=k=>document.getElementById(k),names=Object.keys(catalog),area=document.querySelector('article'),panel=document.querySelector('aside')
const engine=new T.WebGLRenderer({antialias:true}),canvas=engine.domElement,cam=new T.PerspectiveCamera(43,1,.05,600),scene=new T.Scene(),orbit=new OrbitControls(cam,canvas)
area.prepend(canvas);engine.setPixelRatio(Math.min(1.5,devicePixelRatio));scene.background=new T.Color('#0b152a')
scene.add(new T.HemisphereLight(0xffffff,0x879ab6,2.2))
let sun=new T.DirectionalLight(0xfff4db,2.4);sun.position.set(6,14,7);scene.add(sun)
function center(){if(globalView){cam.position.set(0,8,22);orbit.target.set(0,0,0);orbit.update();return}cam.position.set(12,12,20);orbit.target.set(0,2,0);orbit.update()}
center();$('center').onclick=center
new ResizeObserver(()=>{let w=area.clientWidth,h=area.clientHeight;if(w*h){cam.aspect=w/h;cam.updateProjectionMatrix();engine.setSize(w,h)}}).observe(area)
const input={x:0,z:0,down:false,keys:{}},ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0)
function point(e){let r=canvas.getBoundingClientRect();ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),cam);let p=ray.ray.intersectPlane(floor,new T.Vector3());if(p){input.x=p.x;input.z=p.z}}
canvas.onpointermove=point;canvas.onpointerdown=e=>{point(e);input.down=true};window.onpointerup=()=>input.down=false
window.onkeydown=e=>{if(!e.target.matches('input,textarea'))input.keys[e.key.toLowerCase()]=true};window.onkeyup=e=>delete input.keys[e.key.toLowerCase()];window.onblur=()=>{input.down=false;input.keys={}}
const loader=new GLTFLoader(),cache=new Map(),pool=[],V=T.Vector3
function load(id){
 if(cache.has(id))return cache.get(id)
 if(!Object.hasOwn(catalog,id))throw Error('Unknown model '+id.slice(0,70))
 if(cache.size>96)throw Error('Use fewer unique models per run')
 let promise=loader.loadAsync('/models/'+id+'.glb').then(file=>{
 let root=file.scene,box=new T.Box3().setFromObject(root),size=box.getSize(new V()),group=new T.Group()
 root.position.sub(box.getCenter(new V()));group.add(root)
 let holder=new T.Group();group.scale.setScalar(1/(Math.max(...size.toArray())||1));holder.add(group);return holder})
 cache.set(id,promise);return promise
}
let extras,globalView,worker,timeout,clock=0,paused=false,active='',busy=false,previous=0,controller,seq=0,drawn=false,fix
function halt(){clearTimeout(timeout);worker?.terminate();worker=null;busy=false}
function dispose(obj){scene.remove(obj);if(!obj.userData.loaded){obj.geometry?.dispose();obj.material?.dispose()}}
function clean(){clearExtras();globalView=null;$('peace').hidden=true;pool.forEach(dispose);pool.length=0;for(let p of cache.values())p.then(m=>m.traverse(x=>{x.geometry?.dispose();if(x.material){x.material.map?.dispose();x.material.dispose()}})).catch(()=>{});cache.clear()}
function fail(msg){
 halt();$('error').textContent=msg;$('status').textContent='Stopped · '+msg.slice(0,140)
 if(fix){let q=fix;fix=null;generate(q,msg,active)}else panel.hidden=false
}
function number(n){return typeof n==='number'&&Number.isFinite(n)?Math.min(5000,Math.max(-5000,n)):0}
function color(c){if(typeof c==='string'&&/^[0-9a-f]{6}$/i.test(c))return '#'+c;if(typeof c==='string'&&Object.hasOwn(T.Color.NAMES,c.toLowerCase()))return c.toLowerCase();return typeof c==='string'&&/^(?:#(?:[0-9a-f]{3}|[0-9a-f]{6})|hsl[(][0-9.,% -]+[)]|rgb[(][0-9.,% ]+[)])$/i.test(c)?c:'#79ebcd'}
function draw(raw){
 let commands=JSON.parse(raw);window.lastFrame=commands;if(!Array.isArray(commands)||commands.length>1500)throw Error('Invalid draw list')
 if(conflict(currentPrompt)&&!commands.some(c=>c[0]==='globe'))throw Error('Call globe(day,intensity,aircraft,fleets) instead of local objects.')
 if(commands.some(c=>c[0]==='globe')){
 if(!globalView)globalView=createGlobe()
 globalView(...commands.find(c=>c[0]==='globe').slice(1,5));drawn=true;fix=null;return
 }
 if(!commands.length&&!drawn&&clock>1)throw Error('Nothing drawn. Call drawing functions inside frame.')
 let cost=0
 for(let i=0;i<commands.length;i++){
 let a=commands[i];if(!Array.isArray(a))throw Error('Invalid draw call')
 if(['box','line','ball','asset'].includes(a[0])&&!a.slice(a[0]==='asset'?2:1,a[0]==='box'||a[0]==='line'?7:a[0]==='asset'?6:5).every(Number.isFinite))throw Error('Coordinates and sizes must be finite numbers.')
 const op=a[0],id=a[1],asset=op==='asset'
 if(asset&&typeof id!=='string')throw Error('Expected model ID')
 if(!['ball','box','line','mesh','asset'].includes(op))throw Error('Unknown drawing operation')
 cost+=asset?10:1;if(cost>2400)throw Error('Too many models')
 let k=asset?op+id:op,m=pool[i]
 if(m?.userData.key!==k){
 if(m)dispose(m)
 if(asset){
 m=new T.Group();m.userData.loaded=true;let generation=seq
 load(id).then(obj=>{if(generation===seq&&pool[i]===m)m.add(obj.clone())}).catch(err=>{if(generation===seq)fail('Model unavailable: '+id)})
 }else if(op==='line')m=new T.Line(new T.BufferGeometry().setFromPoints([new V(),new V()]),new T.LineBasicMaterial())
 else m=new T.Mesh(op==='box'?new T.BoxGeometry():op==='ball'?new T.SphereGeometry(1,16,10):new T.BufferGeometry(),new T.MeshStandardMaterial({side:T.DoubleSide}))
 m.userData.key=k;pool[i]=m;scene.add(m)}
 m.visible=true
 if(op==='line'||op==='mesh'){
 let p=op==='line'?a.slice(1,7):a[1]
 if(!Array.isArray(p)||p.length>36000||p.length%(op==='line'?6:9))throw Error('Mesh requires a flat triangle list')
 let g=m.geometry;if(g.attributes.position?.array.length!==p.length)g.setAttribute('position',new T.Float32BufferAttribute(p.map(number),3))
 else{g.attributes.position.array.set(p.map(number));g.attributes.position.needsUpdate=true}
 if(op==='mesh')g.computeVertexNormals();g.computeBoundingSphere();m.material.color.set(color(op==='line'?a[7]:a[2]));continue}
 let j=asset?2:1;m.position.set(number(a[j]),number(a[j+1]),number(a[j+2]));
 if(op==='box')m.scale.set(number(a[4]),number(a[5]),number(a[6]))
 else m.scale.setScalar(number(a[asset?5:4])||1)
 if(!asset)m.material.color.set(color(a[op==='box'?7:5]))
 let r=op==='box'?8:6;m.rotation.set(number(a[r]),number(a[r+1]),number(a[r+2]))
 }
 for(let i=commands.length;i<pool.length;i++)pool[i].visible=false
 if(commands.length){if(!drawn)decoration(commands);drawn=true;if(fix)inspectScene(commands);$('status').textContent='Local JavaScript · '+commands.length+' draw calls · '+(paused?'Paused':'Running')}
}

const url=URL.createObjectURL(new Blob([WORKER_JS],{type:'text/javascript'}))
let baseline,currentPrompt;let holdPause=false;function execute(source,name,retry){
 if(retry)$('examples').selectedIndex=0
 center()
 holdPause=/\b(stop|pause|freeze)\b/i.test(name)&&/\b(hold|holding|held)\b/i.test(name)&&/mouse|pointer|press/i.test(name)
 baseline=null;currentPrompt=name;halt();clean();seq++;fix=retry;active=source;clock=0;drawn=false;paused=false;$('pause').textContent='Pause';$('src').value=source;$('title').textContent=name.slice(0,88);$('error').textContent='';$('status').textContent='Starting isolated runtime…'
 let w=worker=new Worker(url);busy=true
 timeout=setTimeout(()=>fail('Setup time limit exceeded'),6000)
 w.onerror=e=>{if(worker===w)fail(e.message||'Worker failed')}
 w.onmessage=({data})=>{if(worker!==w)return;clearTimeout(timeout);busy=false
 if(data.error){fail(data.error);return}
 if(data.commands)try{draw(data.commands)}catch(err){fail(err.message)}}
 w.postMessage({init:source||' '})
}
engine.setAnimationLoop(now=>{let dt=Math.min(.06,(now-previous)/1000)*parseFloat($('speed').value);previous=now
 if(worker&&!busy&&!paused&&!controller&&!(drawn&&input.down&&holdPause)){busy=true;worker.postMessage({t:clock,dt,input});clock+=dt;timeout=setTimeout(()=>fail('Step time limit exceeded'),1800)}
 if(!controller){orbit.update();engine.render(scene,cam)}})
$('toggle').onclick=()=>panel.hidden=!panel.hidden;$('close').onclick=()=>panel.hidden=true
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume':'Pause';if(paused)$('status').textContent='Paused'}
function cancel(){controller?.abort();controller=null;$('generate').textContent='Simulate'}
$('stop').onclick=()=>{cancel();halt();$('status').textContent='Stopped'}
$('reset').onclick=()=>{cancel();execute(active,$('title').textContent)}
$('run').onclick=()=>{cancel();execute($('src').value,'Edited simulation');if(innerWidth<820)panel.hidden=true}
$('save').onclick=()=>{let a=document.createElement('a');a.download='Forma.js.txt';a.href=URL.createObjectURL(new Blob([$('src').value]));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
function rank(q){
 let words=q.toLowerCase().match(/[a-z0-9]+/g)||[]
 let tokens=words.map(w=>w.length>3?w.replace(/s$/,''):w).filter(w=>w.length>=3)
 return names.map(n=>{let [kit,model]=n.toLowerCase().split('/');return [n,tokens.reduce((s,w)=>s+(model===w?20:model.split(/[-_]/).includes(w)?7:kit.split(/[-_]/).includes(w)?2:0),0)]}).sort((a,b)=>b[1]-a[1]).filter(a=>a[1]).map(a=>a[0])}
$('search').oninput=()=>{let q=$('search').value.trim();$('library').replaceChildren(...(q?names.filter(x=>x.toLowerCase().includes(q.toLowerCase())):names).slice(0,150).map(x=>new Option(x,x)))}
$('search').oninput()
$('insert').onclick=()=>{let s=$('src'),id=$('library').value;if(id)s.setRangeText('asset("'+id+'",0,1,0,2);',s.selectionStart,s.selectionEnd,'end');s.focus()}
const api=`ball(x,y,z,r,color)
box(x,y,z,w,h,d,color,rx=0,ry=0,rz=0)
globe(day,intensity,aircraft,fleets)
line(x1,y1,z1,x2,y2,z2,color)
mesh(flatTriangleXYZArray,color)
asset(id,x,y,z,size,rx=0,ry=0,rz=0)
waterStep(x,y,vx,vy) returns [x,y,vx,vy] after 0.0025s`
$('api').textContent=api
async function generate(q,issue='',old=''){
 let started=Date.now();let control=controller=new AbortController();$('generate').textContent='Cancel';halt()
 let ids=rank(q.replace(/hold (the )?mouse|mouse (button|click)|mouse down|pointer|keyboard/gi,'')).slice(0,10)
 let hint=''
 if(/solar system|planets? orbit|planetary system/i.test(q))hint='Space. No ground or assets. Draw a large yellow Sun and eight smaller differently colored planets as balls. Use an array of eight hex colors. Iterate i=0 to 7, centered on Sun, horizontal XZ circles at y=2 with increasing radii between 2 and 9. For each planet use radius 2+i and angle i*2.4 + t*1.6/Math.pow(i+1,1.2). Positive speeds only. Do not integrate. Use direct functions of time. Different planet sizes from 0.2 to 0.52. No randomness. Show all 9 spheres.'
 else if(/\bcity\b|metropolis|urban/i.test(q))hint='Write a compact city loop, under 320 tokens. Only boxes. Ground at (0,-0.1,0) size 18 x 0.2 x 18 dark charcoal. 36 stable buildings at x=3*i-7.5,z=3*j-7.5 for i,j 0..5. Each is width and depth 1.9, height 1+(i*7+j*3)%5, y=h/2. Vary colors. NO Math.random. Black ground between buildings is roads. Draw 15 tiny bright vehicles on those roads moving horizontally. For each index k use x=(t*3+k*4)%18-9 and z=(k%5-2)*3. No arrays needed. No line calls.'
 else if(/\bdam\b|spillway/i.test(q))hint='Hydraulics cross section in 3D. Water flows along +X. Use box for deep blue upstream pool on left x=-4 with surface y=4, shallow downstream river on right x=4 level y=0.5. Split gray concrete dam wall x=0 into two tall side walls leaving a central gate at z=0. Emit 140 blue balls through that gap. In frame loop use staggered age (t+i*0.03)%1.2, horizontal motion x=-0.5+5*age, falling y=Math.max(0.65,3.5-4.9*age*age), z distributed across opening. No random jitter. Show a continuous moving jet connected to both pools.'
 if(q.trim().split(/\s+/).length>10)hint='Follow the requested counts, behavior and setting. Disregard default layouts if conflicting. '
 if(hint&&!hint.startsWith('Follow')){ids=[];hint+=' Write the entire simulation yourself. Only use ball, box, line and standard JavaScript. '}
 else if(ids.length)hint='Use listed models only if relevant. Draw inside frame. '
 const compact=!issue&&/^(simulate |show )?(a |the )?whole city[.!]?$/i.test(q.trim())
 const topic=/dam/i.test(q)?'Simulate water flowing through a concrete dam in 3D. Draw two blue pools on either side of the gray dam at x=0 and a visible jet of 100 falling blue particles flowing from left to right through an opening, with gravity and staggered time using modulo.':/pendulum/i.test(q)?'A swinging pendulum suspended at (0,7,0) with gravity and a red ball on the end of a line. Use a cosine of time for the angle.':q+' '+hint
 const bodyPrompt="Write a short JavaScript function body only, under 260 tokens. Y up. Visible x,z range -8 to 8, y 0 to 8. The only globals are Math, ball(x,y,z,r,'#1133ff'), line(x1,y1,z1,x2,y2,z2,color), box(centerX,centerY,centerZ,width,height,depth,color). Colors hex strings. t seconds. No comments. "+topic
 const prefix='function frame(t,dt,input){\n'
 const small={raw:true,model:'formajs',prompt:'<|im_start|>user\n'+bodyPrompt+'<|im_end|>\n<|im_start|>assistant\n'+prefix,stream:true,options:{num_ctx:4096,num_thread:5,num_predict:450,temperature:.08,stop:['<|im_end|>','```']}}
 let src=compact?prefix:''
 const brief=conflict(q)?'World War III, a fictional global conflict. Use the globe renderer once per frame. Calculate day=floor(t/3)+1, intensity between 0.25 and 1 from a slow escalation and de-escalation cycle using Math.sin. Aircraft count between 8 and 24 and fleets between 4 and 12 proportional to intensity. Hold input.keys.c to set intensity=0 for ceasefire. Only call globe(day,intensity,aircraft,fleets). Under 150 tokens.':/water.*dam|dam.*water/i.test(q)?'Show water flowing through a dam. Four boxes: deep blue reservoir centered -4,1.8,0 size 8,3.6,8. Tailwater center 4,0.25,0 size 8,0.5,8. Two gray concrete walls at x=0,y=2.2,z=+2.5 and -2.5 each size 0.8,4.4,3. Loop 120 cyan balls through the opening using age=(t+i*0.017)%1.2, x=5*age-0.6, y=Math.max(0.6,3.3-4.9*age*age), z=0.7*Math.sin(i*13). Call ball(x,y,z,0.16,"#33ccff").':/pendulum/i.test(q)?'Pendulum swings in XY plane. Pivot (0,7,0), length 5, angle 0.7*cos(t*sqrt(9.8/5)), x=5*sin(angle), y=7-5*cos(angle), z=0. Draw a support, line and bob. Use Math.':null
 const focused={model:'formajs',stream:true,system:'Return only plain runnable JavaScript defining function frame(t,dt,input) which draws one frame at time t seconds. Use Math functions. Y up. Only globals box(centerX,centerY,centerZ,width,height,depth,color), ball(x,y,z,radius,color), line(x1,y1,z1,x2,y2,z2,color), globe(day,intensity,aircraft,fleets). Use hex colors. No markdown or comments.',prompt:q+' '+brief+(issue?' Fix: '+issue:''),options:{temperature:.09,num_thread:5,num_predict:480,num_ctx:4096}}
 let waitNotice=setInterval(()=>{if(controller===control&&src.length<=prefix.length)$('status').textContent='Waiting for local model · '+Math.floor((Date.now()-started)/1000)+'s · Cancel to stop'},1000)
 try{
 $('status').textContent=issue?'Correcting code…':'Writing JavaScript locally…'
 let res=await fetch('http://127.0.0.1:11434/api/generate',{method:'POST',signal:control.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(brief?focused:compact?small:{model:'formajs',stream:true,prompt:q+'\n'+hint+'Include only appropriate scenery. Always redraw every object, using absolute t or integrating with dt. For hold-to-pause, the host pauses automatically, do not implement that yourself. Use yaw around Y with asset(id,x,y,z,size,0,yaw,0). No unrelated drag or damping.\nAvailable asset IDs: '+(ids.join(', ')||'none')+(issue?'\nFix this code. Error: '+issue+'\n'+old.slice(0,3200):''),options:{temperature:issue?.28:.1,num_ctx:4096,num_predict:850,num_thread:5}})})
 if(!res.ok)throw Error('Check Ollama and the formajs model.')
 let reader=res.body.getReader(),dec=new TextDecoder(),buffer=''
 while(true){let {done,value}=await reader.read();buffer+=dec.decode(value,{stream:!done});let lines=buffer.split('\n');buffer=done?'':lines.pop()
 for(let line of lines)if(line.trim()){let item=JSON.parse(line);if(item.error)throw Error(item.error);src+=item.response||''}
 if(control!==controller)return
 $('status').textContent=(issue?'Repairing':'Writing')+' locally · '+src.length+' characters';$('src').value=src
 if(done)break}
 let fence=src.match(/```(?:js|javascript)?\s*([\s\S]*?)```/i)
 let js=(fence?.[1]||src).trim()
 execute(js,q,issue?null:q)
 }catch(err){if(control===controller)$('status').textContent=err.message}
 finally{clearInterval(waitNotice);if(control===controller){controller=null;$('generate').textContent='Simulate'}}
}
document.querySelector('form').onsubmit=e=>{e.preventDefault();if(controller){$('stop').click();return}generate($('q').value)}
const examples={
'Forest circuit':`// Click the ground to place a beacon. Hold Space to slow traffic.
let angle=0, beacon=null;
function frame(t,dt,input){
 angle+=dt*(input.keys[' ']?0.07:0.48);
 box(0,-.35,0,21,.65,16,'#3b8469');
 for(let i=0;i<64;i++){
  const a=i*Math.PI/32,x=7*Math.cos(a),z=5*Math.sin(a),yaw=Math.atan2(-5*Math.cos(a),-7*Math.sin(a));
  box(x,.015,z,.95,.08,2.15,'#354257',0,yaw,0);
  if(i%2===0)box(x,.07,z,.36,.04,.08,'#fce6aa',0,yaw,0);
 }
 for(let i=0;i<18;i++){
  const x=(i%9-4)*2.22,z=i<9?-6.95:6.95,size=1.4+1.3*Math.abs(Math.cos(i*8));
  asset(i%4===0?'nature/tree_cone_fall':'nature/tree_cone',x,size/2,z,size);
 }
 for(let i=0;i<5;i++){
  let a=i*1.256+angle;
  asset(i===0?'car/ambulance':i%2?'car/sedan':'car/sedan-sports',7*Math.cos(a),.52,5*Math.sin(a),1.85,0,Math.atan2(-7*Math.sin(a),5*Math.cos(a)));
 }
 for(let i=0;i<7;i++){
  const a=i*2.4,r=1+0.4*i,h=2.3+Math.sin(a);
  asset('nature/tree_default',r*Math.cos(a),h/2,r*.6*Math.sin(a),h);
 }
 if(input.down)beacon=[input.x,input.z];
 if(beacon)ball(beacon[0],1+.2*Math.sin(t*4),beacon[1],.4,'#ff8d32');
}`,
'Water predictor':`// Data-fitted free motion with a separate illustrative bounce rule.
const drops=Array.from({length:240},()=>[.4+Math.random()*.2,.6+Math.random()*.25,Math.random()-.5,0]);
function frame(t,dt,input){
 box(0,-.2,0,14,.4,6,'#2b4764');
 for(let i=0;i<drops.length;i++){
  let p=drops[i];
  for(let k=0;k<Math.round(dt*400);k++){
   p=waterStep(...p);
   if(p[1]<.1){p[1]=.1;p[3]=Math.abs(p[3])*.78;p[2]+=.04*Math.sin(i)}
   if(p[0]>.9||p[0]<.1){p[2]*=-.96;p[0]=Math.max(.1,Math.min(.9,p[0]))}
  }
  if(input.down)p[3]+=dt*12;
  drops[i]=p;ball((p[0]-.5)*16,(p[1]-.1)*11+.12,Math.sin(i)*1.4,.13,'#45beff')
 }
}`,
'Coupled pendulums':`const a=[1,0,0,0,0],v=[0,0,0,0,0];
function frame(t,dt,input){
 let prev;
 for(let i=0;i<a.length;i++){
  v[i]+=dt*(-3*Math.sin(a[i])+1.2*((a[i-1]??a[i])+(a[i+1]??a[i])-2*a[i]));
  if(input.down&&i===0)v[i]+=dt*2;
  a[i]+=v[i]*dt;
  let x=(i-2)*3,y=7-5*Math.cos(a[i]),z=5*Math.sin(a[i]);
  line(x,7,0,x,y,z,'#ffffff');ball(x,y,z,.54,'#ffac52');
  if(prev)line(...prev,x,y,z,'#65eabd');prev=[x,y,z]
 }
}`}
$('examples').add(new Option('Replay…',''));$('examples').options[0].disabled=true
Object.assign(examples,{"AI run \u00b7 solar": "let colors = ['#ffaa00', '#ff6666', '#66ff66', '#6666ff', '#ff99cc', '#cc99ff', '#ffcc99', '#99ffcc', '#ccff99'];\nlet sun = {x:0, y:2, z:0, r:1.5, color: '#ffaa00'};\nfunction frame(t,dt,input){\n  for (let i = 0; i < 8; i++) {\n    let r = 2 + i;\n    let angle = i * 2.4 + t * .6 / Math.pow(i+1,1.2);\n    let x = r * Math.cos(angle);\n    let z = r * Math.sin(angle);\n    let radius = 0.2 + i * 0.03;\n    ball(x, 2, z, radius, colors[i]);\n  }\n  ball(sun.x, sun.y, sun.z, sun.r, sun.color);\n}", "AI run \u00b7 city": "let blocks = 6;\nlet blockSize = 3;\nlet groundY = 0.08;\nlet towerHeight = 1; // min height\nlet towerMaxHeight = 5;\nlet carSpeed = 2.2;\n\nlet cars = [];\nfor (let i = 0; i < 12; i++) {\n  cars.push({\n    x: i%2===0 ? i*1.23-7 : (i%5-2)*blockSize,\n    z: i%2===0 ? (i%5-2)*blockSize : 7-i*1.24,\n    xVel: 0,\n    zVel: 0,\n    color: `hsl(${(i * 30) % 360}, 80%, 50%)`,\n    dir: (i % 2 === 0) ? 0 : Math.PI / 2,\n    xDir: (i % 2 === 0) ? 1 : -1,\n    zDir: (i % 2 === 0) ? 0 : 1\n  });\n}\n\nfunction frame(t, dt, input) {\n  let x = 0, z = 0;\n  let y = groundY;\n\n  // Ground\n  box(0,-0.21,0,18,0.4,18,'#263549');\n\n  // City blocks\n  for (let row = 0; row < blocks; row++) {\n    for (let col = 0; col < blocks; col++) {\n      x = (col - 2.5) * blockSize;\n      z = (row - 2.5) * blockSize;\n      box(x,0,z,2.35,.1,2.35,'#779199');\n      // Towers\n      let h = Math.floor(((row*31+col*13+row*col*3)%37)/37 * (towerMaxHeight - towerHeight + 1)) + towerHeight;\n      let towerY = h / 2;\n      let tint=['#6e94b1','#bccde0','#508796','#9c91a5','#82baba'][(row*3+col)%5];\n      box(x,towerY,z,1.65,h,1.65,tint);\n      for(let j=.32;j<h;j+=.52)box(x,j,z,1.67,.15,1.67,(row+col)%4===0?'#ffdc98':'#364a64');\n    }\n  }\n\n  // Cars move with speed*dt\n  for (let car of cars) {\n    car.xVel = car.dir === 0 ? car.xDir * carSpeed : 0;\n    car.zVel = car.dir === Math.PI / 2 ? car.zDir * carSpeed : 0;\n    car.x += car.xVel * dt;\n    car.z += car.zVel * dt;\n    // Wrap around\n    car.x = (car.x + 27) % 18 - 9;\n    car.z = (car.z + 27) % 18 - 9;\n    // Draw car\n    box(car.x,.15,car.z,.62,.28,.32,car.color,0,car.dir);\n  }\n}", "AI run \u00b7 dam": "function frame(t,dt,input) {\n    box(-4.2,1.8,0,7.6,3.6,8,\"#2076ae\");\n    box(4.2,0.25,0,7.6,0.5,8,\"#2076ae\");\n    box(0,2.2,2.5,0.8,4.4,3,\"#909ba8\");\n    box(0,2.2,-2.5,0.8,4.4,3,\"#909ba8\");\n    for (let i = 0; i < 320; i++) {\n        let age = (t + i * 0.03731) % 1.2;\n        let x = 5 * age - 0.6;\n        let y = Math.max(0.6, 3.3 - 4.9 * age * age);\n        let z = 0.7 * Math.sin(i * 173.33);\n        ball(x, y+0.12*Math.sin(i*29), z, 0.155, i%4===0?\"#cff9ff\":\"#53c7f6\");\n    }\n    box(0,1.38,0,.8,2.76,2,\"#8a939c\");\n    box(0,4.4,0,1.25,.23,8.4,\"#c4ccd5\");\n    for(let side of [-1,1]){\n      box(0,.35,side*4.3,16.9,1,.63,\"#4e716d\");\n      box(-4.3,1.5,side*4.3,8,3.7,.7,\"#507961\");\n    }\n    for(let j=0;j<65;j++){\n      let p=(j*.316+t*1.7)%1;\n      ball(3.2+p*1.5,.6+2.4*p*(1-p),Math.sin(j*4)*(1+p),.095,\"#cdf7ff\");\n    }\n}", "AI run \u00b7 pendulum": "function frame(t,dt,input){\nlet a=0.8*Math.cos(t*Math.sqrt(9.8/5));\nlet x=5*Math.sin(a);\nlet z=0,y=7-5*Math.cos(a);box(0,7.1,0,8,0.2,0.25,\"#87b7e6\");\nball(x,y,z,1,'#ff0000');\nline(0,7,0,x,y,z,'red');\n}", "AI run \u00b7 war": "function frame(t,dt,input){\n    let day = Math.floor(t/3)+1;\n    let intensity = 0.625 + 0.375 * Math.sin(t * 0.1);\n    let aircraft = 8 + Math.floor((20-8) * intensity);\n    let fleets = 4 + Math.floor((10-4) * intensity);\n    if (input.keys.c) intensity = 0;\n    globe(day, intensity, aircraft, fleets);\n}"})
for(let name in examples)$('examples').add(new Option(name,name))
$('examples').onchange=()=>{cancel();center();execute(examples[$('examples').value],$('examples').selectedOptions[0].textContent)}
$('examples').selectedIndex=1;$('examples').onchange()
window.render_game_to_text=()=>JSON.stringify({clock,paused,drawn,status:$('status').textContent,models:cache.size,position:pool.find(m=>m.userData.loaded&&m.visible)?.position})


let ceasefire=false
function conflict(q){return /\b(?:ww+w?\s*(?:3|iii)|world\s*war\s*(?:3|iii|three)|third world war)\b/i.test(q)}
function createGlobe(){
 let root=new T.Group();scene.add(root);extras=root
 let globe=new T.Group();root.add(globe)
 let element=document.createElement('canvas');element.width=3072;element.height=1536
 let ctx=element.getContext('2d'),unit=element.width/360
 ctx.fillStyle='#0a203b';ctx.fillRect(0,0,3072,1536)
 const blue='#44e6ff',red='#ff654c'
 for(let [lon,lat,polys] of coast){
 let camp=Math.sin(lon*.043+lat*.012)>0
 for(let poly of polys){
 ctx.beginPath()
 for(let ring of poly){ring.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo']((x+180)*unit,(90-y)*unit));ctx.closePath()}
 ctx.fillStyle=lat< -55?'#48536d':camp?'#1a6686':'#a24946';ctx.fill('evenodd')
 ctx.lineWidth=1.8;ctx.strokeStyle=camp?'#68c7dc':'#ef9786';ctx.stroke()
 }}
 ctx.strokeStyle='#bfeaff25';ctx.lineWidth=1
 for(let n=0;n<=36;n++){ctx.beginPath();ctx.moveTo(n*10*unit,0);ctx.lineTo(n*10*unit,1536);ctx.moveTo(0,n*10*unit);ctx.lineTo(3072,n*10*unit);ctx.stroke()}
 let tex=new T.CanvasTexture(element);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 let earth=new T.Mesh(new T.SphereGeometry(7,96,64),new T.MeshBasicMaterial({map:tex}));globe.add(earth)
 let halo=new T.Mesh(new T.SphereGeometry(7.24,80,56),new T.ShaderMaterial({vertexShader:'varying vec3 n; varying vec3 eye; void main(){n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec3 n; varying vec3 eye; void main(){float a=pow(1.-abs(dot(normalize(n),normalize(eye))),3.);gl_FragColor=vec4(.2,.68,1.,a*.95);}',transparent:true,depthWrite:false,blending:T.AdditiveBlending}));globe.add(halo)
 const v=(x,y)=>new V(Math.cos(y)*Math.sin(x),Math.sin(y),Math.cos(y)*Math.cos(x))
 let stars=new T.BufferGeometry(),rng=2642,rand=()=>((rng=rng*16807%2147483647)/2147483647)
 stars.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:5000},()=>v(rand()*6.28,Math.asin(rand()*2-1)).multiplyScalar(100).toArray()).flat(),3))
 root.add(new T.Points(stars,new T.PointsMaterial({color:0x97b7de,size:.21})))
 const paths=[],fleets=[]
 function shape(g,geometry,color){let m=new T.Mesh(geometry,new T.MeshBasicMaterial({color}));g.add(m);return m}
 for(let i=0;i<32;i++){
 let c=i%2?blue:red,theta=i*2.399
 let start=v(theta,.05+rand()*.9),end=v(theta+(i%2?-1:1)*(.6+rand()),rand()*1.4-.55)
 let point=u=>start.clone().lerp(end,u).normalize().multiplyScalar(7.06+Math.sin(Math.PI*u)*1.6)
 let mat=new T.LineBasicMaterial({color:c,opacity:.72,transparent:true})
 let arc=new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length:55},(_,j)=>point(j/54))),mat);globe.add(arc)
 let ring=shape(globe,new T.RingGeometry(.84,1,40),c);ring.material.side=T.DoubleSide;ring.position.copy(point(1));ring.lookAt(new V())
 let jet=new T.Group();globe.add(jet)
 let wing=shape(jet,new T.ConeGeometry(.19,.45,4),c);wing.rotation.x=Math.PI/2;wing.scale.z=.3
 let nose=shape(jet,new T.ConeGeometry(.055,.58,6),0xfff3c7);nose.rotation.x=Math.PI/2
 let flash=shape(globe,new T.IcosahedronGeometry(.18,1),0xffdb76);flash.position.copy(point(1))
 paths.push({jet,arc,flash,point,ring,s:rand(),rate:.1+rand()*.13})
 }
 for(let j=0;j<14;j++){
 let f=new T.Group();globe.add(f)
 for(let k=0;k<3;k++){let ship=shape(f,new T.BoxGeometry(.09,.09,.33),j%2?blue:red);ship.position.set((k-1)*.2,0,k===1?.21:0)}
 fleets.push(f)}
 let timer=0,pressure=0
 cam.position.set(0,8,22);orbit.target.set(0,0,0);orbit.update()
 $('peace').hidden=false;$('peace').textContent='Ceasefire';ceasefire=false
 return function(day,level,planes,ships){
 let intensity=ceasefire||input.keys.c?0:Math.min(1,Math.max(0,number(level)))
 let dt=Math.min(.12,clock-timer);timer=clock
 pressure+=(intensity-pressure)*Math.min(1,dt*1.8)
 globe.rotation.y=-2.06+clock*.023
 let count=intensity>0?Math.min(32,Math.max(1,Math.round(number(planes)))):0
 paths.forEach(({jet,arc,flash,point,ring,rate,s},i)=>{
 let a=paths[i];let show=i<count
 jet.visible=arc.visible=ring.visible=flash.visible=show
 if(!show)return
 a.s=(s+dt*rate*(.6+pressure))%1
 jet.position.copy(point(a.s));jet.lookAt(globe.localToWorld(point(a.s+.008)))
 ring.scale.setScalar(.12+((clock*.65+i*.37)%1)*.46)
 flash.scale.setScalar(.02+Math.pow(1-a.s,8)*2.4)
 arc.material.opacity=.34+.55*pressure
 })
 fleets.forEach((f,i)=>{f.visible=i<Math.round(number(ships));let a=.15*Math.sin(clock*.12+i)
 f.position.copy(v(i*2.4+a,Math.cos(i*8.9)*.55-.2).multiplyScalar(7.12));f.quaternion.setFromUnitVectors(new V(0,1,0),f.position.clone().normalize())})
 $('status').textContent='Fictional scenario · Day '+Math.max(1,Math.floor(number(day)))+' · '+(count?count+' flights · tension '+Math.round(pressure*100)+'%':'Ceasefire')
 }
}
$('peace').onclick=()=>{ceasefire=!ceasefire;$('peace').textContent=ceasefire?'Resume conflict':'Ceasefire'}


function decoration(list){
 if(!/solar system|AI run · solar/i.test(currentPrompt)||list.length!==9||!list.every(c=>c[0]==='ball'))return
 let origin=list.reduce((a,b)=>a[4]>b[4]?a:b)
 if(origin[1]**2+origin[3]**2>.01)return
 let group=new T.Group();extras=group;scene.add(group)
 let seed=1731,rand=()=>((seed=seed*16807%2147483647)/2147483647-.5)
 let pts=new T.BufferGeometry();pts.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:16000*3},()=>rand()*260),3))
 group.add(new T.Points(pts,new T.PointsMaterial({size:.16,color:0xb9d6ff,opacity:.7,transparent:true})))
 for(let row of list){
 if(row===origin)continue
 let r=Math.hypot(row[1],row[3])
 let g=new T.BufferGeometry().setFromPoints(Array.from({length:128},(_,i)=>new V(r*Math.cos(i*Math.PI/64),row[2],r*Math.sin(i*Math.PI/64))))
 group.add(new T.LineLoop(g,new T.LineBasicMaterial({color:0x7092c6,transparent:true,opacity:.38})))
 }
 let sunObj=pool[list.indexOf(origin)]
 sunObj.material.emissive.set('#ff9f20');sunObj.material.emissiveIntensity=.7
 let cv=document.createElement('canvas');cv.width=cv.height=128;let c=cv.getContext('2d'),gr=c.createRadialGradient(64,64,5,64,64,64)
 gr.addColorStop(0,'#fff4aa');gr.addColorStop(.33,'#ffac3299');gr.addColorStop(1,'#ffae2200');c.fillStyle=gr;c.fillRect(0,0,128,128)
 let glow=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(cv),transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 glow.position.copy(sunObj.position);glow.scale.setScalar(origin[4]*6.5);group.add(glow)
}
function clearExtras(){if(!extras)return;scene.remove(extras);extras.traverse(v=>{v.geometry?.dispose();v.material?.map?.dispose();v.material?.dispose()});extras=null}

function inspectScene(list){
 const mobile=list.filter(c=>['ball','box','asset','line'].includes(c[0]))
 const snapshot=mobile.map(c=>c.slice(0,c[0]==='asset'?9:c[0]==='box'?11:7))
 if(!baseline){baseline={snapshot,at:clock};return}
 if(clock-baseline.at<.7)return
 let moved=snapshot.filter((c,i)=>JSON.stringify(c)!==JSON.stringify(baseline.snapshot[i])).length
 let spheres=mobile.filter(c=>c[0]==='ball'),blocks=mobile.filter(c=>c[0]==='box')
 if(!moved&&!input.down&&snapshot.length&&/orbit|solar system|traffic|flow|swing|pendulum|rotating/i.test(currentPrompt))throw Error('No movement after 0.7 seconds. Use time t for motion inside frame.')
 if(/^((simulate|show) )?(the |a )?solar system[.!]?$/i.test(currentPrompt)&&spheres.length<9&&!/only|inner|outer|binary|dwarf/i.test(currentPrompt))throw Error('The Sun plus eight planets require nine visible balls. Put all drawing calls in frame.')
 if(/^(simulate |show )?(a |the )?(whole city|city traffic)[.!]?$/i.test(currentPrompt)){
 let flicker=0,travel=0
 mobile.forEach((v,i)=>{let old=baseline.snapshot[i];if(!old||v[0]!=='box')return
 if(v[5]>=1&&Math.abs(v[5]-old[5])>.2)flicker++
 if(v[5]<.9&&Math.hypot(v[1]-old[1],v[3]-old[3])>.05)travel++})
 if(flicker>3)throw Error('Use stable building heights. Do not call Math.random in frame.')
 if(blocks.length>30&&!travel&&!mobile.some(v=>v[0]==='asset'))throw Error('Use time t to move cars on the roads.')
 }
 if(/whole city/i.test(currentPrompt)&&blocks.length<30&&mobile.length<30)throw Error('Build a city with many blocks using nested loops.')
 if(/water.*dam/i.test(currentPrompt)&&spheres.length<5&&blocks.length<6)throw Error('Show the reservoir, wall and moving water particles together.')
 if(/^((simulate|show) )?(the |a )?solar system[.!]?$/i.test(currentPrompt)&&spheres.length===9&&baseline.snapshot.length===9&&mobile.length===9){
 const speeds=spheres.map((v,i)=>{let w=baseline.snapshot[i];return Math.atan2(w[1]*v[3]-w[3]*v[1],w[1]*v[1]+w[3]*v[3])/(clock-baseline.at)})
 if(Math.max(speeds.filter(x=>x<-.005).length,speeds.filter(x=>x>.005).length)<8)throw Error('Eight planets must move visibly in the same direction, use angle = 2.4*i + t*1.6/Math.pow(i+1,1.2).')
 }
 fix=null
}


const labels={war:'World War III · fictional',solar:'Solar system',city:'City traffic',dam:'Dam spillway',pendulum:'Pendulum'}
for(let option of $('examples').options)if(option.value.startsWith('AI run · ')) option.textContent='Replay · '+labels[option.value.slice(9)]
function jump(){let k=location.hash.slice(1);if(!Object.hasOwn(labels,k))return;$('examples').value='AI run · '+k;$('examples').onchange()}
window.onhashchange=jump;jump()
