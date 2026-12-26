"""Measure the seeded browser workloads from the repository root."""
import argparse
import json
import os
import platform
import shutil
import statistics
import subprocess
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

from browser import StaticHandler, sync_playwright


def measure(runs):
    with ThreadingHTTPServer(("127.0.0.1", 0), StaticHandler) as http, sync_playwright() as pw:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        executable = None if os.environ.get("PLAYWRIGHT_BUNDLED") else shutil.which("chromium")
        browser = pw.chromium.launch(executable_path=executable)
        samples = []
        try:
            for _ in range(runs):
                page = browser.new_page()
                page.goto(f"http://127.0.0.1:{http.server_port}/Game.js")
                samples.append(page.evaluate("import('/tests/heavy.js').then(m => m.run())"))
                page.close()
            version = browser.version
        finally:
            browser.close()
            http.shutdown()

    results = {}
    for scene, initial in samples[0].items():
        if any(run[scene].get("hits") != initial.get("hits") for run in samples):
            raise ValueError(f"Inconsistent hit counts for {scene}")
        results[scene] = {
            key: statistics.median(run[scene][key] for run in samples)
            for key in initial
        }
    return {
        "revision": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
        "browser": version,
        "platform": f"{platform.system()} {platform.machine()}",
        "runs": runs,
        "results": results,
    }


def report(current, baseline):
    print(f"Chromium {current['browser']} on {current['platform']}, {current['runs']} runs")
    print("Scene | median ms | p95 ms | hits | median change")
    for scene, values in current["results"].items():
        previous = baseline.get("results", {}).get(scene, {})
        change = "n/a"
        if previous.get("medianMs"):
            delta = values["medianMs"] / previous["medianMs"] - 1
            change = f"{delta:+.1%}" + (" (investigate)" if delta > 0.10 else "")
            if values.get("hits") != previous.get("hits"):
                change = "hit count changed"
        print(f"{scene} | {values['medianMs']:.3f} | {values['p95Ms']:.3f} | "
              f"{values.get('hits', '-')} | {change}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runs", type=int, default=1)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--compare", type=Path)
    args = parser.parse_args()
    if args.runs < 1:
        parser.error("--runs must be positive")
    baseline = json.loads(args.compare.read_text()) if args.compare else {}
    current = measure(args.runs)
    report(current, baseline)
    if args.output:
        args.output.write_text(json.dumps(current, indent=2) + "\n")
