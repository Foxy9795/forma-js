import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import {newQuickJSWASMModuleFromVariant} from 'quickjs-emscripten-core'
import coeff from './coeff.json'
const ready=newQuickJSWASMModuleFromVariant(variant)
let vm,limit
function run(src){
 limit=performance.now()+100
 let result=vm.evalCode(src)
 if(result.error){let err=vm.dump(result.error);result.error.dispose();throw Error(String(err?.message||err).slice(0,240))}
 let val=vm.getString(result.value);result.value.dispose();return val
}
self.onmessage=async({data})=>{
 try{
 if(data.init){
 const module=await ready;vm=module.newContext()
 vm.runtime.setMemoryLimit(32*1024*1024);vm.runtime.setMaxStackSize(384*1024)
 vm.runtime.setInterruptHandler(()=>performance.now()>limit)
 run(`let __out=[];
 function __draw(...a){if(__out.length<1500)__out.push(a)}
 function globe(...a){__draw("globe",...a)}
 function ball(...a){__draw("ball",...a)}
 function box(...a){__draw("box",...a)}
 function line(...a){__draw("line",...a)}
 function mesh(...a){__draw("mesh",...a)}
 function asset(...a){__draw("asset",...a)}
 function waterStep(x,y,vx,vy){
 const m=${JSON.stringify(coeff)},s=[x-.5,y-.5,vx,vy,1];let a=0,b=0
 for(let i=0;i<5;i++){a+=m[i][0]*s[i];b+=m[i][1]*s[i]}
 return [x+.0025*a,y+.0025*b,a,b]}
 ${data.init}
 ;if(typeof frame!=='function')throw Error("Please define function frame(t,dt,input)");"ok"`)
 self.postMessage({ready:true});return
 }
 let raw=run(`__out=[];frame(${data.t},${data.dt},${JSON.stringify(data.input)});JSON.stringify(__out)`)
 if(typeof raw!=='string'||raw.length>600000)throw Error('Frame too large')
 self.postMessage({commands:raw})
 }catch(err){self.postMessage({error:err.message})}
}
