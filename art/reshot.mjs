// The three replay cameras on one court: node reshot.mjs src out ct me op
import {rig} from './rig.mjs';const [src,out,ct='03',me='federer',op='alcaraz']=process.argv.slice(2);
const {p,errs,close}=await rig({src,dpr:1.5});
const ok=await p.evaluate(async a=>{let q=11;Math.random=()=>(q=(q*16807)%2147483647)/2147483647;const T=window.__pt;Object.assign(T.cfg(),{ct:a.ct,me:a.me,op:a.op,rp:'every',vw:'photo',ln:'set',lv:'pro',sp:'real',gq:'high'});T.setup();T.demo('pro');T.intro=0;await new Promise(o=>setTimeout(o,900));window.__quiet=true;for(let i=0;i<9000&&!T.replay;i++){const w=T.M.phase;T.frame(1/60);if(T.M.phase==='dead'&&w!=='dead'&&T.M.t>25)T.want({w:0})};return !!T.replay&&[T.replay.t,T.replay.hit]},{ct,me,op});console.log(ct,ok);
if(ok)for(let n=0;n<3;n++){const k=await p.evaluate(async()=>{const T=window.__pt,r=T.replay;r.t=r.hit-.55;r.i=0;T.view.snap=true;for(let i=0;i<14;i++)T.frame(1/60);window.__quiet=false;T.frame(.0001);window.__quiet=true;return T.replay.kind});await p.screenshot({path:`../shots/${out}-${k}.png`});await p.evaluate(()=>document.getElementById('ang').click())}
console.log(errs.slice(0,3));await close();
