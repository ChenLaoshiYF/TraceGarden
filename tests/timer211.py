"""Run on batch-pdf18.cjs results for TI SBOA574."""
import json,sys
from pathlib import Path
row=next(r for r in json.loads(Path(sys.argv[1]).read_text('utf8')) if r['file'].lower()=='sboa574.pdf')
assert '八脚' in row['error']
parts={p['ref']:p for p in row['parts']}
for ref,value in dict(RD=5000,RG1=2490,RG2=2000,CD=1e-8,CF=6.8e-6).items():
    assert float(parts[ref]['value'])==value
timer=parts['U555']
assert timer['model']=='TLC555-Q1'
pins=dict(zip(timer['pins'],timer['nets']))
nets={k:p['nets'] for k,p in parts.items()}
assert pins['DISCH']==pins['THRES']==nets['CD'][0]==nets['RD'][0]
assert pins['TRIG']==nets['R2'][1]!=nets['R1'][1]
assert pins['OUT']==nets['R3'][0]
assert pins['VDD']=='VDD'
assert nets['U']==[nets['C2'][0],nets['RG1'][0],'VSS','VCC',nets['CF'][1]]
print("SBOA574 five visible timer terminals, subscript values and incomplete-package refusal passed")
