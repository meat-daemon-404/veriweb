"""Record a crisp 1280x720 walkthrough demo video of VeriWeb using Playwright + imageio_ffmpeg."""

import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import imageio_ffmpeg
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DEMO_DIR = ROOT / "demo"
OUT_MP4 = DEMO_DIR / "veriweb-demo.mp4"
PORT = 4182
BASE_URL = f"http://127.0.0.1:{PORT}"


def wait_for_server(timeout_s: float = 12.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{BASE_URL}/api/health", timeout=2) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError("VeriWeb server failed to start in time.")


def main() -> None:
    DEMO_DIR.mkdir(parents=True, exist_ok=True)
    tmp_video_dir = Path(tempfile.mkdtemp(prefix="veriweb_demo_vid_"))

    env = os.environ.copy()
    env["PORT"] = str(PORT)
    env["HOST"] = "127.0.0.1"

    server = subprocess.Popen(
        ["node", str(ROOT / "src" / "server.js")],
        cwd=str(ROOT),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    webm_path = None
    try:
        wait_for_server()
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                viewport={"width": 1280, "height": 720},
                record_video_dir=str(tmp_video_dir),
                record_video_size={"width": 1280, "height": 720},
            )
            page = context.new_page()
            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_timeout(3200)

            # 1. Start the 1-Click 30s Judge Demo Tour (Act 1: Cross-Site Consent Gate)
            page.click("#btn-judge-tour")
            page.wait_for_selector("#judge-tour-hud:not(.hidden)")
            page.wait_for_selector("#consent-gate-card:not(.hidden)")
            page.wait_for_timeout(6500)

            # 2. Act 2: Signed Approval + Receipt Attestation + SHA-256 Tamper Detection
            page.click("#btn-tour-next")
            page.wait_for_selector("#audit-banner.fail")
            page.wait_for_timeout(7000)

            # 3. Act 3: Budget Breach Capture + Time-Travel Fork Recovery
            page.click("#btn-tour-next")
            page.wait_for_selector("#audit-banner.ok")
            page.wait_for_timeout(7000)

            # 4. Act 4: 100% Bit-Exact Deterministic Replay
            page.click("#btn-tour-next")
            page.wait_for_timeout(6500)

            # 5. Act 5: Real Live-URL OAW Discovery Audit (/sites/shopflow)
            page.click("#btn-tour-next")
            page.wait_for_timeout(6800)

            # Click step #2 (discover_oaw_manifest) in timeline to show inspector proof
            steps = page.locator(".step-card")
            if steps.count() >= 3:
                steps.nth(2).click()
                page.wait_for_timeout(3500)

            # 6. Show OAW Spec & Federated Micro-Sites Validator (100/100 score)
            page.click('.nav-tab[data-view="spec"]')
            page.wait_for_selector("#spec-validation-output .audit-banner.ok")
            page.wait_for_timeout(5500)

            # 7. Show Evaluation Benchmark Suite (100% across all 5 KPIs)
            page.click('.nav-tab[data-view="benchmark"]')
            page.wait_for_selector("#bench-kpis .kpi-card")
            page.wait_for_timeout(5500)

            # Return to Workbench for clean closing frame
            page.click('.nav-tab[data-view="workbench"]')
            page.wait_for_timeout(3000)

            webm_path = Path(page.video.path())
            context.close()
            browser.close()

        if not webm_path or not webm_path.exists():
            raise RuntimeError("Playwright did not produce a recorded video file.")

        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        cmd = [
            ffmpeg_exe,
            "-y",
            "-i",
            str(webm_path),
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "23",
            "-preset",
            "medium",
            "-movflags",
            "+faststart",
            str(OUT_MP4),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"ffmpeg failed ({res.returncode}): {res.stderr[-500:]}")

        # Probe duration via ffmpeg stderr
        probe = subprocess.run([ffmpeg_exe, "-i", str(OUT_MP4)], capture_output=True, text=True)
        duration_line = next(
            (line.strip() for line in probe.stderr.splitlines() if "Duration:" in line),
            "Duration: unknown",
        )
        size_kb = OUT_MP4.stat().st_size / 1024.0
        print(f"DEMO_VIDEO_OK path={OUT_MP4} size_kb={size_kb:.1f} {duration_line}")
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()
        shutil.rmtree(tmp_video_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
