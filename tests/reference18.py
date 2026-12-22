"""Logical circuit spot checks. Compare incidence independent of net naming and passive orientation."""
import json,pathlib

gold={
'261':'R1:845:mo R2:1040:im R3:5560:mr Vcc:5:vg Vref:5:rg Vi::ig U1:TLV9062:gmgvo',
'262':'R1:1000:mo R2:777:rm R3:402:ip R4:1000:pg Vcc:5:vg Vref:2.5:rg Vi::ig U1:TSV912:pmgvo',
'264':'R1:11100:mo R2:6810:im VCC:5:vg Vref:1.259:pg Vi::ig U1:TLV9001:pmgvo',
'270':'R1:10000:im R2:20000:mo Vcc:15:vg Vee:15:gn Vi::ig U1:TLV170:gmnvo',
'272':'R1:20500:im R2:2050:jm R3:20000:mo VCC:5:vg VEE:5:gn Vi1::ig Vi2::jg U1:TLV170:gmnvo',
'293':'R1:1000:im R2:20000:mo C1:3.9e-9:mo Vcc:2.5:vg Vee:2.5:gn Vin::ig U1:TLV9002:gmnvo',
'231':'R1:10000:ao R2:10000:am R3:10000:ia C1:3.3e-9:ag C2:7.5e-10:mo V1:5:vg Vref:1.25:pg Vi::ig U1:TLV9062:pmgvo',
'225':'R1:11000:ao R2:23000:pr C1:1e-8:ia C2:1e-8:ap Vcc:5:vg Vref:2.5:rg Vi::ig U1:TLV9062:pogvo',
'226':'R1:10000:ia R2:10000:ap C1:2.2e-9:ao C2:1.1e-9:pg Vcc:5:vg Vref:2.5:rg Vi::ir U1:TLV9062:pogvo',
'224':'R1:1000:am R4:9000:mo R2:4990:rp R3:4990:pg C1:0.000015:ga C2:0.0000068:ip Vcc:5:vg Vref:5:rg Vi::ig U1:TLV9062:pmgvo'}
def canon(parts):
 ns={}; vals={}
 for ref,val,nets in parts:
  vals[ref]=float(val) if val and val[0].isdigit() else val
  for i,n in enumerate(nets):
   ns.setdefault(n,[]).append(ref if ref[0] in 'RC' else ref+'-'+str(i))
 return vals,sorted(sorted(l) for l in ns.values())

if __name__=='__main__':
 import argparse
 parser=argparse.ArgumentParser(description='Check selected logical diagrams from batch-pdf18 output.')
 parser.add_argument('results',nargs='+',type=pathlib.Path)
 args=parser.parse_args()
 seen=set()
 for result in args.results:
  for record in json.loads(result.read_text('utf8')):
   k=record['file'].lower().removeprefix('sboa').removesuffix('.pdf')
   if record['num']!=1 or k not in gold:continue
   observed=[(r['ref'],r['model'] if r['type']=='amp' else r['value'],r['nets']) for r in record.get('parts',[])]
   if 'jumpers' not in record or canon(observed)!=canon([t.split(':') for t in gold[k].split()]):
    raise ValueError('Mismatch '+k)
   seen.add(k)
   print(k,'logical match')
 if not seen:raise ValueError('No reference cases found')
 print(len(seen),'logical matches. Not a package, stimulus or physical assembly certification.')
