# old | new bodies, then heads: cmp.sh ids clip
cd /home/user/pt2/tools; I=${1:-federer,nadal,djokovic}; C=${2:-wait}; for j in "live kO body" "src kN body" "live kP head" "src kH head"; do set -- $j; timeout 100 node port.mjs /home/user/pt2/$1 $2 $I $3 03 $([ $3 = body ] && echo $C || echo ret) & done; wait
python3 -I - <<'P'
from PIL import Image
S='/home/user/pt2/shots/'; a,b,c,d=[Image.open(S+n+'.jpg') for n in('kO','kN','kP','kH')]; k=a.width
w=Image.new('RGB',(k*2+10,1280+800)); w.paste(a.crop((0,0,k,640)),(0,0)); w.paste(a.crop((0,1280,k,1920)),(0,640)); w.paste(b.crop((0,0,k,640)),(k+10,0)); w.paste(b.crop((0,1280,k,1920)),(k+10,640)); w.paste(c.crop((0,0,k,800)),(0,1280)); w.paste(d.crop((0,0,k,800)),(k+10,1280)); w.save('/tmp/c.jpg')
P
