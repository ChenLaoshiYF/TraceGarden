"""Train the local symbol locator on extracted CGHD directories. No photographs are bundled."""
from pathlib import Path
import xml.etree.ElementTree as ET
import json, sys, cv2, numpy as np
import torch
from torch import nn
import torch.nn.functional as F

torch.manual_seed(1401)
torch.set_num_threads(4)
device='cuda' if torch.cuda.is_available() else 'cpu'
torch.backends.cudnn.allow_tf32=True
root=Path(sys.argv[1])
extended='--extended' in sys.argv
out=Path(__file__).resolve().parents[1]/('web/extended-net.js' if extended else 'web/locator-net.js')
keep={'resistor','capacitor.polarized','capacitor.unpolarized','switch','inductor',
      'voltage.battery','diode','diode.light_emitting'}
if extended: keep.update({'operational_amplifier','transistor.bjt','integrated_circuit','gnd'})
def load(ids):
    records=[]
    for i in ids:
        d=root/f'drafter_{i}'
        for path in sorted((d/'annotations').glob('*.xml')):
            ann=ET.parse(path)
            a=cv2.imread(str(d/'images'/ann.findtext('filename')),cv2.IMREAD_GRAYSCALE|cv2.IMREAD_IGNORE_ORIENTATION)
            im=cv2.resize(a,(384,384),interpolation=cv2.INTER_AREA).astype(np.float32)
            x=np.clip((cv2.blur(im,(21,21))-im-3)/65,0,1)
            y=np.zeros((5,48,48),np.float32)
            for obj in ann.findall('object'):
                if obj.findtext('name') not in keep:continue
                b=obj.find('bndbox')
                l,t,r,v=[float(b.findtext(k)) for k in ('xmin','ymin','xmax','ymax')]
                w,h=(r-l)*48/a.shape[1],(v-t)*48/a.shape[0]
                if min(w,h)<.3:continue
                u,z=(r+l)*24/a.shape[1],(t+v)*24/a.shape[0]
                if not(0<=u<48 and 0<=z<48):continue
                y[:,int(z),int(u)]=[1,u%1-.5,z%1-.5,np.log(w/3),np.log(h/3)]
            records.append((x,y))
        print(i,len(records),flush=True)
    x,y=zip(*records)
    return torch.tensor(np.array(x),device=device)[:,None],torch.tensor(np.array(y),device=device)
train,truth=load([3,7,8,10,14,15,18,20] if extended else [3,7,8,10,14,15,18,20,12])
val,expected=load([12] if extended else [5])
layers=[]
ch=1
for i,k in enumerate([6,12,20,24,24,24,24]):
    layers.extend([nn.Conv2d(ch,k,3,padding=1,bias=False),nn.BatchNorm2d(k),nn.ReLU()])
    if i<3:layers.append(nn.MaxPool2d(2))
    ch=k
net=nn.Sequential(*layers,nn.Conv2d(ch,5,1)).to(device,memory_format=torch.channels_last)
opt=torch.optim.AdamW(net.parameters(),lr=.003)
epochs=88 if extended else 65
sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,epochs,eta_min=.00012)
best=-1
for epoch in range(epochs):
    net.train()
    for ix in torch.randperm(len(train),device=device).split(24):
        x=train[ix];y=truth[ix]
        if torch.rand(())<.5:x=x.flip(2);y=y.flip(2);y[:,2]*=-1
        if torch.rand(())<.5:x=x.flip(3);y=y.flip(3);y[:,1]*=-1
        if torch.rand(())<.5:x=x.transpose(2,3);y=y[:,[0,2,1,4,3]].transpose(2,3)
        x=(x*(.66+torch.rand(len(ix),1,1,1,device=device)*.85)).clamp_max(1)
        p=net(x.contiguous(memory_format=torch.channels_last))
        g=y[:,0]
        d=p[:,0].sigmoid()
        cls=F.binary_cross_entropy_with_logits(p[:,0],g,reduction='none')*(d-g).square()
        loc=F.smooth_l1_loss(p[:,1:],y[:,1:],beta=.15,reduction='none').sum(1)*g
        loss=(cls+loc).sum()/(g.sum()+1)
        opt.zero_grad();loss.backward();opt.step()
    sched.step()
    net.eval()
    with torch.no_grad():
        z=torch.cat([net(x) for x in val.split(12)])
        g=expected[:,0]
        detected=z[:,0].sigmoid()>.29
        correct=(g*detected).sum()
        f1=(2*correct/(detected.sum()+g.sum())).item()
        err=(((z[:,1:]-expected[:,1:]).abs().sum(1)*g*detected).sum()/(correct+1)).item()
        score=f1-.12*err
        if epoch%3==0:print(epoch,round(f1,4),round(err,4),round(score,4),flush=True)
        if score<=best:continue
        best=score
        payload=[]
        for j,m in enumerate(net):
            if not isinstance(m,nn.Conv2d):continue
            if j+1<len(net):m=nn.utils.fuse_conv_bn_eval(m,net[j+1])
            payload.append([[round(float(t),6) for t in a.detach().cpu().flatten()] for a in (m.weight,m.bias)])
        out.write_text(('const ExtendedNet=' if extended else 'const LocatorNet=')+json.dumps(payload,separators=(',',':'))+';\n',encoding='utf8')
