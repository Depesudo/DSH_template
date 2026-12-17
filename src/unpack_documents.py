"""Install the exact embedded ZIP in a private cache. No downloads or system installation."""
from pathlib import Path, PurePosixPath
import hashlib, os, shutil, stat, sys, tempfile, zipfile

def digest(stream):
    h=hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024*1024),b''):
        h.update(chunk)
    return h.hexdigest()

def private(p):
    info=p.lstat()
    if not stat.S_ISDIR(info.st_mode) or p.resolve()!=p or (os.name=='posix' and
        (info.st_uid!=os.getuid() or info.st_mode & 0o022)):
        raise ValueError('Unsafe tool directory')

from contextlib import contextmanager
import tarfile

@contextmanager
def open_archive(archive):
    if archive.exists():
        with archive.open('rb') as f:
            yield f
        return
    # The diagnostic CLI in the installer reads the same payload as the installed plugin.
    # No duplicate runtime, shell, tar executable, PATH search or external downloads.
    tgz=archive.parent.parent/'plugin.tgz'
    if archive.name=='document-tools.zip' and tgz.is_file():
        with tarfile.open(tgz,'r|gz') as t:
            for item in t:
                if item.name!='package/runtime/document-tools.zip':continue
                if not item.isfile() or not 0<item.size<1200*1024**2:raise ValueError('Invalid tool ZIP in installer')
                with t.extractfile(item) as stream, tempfile.TemporaryFile('w+b') as f:
                    shutil.copyfileobj(stream,f,length=1024*1024)
                    f.seek(0)
                    yield f
                return
    raise ValueError('Missing document tools')

def install(archive,sha,base):
    archive=Path(archive)
    base=Path(base)
    if not base.is_absolute() or len(sha)!=64 or any(x not in '0123456789abcdef' for x in sha):
        raise ValueError('Invalid installation target')
    base.mkdir(mode=0o700,exist_ok=True)
    private(base)
    dest=base/sha[:24]
    with open_archive(archive) as raw:
        if digest(raw)!=sha:
            raise ValueError('Tool archive digest mismatch')
        with zipfile.ZipFile(raw) as z:
            items=z.infolist()
            if not items or len(items)>30000 or sum(i.file_size for i in items)>2400*1024**2:
                raise ValueError('Tool archive size invalid')
            if dest.exists():
                private(dest)
                if (dest/'installed.sha256').read_text('ascii')!=sha:
                    raise ValueError('Invalid tool cache marker')
                # Inspect the complete private tree once per plugin process.
                for i in items:
                    p=dest/i.filename
                    if not stat.S_ISREG(p.lstat().st_mode) or p.stat().st_size!=i.file_size or p.resolve()!=p:
                        raise ValueError('Cached tool modified or missing')
                    with p.open('rb') as f:
                        if bytes.fromhex(digest(f))!=i.extra[4:36]:
                            raise ValueError('Cached tool hash mismatch')
                return
            temp=Path(tempfile.mkdtemp(prefix='stage-',dir=base))
            try:
                for i in items:
                    parts=PurePosixPath(i.filename).parts
                    if (not parts or '..' in parts or i.filename.startswith('/') or ':' in i.filename or
                        chr(92) in i.filename or i.is_dir() or stat.S_ISLNK(i.external_attr>>16) or
                        i.extra[:4]!=b'\xad\xde\x20\x00'):
                        raise ValueError('Invalid document tool entry')
                    path=temp.joinpath(*parts)
                    path.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
                    with z.open(i) as f,path.open('xb') as out:
                        shutil.copyfileobj(f,out)
                    with path.open('rb') as f:
                        if bytes.fromhex(digest(f))!=i.extra[4:36]:
                            raise ValueError('Tool digest mismatch')
                    if os.name=='posix':
                        path.chmod(0o700 if (i.external_attr>>16)&0o111 else 0o600)
                (temp/'installed.sha256').write_text(sha,encoding='ascii')
                try:temp.rename(dest)
                except OSError:
                    if not dest.is_dir():raise
                    private(dest)
                    if (dest/'installed.sha256').read_text('ascii')!=sha:raise
            finally:
                if temp.exists():shutil.rmtree(temp)

if __name__=='__main__':
    install(*sys.argv[1:])
