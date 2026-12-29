import re,os,glob,shutil
from PIL import Image,ImageDraw,ImageFont
fp=next(f for f in glob.glob('/usr/share/fonts/**/*.ttf',recursive=True) if re.search(r'(DejaVuSans-Bold|LiberationSans-Bold)\.ttf',f)); F=lambda n:ImageFont.truetype(fp,n)
f=F(30); out='/tmp/v/f'; shutil.rmtree(out,ignore_errors=True); os.makedirs(out); n=0
def tag(d,x,y,t): w=d.textlength(t,font=f); d.rectangle((x,y,x+w+24,y+44),fill=(10,20,32)); d.text((x+12,y+5),t,font=f,fill='white')
ls=lambda *ds:[p for d in ds for p in sorted(glob.glob(f'/tmp/v/{d}/*.jpg'))]
def save(im,k=1):
    global n
    for i in range(k): im.save(f'{out}/{n:05d}.jpg',quality=93); n+=1
def stack(a,b):
    w=Image.new('RGB',(1280,1188)); w.paste(a.convert('RGB').resize((1280,592)),(0,0)); w.paste(b.convert('RGB').resize((1280,592)),(0,596)); d=ImageDraw.Draw(w); tag(d,520,8,'BEFORE'); tag(d,540,604,'NOW'); return w
for a,b in zip(ls('o1'),ls('n1a','n1b')): save(stack(Image.open(a),Image.open(b)))
for a,b in zip(ls('o2'),ls('n2a','n2b')):
    w=Image.new('RGB',(1280,1188))
    for i,p in enumerate((a,b)): im=Image.open(p); im=im.resize((int(im.width*1188/im.height),1188)); x=(im.width-638)//2; w.paste(im.crop((x,0,x+638,1188)),(i*642,0))
    d=ImageDraw.Draw(w); tag(d,20,16,'BEFORE'); tag(d,662,16,'NOW'); save(w)
S='/home/user/pt2/shots/'
for k in ('back','front'): save(stack(Image.open(S+f'o1-{k}.png'),Image.open(S+f'r1-{k}.png')),75)
R='/tmp/refimg/'; o=Image.open(S+'g1h.jpg'); h=Image.open(S+'f2h.jpg'); w=Image.new('RGB',(1560,3180),(14,20,30)); d=ImageDraw.Draw(w)
P=[('Federer','federer2',(300,10,590,300),'Tatiana, CC BY-SA 2.0'),('Nadal','nadal2',None,'y.caradec, CC BY-SA 2.0'),('Djokovic','djokovic2',(395,230,725,560),'Carine06, CC BY-SA 2.0'),('Alcaraz','alcaraz1',(472,82,572,182),'Kuberzog, CC BY-SA 4.0'),('Sinner','sinner1',(200,20,980,800),'The White House, public domain'),('Wawrinka','wawrinka1',(295,140,405,250),'Fred Romero, CC BY 2.0')]
for i,t in enumerate(('REAL PHOTO','BEFORE','NOW')): d.text((i*520+16,12),t,font=F(32),fill='white')
for r,(nm,p,b,c) in enumerate(P):
    y=64+r*518; im=Image.open(R+p+'.jpg').convert('RGB')
    if b is None: k=im.height/640; b=[int(v*k) for v in (160,110,310,260)]
    w.paste(im.crop(b).resize((510,510),3),(0,y)); w.paste(o.crop((r*400,0,r*400+400,400)).resize((510,510),3),(520,y)); w.paste(h.crop((r*400,0,r*400+400,400)).resize((510,510),3),(1040,y))
    t=f'{nm}. Photo: {c}'; g=F(19); d.rectangle((0,y+478,d.textlength(t,font=g)+20,y+510),fill=(14,20,30)); d.text((8,y+483),t,font=g,fill='white')
D='/mnt/project-files/pocket-tennis-online/revamp/'; w.save(D+'players-real-before-now.jpg',quality=90)
a=Image.new('RGB',(2300,1188)); a.paste(w.resize((583,1188)),(0,0)); a.paste(Image.open(out+'/00200.jpg').resize((640,594)),(590,0)); a.paste(Image.open(out+'/00120.jpg').resize((640,594)),(590,594)); a.paste(Image.open(out+'/00270.jpg').resize((1060,984)),(1236,0)); a.save('/tmp/c.jpg')
