"""Train the local symbol locator on extracted CGHD directories. No photographs are bundled."""
from pathlib import Path
import xml.etree.ElementTree as ET
import json, sys, cv2, numpy as np
import torch
from torch import nn
import torch.nn.functional as F

torch.manual_seed(2020)
torch.set_num_threads(4)
device='cuda' if torch.cuda.is_available() else 'cpu'
torch.backends.cudnn.allow_tf32=True
root=Path(sys.argv[1])
extended=True
out=Path(sys.argv[2])
keep={'resistor','capacitor.polarized','capacitor.unpolarized','switch','inductor',
      'voltage.battery','diode','diode.light_emitting'}
if extended: keep.update({'operational_amplifier','transistor.bjt','integrated_circuit','gnd'})
names=['resistor','capacitor','diode','led','battery','ground','inductor','switch','bjt','amp','chip']
alias={'capacitor.unpolarized':'capacitor','capacitor.polarized':'capacitor','diode.light_emitting':'led','voltage.battery':'battery','gnd':'ground','transistor.bjt':'bjt','operational_amplifier':'amp','integrated_circuit':'chip'}
def load(ids):
    records=[]
    for i in ids:
        d=root/f'drafter_{i}'
        for path in sorted((d/'annotations').glob('*.xml')):
            ann=ET.parse(path)
            a=cv2.imread(str(d/'images'/ann.findtext('filename')),cv2.IMREAD_GRAYSCALE)
            im=cv2.resize(a,(384,384),interpolation=cv2.INTER_AREA).astype(np.float32)
            x=np.clip((cv2.blur(im,(21,21))-im-3)/65,0,1)
            y=np.zeros((6,48,48),np.float32)
            for obj in ann.findall('object'):
                if obj.findtext('name') not in keep:continue
                b=obj.find('bndbox')
                l,t,r,v=[float(b.findtext(k)) for k in ('xmin','ymin','xmax','ymax')]
                w,h=(r-l)*48/a.shape[1],(v-t)*48/a.shape[0]
                if min(w,h)<.3:continue
                u,z=(r+l)*24/a.shape[1],(t+v)*24/a.shape[0]
                if not(0<=u<48 and 0<=z<48):continue
                y[:,int(z),int(u)]=[1,u%1-.5,z%1-.5,np.log(w/3),np.log(h/3),names.index(alias.get(obj.findtext('name'),obj.findtext('name')))]
            records.append((x,y))
        print(i,len(records),flush=True)
    x,y=zip(*records)
    return torch.tensor(np.array(x),device=device)[:,None],torch.tensor(np.array(y),device=device)
train,truth=load([3,7,8,10,14,15,18,20] if extended else [3,7,8,10,14,15,18,20,12])
val,expected=load([12] if extended else [5])
layers=[]
ch=1
for i,k in enumerate([8,16,24,32,32,32,32,32]):
    layers.extend([nn.Conv2d(ch,k,3,padding=1,bias=False),nn.BatchNorm2d(k),nn.ReLU()])
    if i<3:layers.append(nn.MaxPool2d(2))
    ch=k
net=nn.Sequential(*layers,nn.Conv2d(ch,16,1)).to(device,memory_format=torch.channels_last)
opt=torch.optim.AdamW(net.parameters(),lr=.003)
epochs=104
sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,epochs,eta_min=.00012)
best=-1
for epoch in range(epochs):
    net.train()
    for ix in torch.randperm(len(train),device=device).split(24):
        x=train[ix];y=truth[ix]
        if torch.rand(())<.5:x=x.flip(2);y=y.flip(2);y[:,2]*=-1
        if torch.rand(())<.5:x=x.flip(3);y=y.flip(3);y[:,1]*=-1
        if torch.rand(())<.5:x=x.transpose(2,3);y=y[:,[0,2,1,4,3,5]].transpose(2,3)
        x=(x*(.66+torch.rand(len(ix),1,1,1,device=device)*.85)).clamp_max(1)
        # Subcell translation with a one-cell border. Reassign offsets across cell boundaries.
        if torch.rand(())<.8:
            dy,dx=torch.randint(-6,7,(2,)).tolist()
            x=x.roll((dy,dx),(2,3))
            n,yy,xx=torch.where(y[:,0]>0)
            z=y[n,:,yy,xx].clone()
            z[:,1]+=dx/8;z[:,2]+=dy/8
            shift=(z[:,1:3]+.5).floor()
            z[:,1:3]-=shift
            xx+=shift[:,0].long();yy+=shift[:,1].long()
            valid=(xx>=0)&(xx<48)&(yy>=0)&(yy<48)
            y=torch.zeros_like(y)
            y[n[valid],:,yy[valid],xx[valid]]=z[valid]
        p=net(x.contiguous(memory_format=torch.channels_last))
        g=y[:,0]
        d=p[:,0].sigmoid()
        cls=F.binary_cross_entropy_with_logits(p[:,0],g,reduction='none')*(d-g).square()
        loc=F.smooth_l1_loss(p[:,1:5],y[:,1:5],beta=.15,reduction='none').sum(1)*g
        cat=F.cross_entropy(p[:,5:],y[:,5].long(),reduction='none')*g
        loss=(cls+loc*.68+cat*.27).sum()/(g.sum()+1)
        opt.zero_grad();loss.backward();opt.step()
    sched.step()
    net.eval()
    with torch.no_grad():
        z=torch.cat([net(x) for x in val.split(12)])
        g=expected[:,0]
        detected=z[:,0].sigmoid()>.29
        correct=(g*detected).sum()
        f1=(2*correct/(detected.sum()+g.sum())).item()
        err=(((z[:,1:5]-expected[:,1:5]).abs().sum(1)*g*detected).sum()/(correct+1)).item()
        acc=((z[:,5:].argmax(1)==expected[:,5])*g*detected).sum()/(correct+1)
        score=f1-.12*err+.15*float(acc)
        if epoch%3==0:print(epoch,round(f1,4),round(err,4),round(score,4),flush=True)
        if score<=best:continue
        best=score
        payload=[]
        for j,m in enumerate(net):
            if not isinstance(m,nn.Conv2d):continue
            if j+1<len(net):m=nn.utils.fuse_conv_bn_eval(m,net[j+1])
            payload.append([[round(float(t),6) for t in a.detach().cpu().flatten()] for a in (m.weight,m.bias)])
        out.write_text(('const Joint20=' if extended else 'const LocatorNet=')+json.dumps(payload,separators=(',',':'))+';\n',encoding='utf8')
