# TV crops over game crops, plus ready pose: tv.sh
cd /home/user/pt2/tools; G=/home/user/pt2/src; (timeout 80 node gshot.mjs $G t1 03 sinner federer 14 )& (timeout 80 node gshot.mjs $G t2 03 federer sinner 11,12.5,14)& (timeout 70 node port.mjs $G q4b federer,sinner body)& wait; python3 -I - <<'E'
from PIL import Image
S='/home/user/pt2/shots/'; w=Image.new('RGB',(2800,1200))
TV=[('a4',(410,370,510,520)),('a14',(570,370,670,520)),('b4',(490,340,600,505)),('b20',(745,410,855,575))]
for i,(n,b) in enumerate(TV): w.paste(Image.open(f'/tmp/{n}.png').convert('RGB').crop(b).resize((400,600),3),(i*400,0))
for i,(n,X) in enumerate((('t1-14',1280),('t2-11',1335),('t2-12.5',1690),('t2-14',1262))):
    w.paste(Image.open(S+n+'.png').convert('RGB').crop((X-120,715,X+120,1075)).resize((400,600),3),(i*400,600))
b=Image.open(S+'q4b.jpg'); w.paste(b.crop((0,0,800,1280)).resize((750,1200)),(1620,0)); w.paste(b.crop((0,1280,800,1920)).resize((430,344)),(2370,0)); w.save('/tmp/c.jpg')
E
