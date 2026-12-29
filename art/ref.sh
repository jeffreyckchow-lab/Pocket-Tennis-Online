# Real photos over the game's heads and bodies: ref.sh
cd /home/user/pt2/tools; (timeout 100 node port.mjs /home/user/pt2/src f2h federer,nadal,djokovic,alcaraz,sinner,wawrinka head)& (timeout 100 node port.mjs /home/user/pt2/src f2b federer,nadal,djokovic,alcaraz,sinner,wawrinka body 03 servewait)& wait; python3 -I - <<'E'
from PIL import Image
R='/tmp/refimg/'; S='/home/user/pt2/shots/'; h=Image.open(S+'f2h.jpg'); b=Image.open(S+'f2b.jpg'); w=Image.new('RGB',(2700,1950))
C={'federer2':(330,10,560,300),'nadal2':(180,110,300,260),'djokovic2':(420,230,700,560),'alcaraz1':(480,80,560,180),'sinner1':(200,20,960,800),'wawrinka1':(300,140,400,250)}
for i,n in enumerate(C):
    r=Image.open(R+n+'.jpg').convert('RGB'); x0,y0,x1,y1=C[n]
    if n=='nadal2': k=r.height/640; x0,y0,x1,y1=[int(v*k) for v in C[n]]
    r=r.crop((x0,y0,x1,y1)); r=r.resize((int(450*r.width/r.height),450) if r.width<=r.height else (450,int(450*r.height/r.width)),3); w.paste(r,(i*450,0))
    w.paste(h.crop((i*400,0,i*400+400,400)).resize((450,450),3),(i*450,450)); w.paste(h.crop((i*400,400,i*400+400,800)).resize((450,450),3),(i*450,900)); w.paste(b.crop((i*400,40,i*400+400,560)).resize((450,585),3),(i*450,1350))
w.save('/tmp/c.jpg')
E
