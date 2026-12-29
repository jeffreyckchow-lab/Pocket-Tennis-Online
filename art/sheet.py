from PIL import Image; import sys
a=[Image.open(f'/home/user/bl/k{i}.png').convert('RGB') for i in map(int,sys.argv[1])]; c=int(sys.argv[2]); w,h=a[0].size
W=Image.new('RGB',(w*c,h*-(-len(a)//c))); [W.paste(x,(i%c*w,i//c*h)) for i,x in enumerate(a)]; W.save('/home/user/bl/k.jpg',quality=90)
