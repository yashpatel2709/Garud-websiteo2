"""Checks that js/planner.js gives the same routes as garud_map/planner.py in the GARUD project.
Needs node on PATH and a Python with numpy (the GARUD demo venv):
    python tests/check_planner_port.py <path to the GARUD repository>
"""
import json, random, subprocess, sys
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
if len(sys.argv) != 2 or not (Path(sys.argv[1]) / "garud_map" / "planner.py").exists():
    sys.exit("usage: python tests/check_planner_port.py <GARUD repository folder>")
sys.path.insert(0, str(Path(sys.argv[1]).resolve() / "garud_map"))
from grid import SafetyGrid          # noqa: E402
from planner import AStarPlanner     # noqa: E402

cases = []
for seed in range(10):
    r = random.Random(seed)
    ms = [(r.uniform(3, 37), r.uniform(0.5, 9.5)) for _ in range(20)]
    g = SafetyGrid(40, 10, 0.2, 1.0, 1, 1, 0.3)
    g.set_mines(ms)
    res = AStarPlanner().plan(g, (0.5, 5.0))
    cases.append(dict(ms=ms, ok=res.ok, L=round(res.length_m, 4) if res.ok else None,
                      n=len(res.points_m), e=res.expanded))
js = """
const P=require(process.argv[1]);let bad=0;const cs=JSON.parse(require('fs').readFileSync(0,'utf8'));
for(const c of cs){const g=new P.Grid();g.setMines(c.ms);const r=P.plan(g,[0.5,5]);
 const same=r.ok===c.ok&&(!r.ok||(+r.length.toFixed(4)===c.L&&r.points.length===c.n&&r.expanded===c.e));
 if(!same){bad++;console.log('DIFF',JSON.stringify(c),r.ok,r.length,r.points.length,r.expanded);}}
console.log(bad?'FAIL':'PASS',cs.length-bad+'/'+cs.length,'fields identical');process.exit(bad?1:0);
"""
p = subprocess.run(["node", "-e", js, str(SITE / "js" / "planner.js")],
                   input=json.dumps(cases), text=True, capture_output=True)
print(p.stdout.strip() or p.stderr.strip())
sys.exit(p.returncode)
