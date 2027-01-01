"""Prepare a clean ModelScope mirror bundle & manifest for VeriWeb Track 5.2."""

import hashlib
import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "outputs"
MIRROR_DIR = OUT_DIR / "modelscope_mirror"
MANIFEST_PATH = OUT_DIR / "modelscope_mirror_manifest.json"

EXCLUDE_DIRS = {".git", "node_modules", "docs_pages", "outputs", "tmp", "__pycache__"}
EXCLUDE_EXTS = {".pyc", ".pyo", ".log"}
EXCLUDE_FILES = {".env", ".env.local", "Thumbs.db", ".DS_Store"}

REQUIRED_FILES = [
    "package.json",
    "LICENSE",
    "README.md",
    "SUBMISSION.md",
    "MODELSCOPE_SUBMISSION.md",
    "DESIGN.md",
    "docs/architecture.svg",
    "docs/pitch_slides.html",
    "public/bench-chart.svg",
    "public/index.html",
    "public/verify.html",
    "public/styles.css",
    "public/app.js",
    "policies/strict-enterprise.json",
    "policies/executive-override.json",
    "src/server.js",
    "src/cli/verify.js",
    "src/runtime/desktop_adapter.js",
    "src/runtime/certificate.js",
    "src/runtime/audit_verifier.js",
    "src/runtime/policy_loader.js",
    "src/runtime/live_adapter.js",
    "src/runtime/engine.js",
    "src/runtime/ledger.js",
    "src/runtime/planner.js",
    "src/runtime/verifier.js",
    "src/spec/manifest.js",
    "src/spec/sites.js",
    "src/bench/benchmark.js",
    "src/bench/render_chart.js",
]

SECRET_REGEXES = (
    re.compile(r"sk-proj-[A-Za-z0-9_-]{12,}"),
    re.compile(r"gh[po]_[A-Za-z0-9]{16,}"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def should_include(rel_path: Path) -> bool:
    parts = rel_path.parts
    if any(p in EXCLUDE_DIRS for p in parts):
        return False
    name = rel_path.name
    if name in EXCLUDE_FILES or rel_path.suffix.lower() in EXCLUDE_EXTS:
        return False
    return True


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if MIRROR_DIR.exists():
        shutil.rmtree(MIRROR_DIR)
    MIRROR_DIR.mkdir(parents=True, exist_ok=True)

    files_meta = []
    total_bytes = 0

    for path in sorted(ROOT.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(ROOT)
        if not should_include(rel):
            continue
        rel_posix = rel.as_posix()

        # Secret leak check on text files (actual token lengths, not regex prefixes)
        if path.suffix.lower() in {".js", ".mjs", ".json", ".md", ".yml", ".yaml", ".py", ".html", ".css", ".svg"}:
            text = path.read_text(encoding="utf-8", errors="ignore")
            for rx in SECRET_REGEXES:
                if rx.search(text):
                    raise RuntimeError(f"Blocked potential secret pattern {rx.pattern!r} in {rel_posix}")

        dest = MIRROR_DIR / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, dest)

        size = dest.stat().st_size
        total_bytes += size
        files_meta.append(
            {
                "path": rel_posix,
                "bytes": size,
                "sha256": sha256_file(dest),
            }
        )

    copied_paths = {f["path"] for f in files_meta}
    missing = [req for req in REQUIRED_FILES if req not in copied_paths]
    if missing:
        raise RuntimeError(f"Missing required files for ModelScope mirror: {missing}")

    manifest = {
        "project": "veriweb",
        "track": "ModelScope AI Hackathon 2027 - Track 5.2 (Computer / Browser Use)",
        "github_repo": "https://github.com/meat-daemon-404/veriweb",
        "live_pages_url": "https://meat-daemon-404.github.io/veriweb/",
        "live_manifest_url": "https://meat-daemon-404.github.io/veriweb/.well-known/agent-manifest.json",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "mirror_dir": str(MIRROR_DIR),
        "file_count": len(files_meta),
        "total_bytes": total_bytes,
        "required_files_verified": True,
        "files": files_meta,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"MODELSCOPE_MIRROR_OK files={len(files_meta)} bytes={total_bytes} manifest={MANIFEST_PATH}")


if __name__ == "__main__":
    main()
