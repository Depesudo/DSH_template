#!/usr/bin/env python3
"""Promote only the exact already-accepted Actions artifacts, no rebuild.
Run in the repository's version-specific trusted release workflow.
"""
import hashlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import time
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
RELEASE = ROOT / "releases" / "0.4.0-alpha.3"
M = json.loads((RELEASE / "release-manifest.json").read_text(encoding="utf-8"))
REPO = M["repository"]
TAG = M["tag"]
SOURCE = M["source_commit"]
RUN = M["workflow_run_id"]
ENDPOINT = f"repos/{REPO}"

def require(ok, message):
    if not ok:
        raise RuntimeError(message)

def gh(*args, stdout=None):
    return subprocess.run(["gh", *args], check=True, stdout=stdout)

def api(path):
    return json.loads(subprocess.check_output(["gh", "api", path], text=True))

def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def download(endpoint, path, *args):
    with path.open("wb") as output:
        gh("api", *args, endpoint, stdout=output)

def tag_sha():
    result = subprocess.check_output(["git", "ls-remote", "--tags",
        f"https://github.com/{REPO}.git", f"refs/tags/{TAG}", f"refs/tags/{TAG}^{{}}"], text=True)
    refs = dict(line.split("\t", 1)[::-1] for line in result.splitlines())
    return refs.get(f"refs/tags/{TAG}^{{}}", refs.get(f"refs/tags/{TAG}"))

def matching_release():
    # Drafts are not reliably visible through the tag endpoint. Match the
    # exact tag in the authenticated release collection, across all pages.
    rows = json.loads(subprocess.check_output(
        ["gh", "api", "--paginate", "--slurp", f"{ENDPOINT}/releases?per_page=100"], text=True))
    found = [x for page in rows for x in page if x["tag_name"] == TAG]
    require(len(found) <= 1, "Ambiguous existing release")
    return found[0] if found else None

def await_release(release_id):
    # The create response is authoritative for the ID; subsequent reads
    # may briefly lag. Never create another draft on a read failure.
    for attempt in range(6):
        try:
            rel = api(f"{ENDPOINT}/releases/{release_id}")
            if rel["tag_name"] == TAG and rel["prerelease"]:
                return rel
        except subprocess.CalledProcessError:
            pass
        if attempt < 5:
            time.sleep(2 ** attempt)
    raise RuntimeError("Release ID not visible in expected prerelease state")

def verify_assets(rel, local, scratch, allow_missing=False):
    assets = api(f"{ENDPOINT}/releases/{rel['id']}/assets?per_page=100")
    found = {x["name"]: x for x in assets}
    require(len(found) == len(assets), "Duplicate release assets")
    require(set(found) <= set(local), "Unexpected release asset; refuse to overwrite")
    for name, asset in found.items():
        expected = local[name]
        require(asset["state"] == "uploaded" and asset["size"] == expected.stat().st_size,
                f"Incorrect release asset state/size: {name}")
        expected_digest = "sha256:" + digest(expected)
        if asset.get("digest"):
            require(asset["digest"] == expected_digest, f"Release asset digest mismatch: {name}")
        else:
            # Older API deployments may omit digest; retrieve original bytes.
            received = scratch / "asset-recheck"
            download(f"{ENDPOINT}/releases/assets/{asset['id']}", received,
                     "-H", "Accept: application/octet-stream")
            require(digest(received) == digest(expected), f"Release asset download mismatch: {name}")
            received.unlink()
        print("RELEASE ASSET VERIFIED", name, expected_digest, flush=True)
    missing = set(local) - set(found)
    require(allow_missing or not missing, "Missing release assets")
    return missing

def main():
    require(os.environ.get("GITHUB_REPOSITORY") == REPO, "Wrong repository")
    require(os.environ.get("GITHUB_REF") == "refs/heads/release/0.4.0-alpha.3", "Wrong release branch")
    require(os.environ.get("GH_TOKEN"), "GitHub Actions token required")
    require(re.fullmatch(r"[a-f0-9]{40}", SOURCE), "Invalid source commit")
    run = api(f"{ENDPOINT}/actions/runs/{RUN}")
    require(run["head_sha"] == SOURCE and run["head_branch"] == M["source_branch"] and
            run["status"] == "completed" and run["conclusion"] == "success" and
            run["run_attempt"] == M["workflow_run_attempt"], "Original run is not exact accepted run")
    jobs = api(f"{ENDPOINT}/actions/runs/{RUN}/attempts/{M['workflow_run_attempt']}/jobs?per_page=100")
    require(jobs["total_count"] == M["verified_jobs"] == 17 and len(jobs["jobs"]) == 17 and
            all(j["status"] == "completed" and j["conclusion"] == "success" for j in jobs["jobs"]) and
            sum(j["name"] == "compatibility-gate" for j in jobs["jobs"]) == 1, "Compatibility gate not passed")
    artifacts = api(f"{ENDPOINT}/actions/runs/{RUN}/artifacts?per_page=100")
    require(artifacts["total_count"] == 3 and len(artifacts["artifacts"]) == 3, "Expected exactly three artifacts")
    by_id = {x["id"]: x for x in artifacts["artifacts"]}
    require(set(by_id) == {a["id"] for a in M["artifacts"]}, "Unexpected artifact IDs")

    with tempfile.TemporaryDirectory(prefix="dsh-accepted-release-") as d:
        scratch = pathlib.Path(d)
        local = {}
        for a in M["artifacts"]:
            actual = by_id[a["id"]]
            require(not actual["expired"] and actual["name"] == a["artifact"] and
                    actual["size_in_bytes"] == a["size"] and
                    actual["digest"] == "sha256:" + a["sha256"], "Artifact metadata mismatch")
            p = scratch / a["filename"]
            download(f"{ENDPOINT}/actions/artifacts/{a['id']}/zip", p)
            require(p.stat().st_size == a["size"] and digest(p) == a["sha256"],
                    "Downloaded original artifact digest/size mismatch")
            with zipfile.ZipFile(p) as z:
                require(z.testzip() is None, "ZIP CRC failed")
                names = z.namelist()
                if "linux-x64-self-contained" in p.name:
                    require(f"dsh-template-center-{M['version']}-linux-x64.tar.gz" in names, "Missing inner tar")
                else:
                    manifest = json.loads(z.read("offline-manifest.json"))
                    require(manifest["version"] == M["version"], "Unexpected kit version")
                    require("plugin.tgz" in names, "Missing plugin.tgz")
                    if "linux-preinstalled" in p.name:
                        sha = hashlib.sha256(z.read("plugin.tgz")).hexdigest()
                        require(manifest["platform"] == "linux" and manifest["arch"] == "any" and
                            sha == M["universal_tgz_sha256"] ==
                            manifest["portablePayload"]["archiveSha256"], "Wrong universal kit")
                    else:
                        require(manifest["platform"] == "win32" and manifest["arch"] == "x64", "Wrong Windows kit")
            local[p.name] = p
            print("ORIGINAL ARTIFACT VERIFIED", a["id"], p.name, a["sha256"], flush=True)
        for name in ["SHA256SUMS.txt", "release-manifest.json", "BUILD-OFFLINE.md"]:
            p = scratch / name
            shutil.copyfile(RELEASE / name, p)
            local[name] = p
        require((RELEASE / "SHA256SUMS.txt").read_text(encoding="utf-8") ==
                "".join(a["sha256"] + "  " + a["filename"] + "\n" for a in M["artifacts"]),
                "Checksum manifest disagreement")
        current = tag_sha()
        require(current in (None, SOURCE), "Existing tag points elsewhere; stop without moving it")
        if current is None:
            gh("api", "--method", "POST", f"{ENDPOINT}/git/refs",
               "-f", f"ref=refs/tags/{TAG}", "-f", f"sha={SOURCE}")
        require(tag_sha() == SOURCE, "Tag verification failed")
        print("TAG VERIFIED", TAG, SOURCE, flush=True)

        rel = matching_release()
        if rel is None:
            created = json.loads(subprocess.check_output(["gh","api","--method","POST",f"{ENDPOINT}/releases",
                "-f",f"tag_name={TAG}","-f",f"target_commitish={SOURCE}",
                "-f",f"name=DSH Template Center {M['version']}",
                "-f","body="+(RELEASE/"RELEASE-NOTES.md").read_text(encoding="utf-8"),
                "-F","draft=true","-F","prerelease=true"],text=True))
            rel = await_release(created["id"])
        else:
            rel = await_release(rel["id"])
        require(rel["tag_name"] == TAG and rel["prerelease"] and
                rel["name"] == f"DSH Template Center {M['version']}", "Unexpected release identity")
        # Resuming a draft is safe; never overwrite a differing existing asset.
        missing = verify_assets(rel, local, scratch, allow_missing=rel["draft"])
        if rel["draft"]:
            if missing:
                # Upload by the verified draft ID, not a tag-based CLI lookup.
                upload_url = rel["upload_url"].split("{", 1)[0]
                require(upload_url == f"https://uploads.github.com/{ENDPOINT}/releases/{rel['id']}/assets",
                        "Unexpected upload endpoint")
                from urllib.parse import quote
                for name in sorted(missing):
                    gh("api", "--method", "POST", "-H", "Content-Type: application/octet-stream",
                       "--input", str(local[name]), upload_url + "?name=" + quote(name, safe=""))
            verify_assets(rel, local, scratch)
            gh("api", "--method", "PATCH", f"{ENDPOINT}/releases/{rel['id']}",
               "-F", "draft=false", "-F", "prerelease=true")
        final = api(f"{ENDPOINT}/releases/{rel['id']}")
        require(not final["draft"] and final["prerelease"] and final["tag_name"] == TAG, "Release not published")
        verify_assets(final, local, scratch)
        require(tag_sha() == SOURCE, "Tag changed")
        print("PUBLISHED VERIFIED PRERELEASE", final["html_url"], flush=True)

if __name__ == "__main__":
    main()
