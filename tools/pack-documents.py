"""Connected build only. Produce a deterministic-layout, digest-bound ZIP for the installed plugin."""
from pathlib import Path
import hashlib, json, os, shutil, stat, sys, zipfile

root=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
win=os.name=='nt'
required=['office/share/fonts/truetype/SourceHanSansCN-Regular.otf','licenses/font-OFL.txt','sources.json']
required+=['office/program/soffice.com' if win else 'bin/soffice']
required+=[('poppler/bin/'+x+'.exe' if win else 'bin/'+x) for x in ['pdftotext','pdffonts','pdftocairo','pdftoppm','pdfinfo']]
for name in required:
    if not (root/name).is_file():raise RuntimeError('Missing '+name)
font=root/required[0]
if not (500000 < font.stat().st_size <= 20*1024**2) or font.read_bytes()[:4]!=b'OTTO':
    raise RuntimeError('Invalid CJK font')
if 'OPEN FONT LICENSE' not in (root/required[1]).read_text('utf8').upper():
    raise RuntimeError('Missing OFL')
out.parent.mkdir(exist_ok=True,parents=True)
seen=set()
with zipfile.ZipFile(out,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=5) as z:
    for p in sorted(root.rglob('*')):
        if p.is_symlink():raise ValueError('Unresolved tool link '+str(p))
        if p.is_dir():continue
        name=p.relative_to(root).as_posix()
        if not p.is_file() or ':' in name or chr(92) in name or name in seen:raise ValueError(name)
        seen.add(name)
        b=p.read_bytes()
        file=zipfile.ZipInfo(name)
        file.create_system=3
        file.external_attr=((stat.S_IFREG|(0o755 if p.stat().st_mode & 0o111 else 0o644))<<16)
        file.extra=b'\xad\xde\x20\x00'+hashlib.sha256(b).digest()
        z.writestr(file,b,compress_type=zipfile.ZIP_DEFLATED,compresslevel=5)
print('Document tools packed:',len(seen),'files,',out.stat().st_size,'bytes')
