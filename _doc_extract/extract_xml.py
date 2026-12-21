import sys, zipfile, re
from pathlib import Path
import xml.etree.ElementTree as ET
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
for fn in sys.argv[1:3]:
    p=Path(fn); out=Path(sys.argv[3])/(p.stem+'.md')
    with zipfile.ZipFile(p) as z:
        root=ET.fromstring(z.read('word/document.xml'))
    lines=[f'# FILE: {p.name}']
    body=root.find(W+'body')
    for idx,child in enumerate(list(body)):
        if child.tag==W+'p':
            txt=''.join((t.text or '') for t in child.iter(W+'t')).strip()
            if txt: lines.append(f'P{idx}: {txt}')
        elif child.tag==W+'tbl':
            lines.append(f'## TABLE {idx}')
            for ri,tr in enumerate(child.findall('.//'+W+'tr')):
                vals=[]
                for tc in tr.findall('./'+W+'tc'):
                    vals.append(''.join((t.text or '') for t in tc.iter(W+'t')).replace('\n',' / ').strip())
                lines.append(f'R{ri}: ' + ' || '.join(vals))
    out.write_text('\n'.join(lines),encoding='utf-8'); print(out, len(lines))
