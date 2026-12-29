import {rig} from './rig.mjs';import fs from 'fs';
const {p,errs,close}=await rig({w:400,h:400,dpr:1,src:'/home/user/pt2/src'});
const r=await p.evaluate(async()=>{const T=window.__pt;Object.assign(T.cfg(),{ct:'03',me:'federer',op:'nadal'});T.setup();T.newMatch();window.__quiet=true;const f=T.figs()[0],o={};for(const k of ['wait','left','ret','fh']){const c=f.info.clips[k];f.root.position.set(0,0,0);f.root.rotation.set(0,0,0);f.root.scale.set(1,1,1);f.reset();f.pose(c,k==='fh'?20:5,1);f.root.updateMatrixWorld(true);f.mesh.skeleton.update();o[k]=Array.from(f.mesh.skeleton.boneMatrices.slice(0,32*16))}return o});
fs.writeFileSync('/home/user/bl/poses.json',JSON.stringify(r));console.log(errs,Object.keys(r));await close();
