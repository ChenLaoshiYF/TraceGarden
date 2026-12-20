"""Deterministic 16x16 symbol recognizer and linear placement ranker."""
import json, numpy as np
from pathlib import Path
from PIL import Image,ImageDraw,ImageFilter
rng=np.random.default_rng(127)
types=['resistor','capacitor','diode','battery','switch','ground','inductor','custom']
def sample(i):
 a=Image.new('L',(64,64));d=ImageDraw.Draw(a);w=int(rng.integers(2,6))
 def line(*p):d.line(p,255,w)
 if i<5 or i==6:line(1,32,15,32);line(50,32,62,32)
 if i==0:
  if rng.random()<.55:line(14,32,17,19,23,45,29,19,35,45,41,19,47,45,51,32)
  else:d.rectangle((14,21,51,43),outline=255,width=w)
 if i in (1,3):
  line(14,32,25,32);line(39,32,51,32);line(25,6,25,58)
  h=26 if i==1 else int(rng.integers(8,16));line(39,32-h,39,32+h)
 if i==2:
  line(15,12,48,32,15,52,15,12);line(49,12,49,52)
  if rng.random()<.5:d.polygon([(15,12),(48,32),(15,52)],255)
 if i==4:line(14,32,48,int(rng.integers(6,18)));d.ellipse((45,28,53,36),fill=255)
 if i==5:line(32,1,32,32);line(4,32,60,32);line(14,43,50,43);line(23,54,41,54)
 if i==6:
  for j in (13,26,39):d.arc((j,11,j+14,53),180,360,255,w)
 if i==7:
  for _ in range(5):line(*rng.integers(1,63,4).tolist())
 a=a.rotate(float(rng.normal(0,4))).filter(ImageFilter.GaussianBlur(float(rng.uniform(.1,1.6))))
 return np.asarray(a.crop(a.getbbox()).resize((16,16))).reshape(-1)/255
def data(n):
 y=np.arange(n)%8
 x=np.stack([sample(i) for i in y])
 return np.clip(x+rng.normal(0,.06,x.shape),0,1),y
X,y=data(1600);V,v=data(320);T,t=data(400)
best=-1
for reg in [.05,1,8,32]:
 W=np.linalg.solve(X.T@X+reg*np.eye(256),X.T@np.eye(8)[y])
 acc=float(((V@W).argmax(1)==v).mean())
 if acc>=best:best=acc;model=W;r=reg
# Learn relative cost from simulated placement comparisons with known penalties.
x=rng.uniform(0,1,(3000,4));target=x@[1,.5,4,6]+rng.normal(0,.08,len(x))
rank=np.linalg.lstsq(x,target,rcond=None)[0]
record=dict(types=types,weights=model.round(6).tolist(),rank=rank.round(5).tolist(),regularization=r,validation=best,syntheticTest=float(((T@model).argmax(1)==t).mean()))
print(r,best,record['syntheticTest'],rank)
(Path(__file__).resolve().parents[1]/'web/weights.js').write_text('window.TGModel='+json.dumps(record,separators=(',',':'))+';\n')
