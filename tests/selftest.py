"""Browser self-test for the GARUD website, in headless Edge or Chrome (no packages needed).

    python tests/selftest.py [--browser PATH]

It writes a temporary copy of index.html with a test script added, loads it, and checks:
  * no JavaScript errors while the page loads and runs;
  * the mission simulation reaches DONE on seeds 1-12, and the simulated person never
    comes closer than 1.0 m to a mock mine while being guided;
  * the guided tour shows all its cards in order and closes;
  * presentation mode shows the right section on each of its 8 slides and restores the page;
  * the path lab finds a route, and A* searches no more cells than Dijkstra.
The temporary file is removed afterwards. Exit code 0 = all passed.
"""
import argparse, json, re, shutil, subprocess, sys, html
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
CANDIDATES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    "google-chrome", "chromium", "chromium-browser", "microsoft-edge",
]

TEST_JS = r"""<script>window.__err=[];addEventListener('error',e=>__err.push(e.message+' line '+e.lineno));</script>"""
RUN_JS = r"""<script>setTimeout(()=>{const R={};try{
const M=GarudMission;R.seeds=[];
for(let seed=1;seed<=12;seed++){M.newRun(seed);let close=99,S=M.S;
 for(let n=0;n<30*400&&!['DONE','NO_PATH','KILLED'].includes(S.state);n++){M.step(1/30);S=M.S;
  if(S.person&&S.state==='GUIDE')for(const m of S.mines)close=Math.min(close,Math.hypot(m.x-S.person.x,m.y-S.person.y));}
 R.seeds.push({seed,state:S.state,t:+S.t.toFixed(1),close:+close.toFixed(3)});}
const seen=[];M.tourStart();
for(let n=0;n<30*600&&M.tour;n++){const t=M.tour;if(t.cur){seen.push(M.TOUR.indexOf(t.cur)+1);M.tourNext();continue;}
 if(M.running)M.step(1/30);M.tourCheck();}
R.tour={seen,closed:!M.tour,total:M.TOUR.length};
const GP=GarudPresent,vis=()=>[...document.querySelectorAll('main>section')].filter(s=>getComputedStyle(s).display!=='none').map(s=>s.id);
R.slides=[];GP.start();for(let i=0;i<GP.SLIDES.length;i++){GP.show(i);R.slides.push({want:GP.SLIDES[i].sel,shown:vis()});}
GP.stop();R.after=vis().length;R.sections=document.querySelectorAll('main>section').length;
const L=GarudLab.last;R.lab={ok:L.a.ok,a:L.a.expanded,dj:L.dj.expanded};
}catch(e){R.exception=e.message+' '+(e.stack||'').split('\n')[1];}
R.errors=__err;document.getElementById('__out').textContent=JSON.stringify(R);},400);</script>
<pre id="__out"></pre>"""


def find_browser(given):
    for c in ([given] if given else CANDIDATES):
        if c and (Path(c).exists() or shutil.which(c)):
            return c
    sys.exit("No Edge or Chrome found; pass --browser PATH")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--browser")
    a = ap.parse_args()
    page = (SITE / "index.html").read_text(encoding="utf-8")
    tmp = SITE / "_selftest_tmp.html"
    tmp.write_text(page.replace("<head>", "<head>" + TEST_JS, 1).replace("</body>", RUN_JS + "</body>"), encoding="utf-8")
    try:
        p = subprocess.run([find_browser(a.browser), "--headless=new", "--disable-gpu", "--virtual-time-budget=60000",
                            "--dump-dom", tmp.resolve().as_uri()], capture_output=True, text=True, encoding="utf-8", timeout=300)
    finally:
        tmp.unlink(missing_ok=True)
    m = re.search(r'<pre id="__out">([^<]*)</pre>', p.stdout)
    if not m or not m.group(1):
        sys.exit("FAIL: the test script did not report (page did not load?)")
    R = json.loads(html.unescape(m.group(1)))
    fails = []
    def check(ok, text):
        print(("PASS " if ok else "FAIL ") + text)
        if not ok:
            fails.append(text)
    if "exception" in R:
        check(False, "test script raised: " + R["exception"])
    check(not R["errors"], f"no JavaScript errors {R['errors'] or ''}")
    for s in R.get("seeds", []):
        check(s["state"] == "DONE" and s["close"] >= 1.0, f"mission seed {s['seed']:2d}: {s['state']} at {s['t']} s, closest mock mine {s['close']:.2f} m")
    t = R.get("tour")
    if t:
        check(t["seen"] == list(range(1, t["total"] + 1)) and t["closed"], f"guided tour: cards {t['seen']} of {t['total']}, closed={t['closed']}")
    for i, s in enumerate(R.get("slides", []), 1):
        want = s["want"].lstrip("#")
        check(len(s["shown"]) == 1 and (s["shown"][0] == want or want.startswith("ev-") and s["shown"][0] == "evidence"),
              f"presentation slide {i}: {s['want']} -> {s['shown']}")
    if "after" in R:
        check(R["after"] == R["sections"], f"presentation exit restores all {R['sections']} sections")
    if "lab" in R:
        check(R["lab"]["ok"] and R["lab"]["a"] <= R["lab"]["dj"], f"path lab: route found; A* {R['lab']['a']} cells, Dijkstra {R['lab']['dj']}")
    print(f"\n{'ALL PASSED' if not fails else str(len(fails)) + ' FAILED'}")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
