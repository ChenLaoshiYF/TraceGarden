"""Summarize PDF evidence, without treating generated layouts as certified."""
import argparse
import csv
import json
from pathlib import Path

def summarize(files):
    seen = set()
    for path in files:
        for row in json.loads(path.read_text(encoding='utf8')):
            key = row['sha256']
            if key in seen:
                raise ValueError('Duplicate document: ' + row['file'])
            seen.add(key)
            parts = row.get('parts', [])
            missing = [p['ref'] for p in parts if p['type'] in ('resistor','capacitor') and not p['value']]
            pins = [p['ref']+'.'+str(pin) for p in parts
                    for pin,net in zip(p['pins'],p['nets'],strict=True) if not net]
            uncertain = [p['ref'] for p in parts if p.get('unverified23')]
            yield [row['file'],row.get('raster') or row['num'],len(parts),
                   ' '.join(missing),' '.join(pins),' '.join(uncertain),
                   row.get('error') or '候选板待独立复核',' / '.join(row.get('warnings',[])),key]

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('inputs',type=Path,nargs='+')
    args = parser.parse_args()
    rows = list(summarize(args.inputs))
    with args.output.open('x',newline='',encoding='utf-8-sig') as out:
        writer = csv.writer(out)
        writer.writerow(['文件','页码','条目数','无值阻容','空端点','需复核器件','排板结果','告警','SHA256'])
        for row in rows:
            writer.writerow(["'"+s if isinstance(s,str) and s.lstrip().startswith(('=', '+', '-', '@')) else s for s in row])
    print(len(rows), 'documents,',sum(bool(r[2]) for r in rows),'with extracted items')
