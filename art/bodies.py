import glob,re
from PIL import Image,ImageDraw,ImageFont
fp=next(f for f in glob.glob('/usr/share/fonts/**/*.ttf',recursive=True) if re.search(r'(DejaVuSans-Bold|LiberationSans-Bold)\.ttf',f)); f=ImageFont.truetype(fp,34)
S='/home/user/pt2/shots/'; a,b=[Image.open(S+n+'.jpg') for n in('kO','kN')]; w=Image.new('RGB',(2400,1220),(14,20,30)); d=ImageDraw.Draw(w)
for i,(t,im) in enumerate((('LIVE GAME TODAY',a),('NEW VERSION',b))): w.paste(im.crop((0,20,2400,630)),(0,i*610)); d.rectangle((0,i*610,360,i*610+50),fill=(14,20,30)); d.text((12,i*610+6),t,font=f,fill='white')
w.save('/mnt/project-files/pocket-tennis-online/revamp/bodies-live-vs-new.jpg',quality=90); w.save('/tmp/c.jpg')
