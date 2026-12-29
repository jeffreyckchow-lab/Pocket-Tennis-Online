import fs from 'fs';const b=fs.readFileSync('/home/user/pt2/tennis-data.bin'),n=b.readUInt32LE(4),h=JSON.parse(b.slice(8,8+n)),base=8+n,raw=([o,l])=>b.subarray(base+o,base+o+l);
for(const p of h.players){for(const s in p.skins)fs.writeFileSync(`x/${p.id}-${s}.webp`,raw(p.skins[s]));for(const k of ['pos','nor','uv','idx','si','sw'])fs.writeFileSync(`x/${p.id}.${k}`,raw(p.geo[k]))}
fs.writeFileSync('x/head.json',JSON.stringify({bones:h.bones,parent:h.parent,bind:h.bind,players:h.players.map(p=>({id:p.id,geo:p.geo,height:p.height}))}));
for(const c of h.courts){fs.writeFileSync(`x/court-${c.id}.jpg`,raw(c.image));fs.writeFileSync(`x/net-${c.id}.webp`,raw(c.net));console.log(c.id,c.name,c.surface,JSON.stringify(c.cam),c.lines)}
