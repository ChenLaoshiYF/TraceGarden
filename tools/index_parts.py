"""Build a portable, attribution-preserving Fritzing part metadata catalog."""
import json, sys
from pathlib import Path
import xml.etree.ElementTree as ET

repo = Path(sys.argv[1])
target = Path(__file__).resolve().parents[1]/'data'
target.mkdir(exist_ok=True)
records = []
for group in ['core','contrib','obsolete']:
    for path in sorted((repo/group).glob('*.fzp')):
        m = ET.parse(path).getroot()
        pins = m.findall('connectors/connector')
        props = {(p.get('name') or '').lower(): (p.text or '').strip() for p in m.findall('properties/property')}
        def text(key):
            return (m.findtext(key) or '').strip()
        records.append(dict(
            moduleId=m.get('moduleId'), name=text('title') or path.stem,
            file=path.name, group=group, author=text('author'), family=props.get('family',''),
            tags=[e.text for e in m.findall('tags/tag') if e.text], props=props,
            pins=[p.get('name') or p.get('id') for p in pins],
            connectorIds=[p.get('id') for p in pins],
            buses=[[n.get('connectorId') for n in b.findall('nodeMember')] for b in m.findall('buses/bus')],
            svg=(m.find('views/breadboardView/layers').get('image','') if m.find('views/breadboardView/layers') is not None else '')
        ))
print('Records',len(records),'IDs',len(set(r['moduleId'] for r in records)))
(target/'parts.json').write_text(json.dumps(records,separators=(',',':'),ensure_ascii=False),encoding='utf8')
(target/'LICENSE.parts.txt').write_bytes((repo/'LICENSE.txt').read_bytes())
