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
gold.update({'263': 'R1:1000:mo R2:1370:gm R3:412:ip R4:1000:pr Vcc:5:vg Vref:2.5:rg Vi::ig U1:MCP6292:pmgvo',
 '268': 'R1:100000:mo C1:150e-12:mo C2:1e-7:gn C3:1e-7:vg Vcc:15:vg Vee:15:gn Ii::mg U1:OPA170:gmnvo',
 '269': 'Vcc:15:vg Vee:15:gn Vi::ig U1:LM7332:ionvo',
 '271': 'R1:9090:mo R2:1010:gm VCC:15:vg VEE:15:gn Vi::ig U1:OPA171:imnvo',
 '274': 'R1:10000:im R2:10000:jp R3:20000:mo R4:20000:pr Vcc:2.75:vg Vee:2.75:gn Vref:0:rg Vi1::ig Vi2::jg U1:TLV6001:pmnvo',
 '275': 'R1:100000:im R2:100000000:mo C1:1.59e-9:mo Vos:-0.00074:pg Vcc:2.5:vg Vee:2.5:gn Vin::ig U1:TLV9002:pmnvo',
 '276': 'R1:1000:am R2:499000:mo R3:100000:pv R4:100000:pg Vcc:5:vg C1:15e-9:ia C2:1e-7:pg C3:1e-7:vg Vin::ig U1:TLV9061:pmgvo',
 '283': 'R1:100000:im R2:1000:mo C1:160e-12:mo V1:2.5:vg V2:2.5:gn Vi::ig U:LMV861:gmnvo',
 '284': 'R1:3300000:ma R2:13000:ao R3:1500:ag C1:4.8e-12:ma Vcc:3.3:vg Ii::mg U1:TLV9002:gmgvo',
 '285': 'R1:0.25:pg R2:715:gm R3:13300:mo R4:10000:og Vbus:5:vg Ii::vp U1:TLV9062:pmgvo',
 '292': 'R4:1000:im R1:100000:ma R2:9000:ao R3:1000:ag C1:1e-7:vg C2:1e-7:gn C3:30e-12:mo Vcc:5:vg Vee:5:gn Vin::ig U1:OPA192:gmnvo',
 '294': 'R1:1000:ip R2:1000:gm R3:19000:mo C1:16e-9:pg C2:82e-12:mo Vcc:2.5:vg Vee:2.5:gn Vin::ig U1:TLV9001:pmnvo',
 '296': 'R1:1000:im R2:1000:mo R3:1000:ip V1:5:vg D1:0.7:bp Vi::ig U1:TLV9062:pmgvo U2:TLV9062:gpgvb',
 '297': 'R2:5900:vr R1:33200:rg R12:47500:oc R11:10000:va R10:10000000:og R9:0.004:hl Vcm:12:hg Vs:3.3:vg C1:1e-7:vg Iin::lg U1:INA381A1:claohrggv',
 '300': 'R1:0.005:sg R1_2:10:sp R2:10:gm C2:1e-7:vg Vcm:12.5:hg Vs:5:vg Vref:2.5:rg C1:8e-6:pm Iin::hs U1:INA214C:pmvgor',
 '310': 'R1:0.1:vh R2:1010:vp R3:50500:pg R4:1010:hm R5:50500:mo Vbus:36:vg Iin::hg U1:OPA192:pmgvo',
 '325': 'R1:49300:ip R2:500:pg R3:153:ob R4:15000:me R5:0.1:eg Rload:0.04:hc VCC:15:vg Vload:36:hg Vi::ig C1:3.2e-9:mo U1:TLV9102:pmgvo T1:2N5686:ebc',
 '326': 'R1:49900:ip R2:249:pg R3:10000:me R4:0.01:vc R5:0.01:eg Vcc:36:vg Vin::ig C1:1e-11:mo U1:OPA2991:pmgvo T1:PBSS4580PA:aoc T2:PBSS4580PA:eac',
 '230': 'R1:75000:ag R2:336000:mo C1:1e-9:ia C2:1e-9:am C3:1e-9:ao Vcc:5:vg Vref:2.5:pg Vi::ig U1:TLV9062:pmgvo',
 '256': 'R1:20000:yb R2:20000:xa R3:10000:xy R4:10000:pr R5:10000:rq Vcc:5:vg C1:1e-6:jq C2:1e-6:ip Vref:2.5:rg Vi::ij U1:OPA374:pxgva U2:OPA374:qygvb',
 '258': 'R1:500:xa R2:500:yb R3:500:am R4:500:mo R5:500:bp R6:500:pr R7:111:xy Vref:2.5:rg Vcc:5:vg Vi::ir U1:OPA4354:ixgva U2:OPA4354:rygvb U3:OPA4354:pmgvo',
 '213': 'R1:100000:am R2:1000:mo R3:8.2:bo C1:1e-6:ia C2:1.2e-9:mb C3:68e-9:og Vi::ig Vee:15:gn Vcc:15:vg Vref:0:pg U1:OPA1612:pmnvb',
 '214': 'R1:1000:am R2:1000:mo R3:1000:ap Vcc:5:vg Vee:-0.23:ng Vi::ig D1:0.7:bp U1A:OPA350:ianva U1B:OPA350:pmnvo U2:OPA350:gpgvb',
 '215': 'R1:0.1:pg R2:7500:gm R3:360000:mo R4:10000:og Vcc:5:vg Vee:-0.23:ng Ii::gp U1:OPA320:pmnvo',
 '220': 'R1:2000000:mo R2:13700:vp R3:280:pg VCC:5:vg C1:3.3e-12:mo C2:1e-6:pg CJ:11e-12:mg Ii::mg U1:OPA323:pmgvo',
 '221': 'R3:10000:vh R2:10000:hl R1:10000:lg Rp:5100:uo Vref:2.5:rg Vpu:10:ug Vcc:5:vg Vtri::ir U1:TLV1701:ilgvo U2:TLV1701:higvo',
 '227': 'R1:402:im Rf:402:mo Vcc:2.5:vg Vee:2.5:gn SD1:0.3:ao SD2:0.3:ma Vi::ig U1:OPA323:gmnva',
 '228': 'R1:10000:ab R2:10000:am R3:10000:ia R4:75000:cg R5:336000:do V1:5:vg V2:2.5:qg Vref:1.25:pg C1:3.3e-9:ag C2:7.5e-10:mb C4:1e-9:bc C5:1e-9:cd C6:1e-9:co Vi::ig U1:TLV9062:pmgvb U2:TLV9062:qdgvo',
 '229': 'R1:10000:bc R2:10000:cp R3:11000:ab R4:23000:hr Vref:2.5:rg Vcc:5:vg C1:2.2e-9:co C2:1.1e-9:pg C3:1e-8:ia C4:1e-8:ah Vi::ig U2:TLV9062:hbgvb U1:TLV9062:pogvo'})

gold.update({
 '336':'Rshunt:1240:hl Vbatt:3.3:vg VCM:24:hg Iload:1e-6:lg U1:INA190A1:loghvvg',
 '349':'R1:1000:va R2:0.06:hl V2:5:vg V1:12:hg C1:1e-7:vg C2:1e-7:vg IG1::lg U1:INA185A1:gghlvo U3:TLV4021R1:ogva',
 '234':'R1:100000:am R2:23000:mo R3:10000:rb R4:162:bp R5:10000:pg R6:10000:og C1:43e-12:mo C2:1e-6:pg Vi::ig Vcc:15:vg Vee:-15:ng Vdd:5:dg Vref:4.096:rg U1:OPA140:ianva U2:OPA2376:pmgdo',
 '244':'R4:10000:ip R3:100:ab R1:10000:mo R2:300000:bm C1:1.6e-9:og C2:33e-12:ma C3:160e-12:pg Vcc:15:vg Vee:15:gn D1:0.7:ob D2:0.7:bo Vi::ig U1:OPA827:pmnva',
 '281':'R1:5100:am R2:20000:mo R3:5100:pa R4:20000:rp Rg:7870:pm Vcm::cg Vref:0:rg Vcc:15:vg Vee:15:gn Vi1::ic Vi2::jc C1:1e-7:gn C2:1e-7:vg U1:TLV171:jmnvo U2:TLV171:ipnva',
 '282':'R1:10000:am R2:10000:mo R3:10000:bp R4:10000:pr R5:10000:yb R6:10000:xa R10:2210:xy Vcm::cg Vref:0:rg Vcc:15:vg Vee:15:gn Vi1::ic Vi2::cj C1:1e-7:gn C2:1e-7:vg U1:TLV171:pmnvo U2:TLV171:jynvb U3:TLV171:ixnva'
})
gold.update({
 '286':'R12:5000:ab R1:1500:bc R2:13700:vp R3:13700:pg R4:6810:dm R5:1200000:me R6:1500:ef R7:13700:vq R8:13700:qg R9:6810:hy R10:1200000:yo R11:1500:ok C10:1e-7:bg C1:1e-5:cg C2:33e-6:cp C3:33e-6:gd C4:15e-9:me C5:1e-5:fg C6:33e-6:fq C7:33e-6:gh C8:15e-9:yo C9:1e-5:kg Vcc:5:vg Vee:0:gn Vin::ig Vnoise::ai U2:TLV9062:pmnve U1:TLV9062:qynvo',
 '287':'Rf:240000000:ma Rin:39200:bm R1:7500:ac R2:7500:cp R3:1800:dg R4:110:rh R5:11000:ho R6:158000:fg V2:3.3:vg V1:1.65:rg Csensor:390e-12:ib Cf:68e-12:ma C1:1e-9:cg C2:1e-9:ad C3:1e-9:dp C4:1e-7:of Vin::ig U1:TLV6742:rmgva U2:TLV6742:phgvo',
 '324':'R1:200000:mo R2:1e6:ao R3:100:bd R4:100:eg R5:1e5:pv R6:1e5:pg C1:2.7e-12:mo C2:2.2e-6:da C3:1e-11:vm C4:4.7e-6:pg V1:5:vg Ii::vm U3:OPA172:pmgvo U1:OPA172:pagvd T1:2N4400:ebm',
 '218':'R1:1690:bo R2:1.6e6:am RLoad:10000:og C1:470e-9:mb Vcc:15:vg Vee:15:gn Vi::ig U1:OPA192:oinva U2:OPA192:gmnvo',
 '223':'Rshunt:0.1:sg R1:1300:sp R2:20000:rp R3:1300:gm R4:20000:mo R5:10000:va R6:10000:ag Vbus:10:hg Vcc:3.3:vg Ii::hs U1:OPA313:pmgvo U2:OPA313:argvr',
 '219':'R1:100000:ra R2:100000:ag R3:576000:ao R4:100000:rb R5:100000:bg Vtriangle::tg Vnoise::it Vcc:5:vg Vee:0:ng Vref:5:rg U1:TLV3201:binvx U2:TLV3201:ainvo'
})
def canon(parts):
 ns={}; vals={}
 for ref,val,nets in parts:
  val=''.join(val.split())
  vals[ref]=float(val) if val and val[0] in '-+.0123456789' and all(x in '-+.0123456789eE' for x in val) else val
  for i,n in enumerate(nets):
   ns.setdefault(n,[]).append(ref if ref.startswith(('R','C')) else ref+'-'+str(i))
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
   observed=[(r['ref'],r['model'] if r['type'] in ('amp','ic','npn','pnp') else r['value'],r['nets']) for r in record.get('parts',[])]
   if 'jumpers' not in record or canon(observed)!=canon([t.split(':') for t in gold[k].split()]):
    raise ValueError('Mismatch '+k)
   seen.add(k)
   print(k,'logical match')
 if not seen:raise ValueError('No reference cases found')
 print(len(seen),'logical matches. Not a package, stimulus or physical assembly certification.')
