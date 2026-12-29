// Real game screen as video frames: node cap.mjs src outdir from to me op ct mode(full|near)
import {rig} from './rig.mjs';import fs from 'fs';const [src,out,from,to,me,op,ct,mode]=process.argv.slice(2);fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const near=mode==='near',{p,errs,close}=await rig({src,dpr:near?3:2});
await p.evaluate(async a=>{let q=11;Math.random=()=>(q=(q*16807)%2147483647)/2147483647;const T=window.__pt;Object.assign(T.cfg(),{ct:a.ct,me:a.me,op:a.op,rp:'off',vw:'photo',ln:'set',lv:'pro',sp:'real',gq:'high'});T.setup();T.demo('pro');T.intro=0;await new Promise(o=>setTimeout(o,1500));window.__quiet=true;while(T.M.t<a.from)T.frame(1/60)},{ct,me,op,from:+from});
let cx=null,cy=null;for(let n=0;;n++){const r=await p.evaluate(near=>{const T=window.__pt;T.frame(1/60);window.__quiet=false;T.frame(1/60);window.__quiet=true;const f=T.figs()[0].root.position,v=f.clone();v.y=.95;v.project(T.cam);return{t:T.M.t,x:(v.x+1)/2*innerWidth,y:(1-v.y)/2*innerHeight}},near);
 if(cx===null){cx=r.x;cy=r.y}cx+=(r.x-cx)*.12;cy+=(r.y-cy)*.12;const W=190,H=170;await p.screenshot({path:`${out}/${String(n).padStart(4,'0')}.jpg`,type:'jpeg',quality:92,clip:near?{x:Math.max(0,Math.min(844-W,cx-W/2)),y:Math.max(0,Math.min(390-H,cy-H/2)),width:W,height:H}:undefined});if(r.t>=+to)break}
console.log(out,errs.slice(0,2));await close();
