"""Connected build. Public upstream archives only. No runtime network dependencies."""
import hashlib, json, os, platform, re, shutil, subprocess, sys, time, urllib.request, zipfile
from pathlib import Path
base=Path(__file__).resolve().parents[1]
stage=base/'dist'/'document-stage'
payload=stage/'payload'
stage.mkdir(parents=True,exist_ok=False)
payload.mkdir()
sources={}
def get(url,dest,sha=None):
    dest.parent.mkdir(parents=True,exist_ok=True)
    subprocess.run(['curl.exe' if os.name=='nt' else 'curl','-fsSL','--retry','4','--proto','=https','--proto-redir','=https','-o',str(dest),url],check=True)
    with dest.open('rb') as f:h=hashlib.file_digest(f,'sha256').hexdigest()
    if sha and h!=sha:raise ValueError('Digest mismatch '+dest.name)
    sources[dest.name]={'url':url,'sha256':h}
def output(*args):
    return subprocess.check_output(args,text=True).strip()
def win():
    # Choose an official stable msi; refuse any untrusted publisher before administrative extraction.
    mirror='https://download.documentfoundation.org/libreoffice/stable/'
    get(mirror,stage/'versions.html')
    versions=sorted(set(re.findall(r'href="(\d+\.\d+\.\d+)/"',(stage/'versions.html').read_text('utf8'))),key=lambda x:tuple(map(int,x.split('.'))))
    version=versions[-1]
    name='LibreOffice_'+version+'_Win_x86-64.msi'
    msi=stage/name
    get(mirror+version+'/win/x86_64/'+name,msi)
    subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-Command',
     "$s=Get-AuthenticodeSignature -LiteralPath $env:OFFICE_MSI; if($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'The Document Foundation'){throw 'Invalid LibreOffice signature'}"],
     env=dict(os.environ,OFFICE_MSI=str(msi)),check=True)
    target=stage/'msi'
    target.mkdir()
    subprocess.run(['msiexec.exe','/a',str(msi),'/qn','/norestart','TARGETDIR='+str(target)],check=True,timeout=600)
    app=next(target.rglob('soffice.com')).parent.parent
    shutil.copytree(app,payload/'office',ignore=shutil.ignore_patterns('*.msi'))
    sources['LibreOffice source']='https://download.documentfoundation.org/libreoffice/src/'+version+'/'
    tag='v25.12.0-0'
    get('https://api.github.com/repos/oschwartz10612/poppler-windows/releases/tags/'+tag,stage/'poppler-release.json')
    release=json.loads((stage/'poppler-release.json').read_text(encoding='utf8'))
    artifact=next(a for a in release['assets'] if a['name'].endswith('.zip'))
    if not re.fullmatch('sha256:[a-f0-9]{64}',artifact.get('digest') or ''):raise RuntimeError('No GitHub digest for Poppler')
    get(artifact['browser_download_url'],stage/'poppler.zip',artifact['digest'][7:])
    with zipfile.ZipFile(stage/'poppler.zip') as z:z.extractall(stage/'poppler')
    lib=next((stage/'poppler').rglob('pdftotext.exe')).parent.parent
    shutil.copytree(lib,payload/'poppler')
    for i,p in enumerate((stage/'poppler').rglob('*')):
        if p.is_file() and any(s in p.name.lower() for s in ('license','copying','copyright','notice')):
            shutil.copyfile(p,payload/'licenses'/('poppler-'+str(i)+'-'+p.name))
    get('https://www.gnu.org/licenses/old-licenses/gpl-2.0.txt',payload/'licenses'/'GPL-2.0.txt')
    get('https://raw.githubusercontent.com/oschwartz10612/poppler-windows/'+tag+'/LICENSE',payload/'licenses'/'poppler-windows-LICENSE')
    sources['Poppler source']='https://poppler.freedesktop.org/poppler-25.12.0.tar.xz'
    sources['Poppler builds']='https://github.com/conda-forge/poppler-feedstock'
    sources['Poppler data']='https://poppler.freedesktop.org/'
    sources['LibreOffice notices']='office/LICENSE.html'
def linux():
    # An isolated, native-architecture Debian build; do not copy tools from the developer machine.
    image='debian:bookworm-slim'
    subprocess.run(['docker','pull',image],check=True)
    sources['image']=output('docker','image','inspect','-f','{{index .RepoDigests 0}}',image)
    subprocess.run(['docker','run','--rm','-v',str(payload)+':/out','-v',str(base/'tools'/'stage-linux-documents.py')+':/build.py:ro',image,
     '/bin/sh','-ec','apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends libreoffice-writer-nogui poppler-utils poppler-data fonts-liberation2 python3; python3 /build.py; chown -R '+str(os.getuid())+':'+str(os.getgid())+' /out'],check=True)
    # Detect host-specific distribution launchers, missing shared libraries and profile errors
    # before packaging. Exercise the staged tree outside the build container.
    probe=stage/'probe'
    probe.mkdir()
    env={'PATH':'/nonexistent','HOME':str(probe),'LANG':'C.UTF-8'}
    exe=str(payload/'bin/soffice')
    try:
        subprocess.run([exe,'--headless','--version'],env=env,check=True,timeout=30)
        (probe/'document.txt').write_text('Offline test')
        subprocess.run([exe,'-env:UserInstallation='+(probe/'profile').as_uri(),'--headless','--convert-to','pdf','document.txt'],cwd=probe,env=env,check=True,timeout=60)
        assert (probe/'document.pdf').read_bytes().startswith(b'%PDF')
    except Exception:
        cmd=[exe,'-env:UserInstallation='+(probe/'profile').as_uri(),'--headless','--convert-to','pdf','document.txt']
        trace=probe/'conversion.trace'
        if shutil.which('strace'):cmd=['strace','-f','-e','trace=file','-o',str(trace)]+cmd
        subprocess.run(cmd,cwd=probe,env=dict(env,SAL_LOG='+WARN'),timeout=60)
        if trace.exists():
            for line in trace.read_text(errors='replace').splitlines()[-1800:]:
                if 'ENOENT' in line and ('libreoffice' in line or '.so' in line or '/payload' in line):print(line[:250])
        program=payload/'office/program'
        subprocess.run(['ldd',str(program/'soffice.bin')],env=dict(os.environ,LD_LIBRARY_PATH=str(program)+':'+str(payload/'lib')))
        for p in ['fundamentalrc','bootstraprc','unorc']:
            if (program/p).is_file():print((program/p).read_text(),flush=True)
        raise
    sources['Debian sources']='https://sources.debian.org/ (see licenses/debian-sources.tsv for exact versions)'
    sources['Debian archive']='https://snapshot.debian.org/'
if os.name=='nt':
    (payload/'licenses').mkdir()
    win()
else:linux()
font='https://raw.githubusercontent.com/adobe-fonts/source-han-sans/2.005R/'
get(font+'SubsetOTF/CN/SourceHanSansCN-Regular.otf',payload/'office/share/fonts/truetype/SourceHanSansCN-Regular.otf')
get(font+'LICENSE.txt',payload/'licenses/font-OFL.txt')
sources['target']=platform.system()+'-'+platform.machine()
(payload/'sources.json').write_text(json.dumps(sources,indent=2),encoding='utf8')
subprocess.run([sys.executable,str(base/'tools/pack-documents.py'),str(payload),str(base/'dist/document-tools.zip')],check=True)
