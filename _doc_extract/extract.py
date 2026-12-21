import sys, json, zipfile, re
from pathlib import Path
from docx import Document
for fn in sys.argv[1:]:
    p=Path(fn)
    doc=Document(str(p))
    lines=[]
    lines.append(f'# FILE: {p.name}')
    for i,para in enumerate(doc.paragraphs):
        t=para.text.strip()
        if t: lines.append(f'P{i}: {t}')
    for ti,table in enumerate(doc.tables):
        lines.append(f'## TABLE {ti}')
        for ri,row in enumerate(table.rows):
            vals=[c.text.replace('\n',' / ').strip() for c in row.cells]
            lines.append(f'R{ri}: ' + ' || '.join(vals))
    out=p.stem+'.md'
    (Path(sys.argv[3])/out).write_text('\n'.join(lines),encoding='utf-8')
    print(out, 'paras',len(doc.paragraphs),'tables',len(doc.tables))
