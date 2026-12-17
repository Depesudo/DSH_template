"""Run only in the disposable Debian build container. Keep all runtime files private to the plugin."""
from pathlib import Path
import os, re, shutil, subprocess
out=Path('/out')
for name in ['bin','lib','poppler/bin','licenses','fonts']:
    (out/name).mkdir(parents=True,exist_ok=True)
def copydir(src,dest):
    # Dereference distribution-owned links, including registry files under /etc.
    def skip(folder,names):
        return [name for name in names if not (Path(folder)/name).exists() or name in ('__pycache__','.lock')]
    shutil.copytree(src,dest,dirs_exist_ok=True,ignore=skip)
office=Path('/usr/lib/libreoffice')
copydir(office,out/'office')
copydir('/usr/share/poppler',out/'poppler/share/poppler')
copydir('/usr/share/fonts/truetype/liberation2',out/'fonts')
if Path('/usr/share/libreoffice').exists():copydir('/usr/share/libreoffice',out/'office/share')
# Debian locates its UNO deployment and settings under system-wide absolute URLs.
# Use LibreOffice's own relocatable bootstrap variables inside the private tree.
copydir('/etc/libreoffice/registry',out/'office/share/registry')
program=out/'office/program'
for rc in program.glob('*rc'):
    if not rc.is_file():continue
    data=rc.read_bytes()
    new=(data.replace(b'file:///usr/lib/libreoffice',b'${ORIGIN}/..')
             .replace(b'file:///etc/libreoffice/registry',b'${BRAND_BASE_DIR}/share/registry')
             .replace(b'file:///usr/share/libreoffice',b'${BRAND_BASE_DIR}/share')
             .replace(b' dconf:*',b'')
             .replace(b' file:///usr/share/java/hsqldb1.8.0.jar',b''))
    if new!=data:rc.write_bytes(new)
assert (program/'fundamentalrc').read_text().startswith('[Bootstrap]') and (out/'office/share/registry/main.xcd').is_file()
tools=['pdftotext','pdftocairo','pdffonts','pdftoppm','pdfinfo']
for tool in tools:shutil.copy2('/usr/bin/'+tool,out/'poppler/bin'/tool)
# Keep the system ABI (dynamic loader, libc); collect resolved dependencies of every renderer module.
# NSS dynamically loads its crypto providers relative to libnss3.so when
# Writer exports a PDF. These modules do not appear in the regular ldd list.
for package in ['libnss3','libnspr4','libsqlite3-0']:
    for filename in subprocess.check_output(['dpkg-query','-L',package],text=True).splitlines():
        lib=Path(filename)
        if lib.is_file() and '.so' in lib.name and '/lib/' in filename:
            shutil.copy2(lib,out/'lib'/lib.name)
roots=[office/'program',out/'poppler/bin',out/'lib']
for folder in roots:
    for path in folder.glob('*'):
        if not path.is_file():continue
        with path.open('rb') as f:
            if f.read(4)!=b'\x7fELF':continue
        result=subprocess.run(['ldd',str(path)],capture_output=True,text=True,env=dict(os.environ,LD_LIBRARY_PATH=str(office/'program')))
        for name,src in re.findall(r'^\s*(\S+) => (/\S+)',result.stdout,flags=re.M):
            if name in ('libc.so.6','libdl.so.2','libm.so.6','libpthread.so.0','librt.so.1','libresolv.so.2','libutil.so.1') or '/' in name:continue
            target=out/'lib'/name
            if not target.exists() and not (out/'office/program'/name).exists():shutil.copy2(src,target)
for uri in ['/usr/share/common-licenses']:
    copydir(uri,out/'licenses/common-licenses')
for path in Path('/usr/share/doc').glob('*/copyright'):
    if path.is_file():shutil.copyfile(path,out/'licenses'/(path.parent.name+'-copyright'))
(out/'licenses/debian-sources.tsv').write_bytes(subprocess.check_output(['dpkg-query','-W','-f=${Package}\\t${Version}\\t${source:Package}\\t${source:Version}\\n']))
(out/'fonts.conf').write_text('''<?xml version="1.0"?>
<fontconfig>
 <dir prefix="relative">fonts</dir>
 <dir prefix="relative">office/share/fonts/truetype</dir>
 <dir>/usr/share/fonts</dir>
 <cachedir prefix="xdg">fontconfig</cachedir>
</fontconfig>''')
for name in tools+['soffice']:
    program='office/program/soffice.bin' if name=='soffice' else 'poppler/bin/'+name
    wrapper=out/'bin'/name
    wrapper.write_text('''#!/bin/sh
set -eu
PATH=/usr/bin:/bin
export PATH
root=$(CDPATH= cd -- "${0%/*}/.." && pwd -P)
export LD_LIBRARY_PATH="$root/office/program:$root/lib"
export FONTCONFIG_FILE="$root/fonts.conf" POPPLER_DATADIR="$root/poppler/share/poppler"
export SAL_USE_VCLPLUGIN=svp
unset URE_BOOTSTRAP UNO_PATH
exec "$root/'''+program+'''" "$@"
''')
    wrapper.chmod(0o755)
    if name=='soffice':
        # The headless binary can request a normal restart after initializing
        # a fresh user profile. Mimic that one launcher step without a system install.
        start='"$root/office/program/soffice.bin" "$@"'
        wrapper.write_text(wrapper.read_text().replace('exec '+start,
            'status=0\n'+start+' || status=$?\n[ "$status" -eq 81 ] || exit "$status"\nexec '+start))
