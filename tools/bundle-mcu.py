from zipfile import ZIP_DEFLATED,ZipFile,ZipInfo
from pathlib import Path
import json
repo=Path(__file__).resolve().parents[1]
folder=repo/'examples/controllers'
fixtures={}
for file in folder.glob('*.tgarden'):
    q=json.loads(file.read_text('utf8'))
    u=q['parts'][0]
    fixtures[u['name']]=file
rows=json.loads((folder/'measurements.json').read_text('utf8'))
assert len(rows)==len(fixtures)==56
out=['''# 控制器按键实验

可在迹光 0.40.0 的控制器引脚表中点「按键实验」，或解压后打开下表所列的 .tgarden 工程。左边为控制器，右边为 170 孔板和电源。外接开发板放在台面上，直插器件跨 400 孔板的中缝。每个工程只有两根电源线、信号线和参考地线。右板第 7 列连接两个电阻，第 13 列连接 R2 与开关，两组各占不同插孔。

1. 启动仿真，切换 SW1。试算条显示相对控制器参考地的输入电压。点击「高亮」查看该网络。R1 为 10 kΩ 上拉，R2 为 1 kΩ 串联电阻。断开时输入接近电源电压。闭合时电压约为电源电压的 1/11。
2. 把 R2 改成 10 kΩ，再闭合开关。两个等值电阻分压，此时读数应接近电源电压的一半。
3. 恢复电阻值后断开 SW1，选择 U1 的 GPIO 负载试算。用下表信号和参考端，假设输出电阻 25 Ω。拉低时输入点约为电源电压的 1/401。表内数值来自回读的求解记录，保留四位小数。

本练习只模拟外部网络。内部电路按开路处理，未运行主控代码。为突出上拉和分压，省略 MCU 其余电源、复位、时钟、去耦和调试线路。请勿把它当作实物最小系统或生产用 PCB。不同型号的电气限制须参考对应器件手册。

| 工程 | 信号 | 参考 | 断开 V | 闭合 V | 拉低 V | 占孔数 |
|---|---|---|---:|---:|---:|---:|''']
for name,signal,ref,hi,lo,driven,count in sorted(rows):
    out.append(f'| [{name}]({fixtures[name].name}) | {signal} | {ref} | {hi:.4f} | {lo:.4f} | {driven:.4f} | {count} |')
(folder/'README.md').write_text('\n'.join(out)+'\n','utf8',newline='\n')
dest=repo/'packages/TraceGarden-0.40.0-MCU.zip'
with ZipFile(dest,'w') as bundle:
    for file in sorted([*fixtures.values(),folder/'README.md',folder/'measurements.json']):
        info=ZipInfo(file.name,(2026,12,27,0,0,0))
        info.create_system=3
        info.external_attr=0o100644<<16
        bundle.writestr(info,file.read_bytes().replace(b'\r\n',b'\n'),compress_type=ZIP_DEFLATED,compresslevel=9)
print('Bundled',len(rows),'experiments in',dest.name)
