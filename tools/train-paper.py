"""Train the offline paper symbol classifier on user-provided extracted CGHD folders.
Usage: python tools/train-paper.py path/to/cghd. No image is embedded in the result.
"""
from pathlib import Path
import sys,json,collections,xml.etree.ElementTree as ET
import numpy as np
import cv2
import torch
from torch import nn

root=Path(sys.argv[1])
target=Path(__file__).resolve().parents[1]/'web/paper-net.js'
mapping={'resistor':'resistor','capacitor.unpolarized':'capacitor','capacitor.polarized':'capacitor',
         'diode':'diode','diode.light_emitting':'led','voltage.battery':'battery','gnd':'ground',
         'inductor':'inductor','switch':'switch','transistor.bjt':'bjt','operational_amplifier':'amp','integrated_circuit':'chip'}
types=list(dict.fromkeys(mapping.values()))+['other']
torch.manual_seed(1414)
torch.set_num_threads(4)
rng=np.random.default_rng(1414)

def load(drafters):
    src=[];labels=[]
    for i in drafters:
        d=root/f'drafter_{i}'
        for path in sorted((d/'annotations').glob('*.xml')):
            ann=ET.parse(path)
            image=cv2.imread(str(d/'images'/ann.findtext('filename')),cv2.IMREAD_GRAYSCALE|cv2.IMREAD_IGNORE_ORIENTATION)
            if image is None:raise ValueError(path)
            for obj in ann.findall('object'):
                name=obj.findtext('name')
                if name not in mapping and (name=='junction' or rng.random()>.075):continue
                b=obj.find('bndbox')
                x,y,x2,y2=[int(float(b.findtext(k))) for k in ('xmin','ymin','xmax','ymax')]
                if min(x2-x,y2-y)<5:continue
                crop=image[max(y,0):y2,max(x,0):x2]
                if crop.size<25:continue
                a=cv2.resize(crop,(24,24),interpolation=cv2.INTER_AREA).astype('float32')
                lo,hi=np.percentile(a,[3,87])
                src.append(np.clip((hi-a)/max(15,hi-lo),0,1))
                labels.append(types.index(mapping.get(name,'other')))
    print(drafters,len(src),collections.Counter(labels),flush=True)
    return torch.tensor(np.array(src),dtype=torch.float32).unsqueeze(1),torch.tensor(labels)

train=[int(i) for i in sys.argv[2:]] or [3,7,8,10,14,15,18]
assert not {12,20}.intersection(train)
x,y=load(train)
X,Y=load([20,12])
net=nn.Sequential(nn.Conv2d(1,12,3,padding=1),nn.ReLU(),nn.MaxPool2d(2),
                  nn.Conv2d(12,18,3,padding=1),nn.ReLU(),nn.MaxPool2d(2),
                  nn.Conv2d(18,24,3,padding=1),nn.ReLU(),nn.MaxPool2d(2),
                  nn.Flatten(),nn.Dropout(.18),nn.Linear(216,len(types)))
opt=torch.optim.AdamW(net.parameters(),lr=.003)
loss=nn.CrossEntropyLoss(weight=torch.bincount(y,minlength=len(types)).clamp_min(1).float()**-.6)
for epoch in range(48):
    if epoch in (32,41):opt.param_groups[0]["lr"]*=.32
    net.train()
    for ix in torch.randperm(y.size(0)).split(96):
        a=x[ix]
        if rng.random()<.5:a=a.flip(3)
        a=torch.rot90(a,int(rng.integers(4)),[2,3])
        theta=torch.eye(2,3).repeat(len(ix),1,1)+torch.randn(len(ix),2,3)*.075
        loc=nn.functional.affine_grid(theta,a.size(),align_corners=False)
        a=nn.functional.grid_sample(a,loc,align_corners=False)
        a=(a+torch.randn_like(a)*.045).clamp(0,1)
        opt.zero_grad();err=loss(net(a),y[ix]);err.backward();opt.step()
    if epoch%5==0: print(epoch,float(err.detach()),flush=True)

net.eval()
data={'labels':types,'train':train,'samples':len(y),'layers':[]}
for layer in net:
    if isinstance(layer,(nn.Linear,nn.Conv2d)):
        data['layers'].append([np.round(t.detach().numpy().flatten().astype('float64'),6).tolist() for t in (layer.weight,layer.bias)])
with torch.no_grad():
    pred=torch.cat([sum(net(torch.rot90(a,k,(2,3))) for k in range(4)).argmax(1) for a in X.split(100)])
for i,name in enumerate(types):
    print(name,int(((pred==i)&(Y==i)).sum()),int((Y==i).sum()))
mask=Y!=len(types)-1
data['evaluation']={'drafters':[20,12],'correct':int(((pred==Y)&mask).sum()),'total':int(mask.sum())}
print(data['evaluation'])
target.write_bytes(('const PaperNet='+json.dumps(data,separators=(',',':'))+'\n').encode())
