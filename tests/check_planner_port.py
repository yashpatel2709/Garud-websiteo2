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
    cases.append(dict(ms=ms, ok=res.ok, L=res.length_m if res.ok else None, e=res.expanded,
                      pts=[[float(x), float(y)] for x, y in res.points_m],
                      clear=res.min_clearance_m if res.ok else None))
js = """
const P=require(process.argv[1]);let bad=0;const cs=JSON.parse(require('fs').readFileSync(0,'utf8'));
for(const c of cs){const g=new P.Grid();g.setMines(c.ms);const r=P.plan(g,[0.5,5]);
 const eq=(a,b)=>Math.abs(a-b)<=1e-9;
 // every waypoint coordinate, the length, the minimum clearance and the cells expanded must match
 const same=r.ok===c.ok&&(!r.ok||(eq(r.length,c.L)&&eq(r.minClear,c.clear)&&r.expanded===c.e&&r.points.length===c.pts.length&&
   r.points.every((q,k)=>eq(q[0],c.pts[k][0])&&eq(q[1],c.pts[k][1]))));
 if(!same){bad++;console.log('DIFF',JSON.stringify({py:c.pts,L:c.L,clear:c.clear,e:c.e}),JSON.stringify({js:r.points,L:r.length,clear:r.minClear,e:r.expanded}));}}
console.log(bad?'FAIL':'PASS',cs.length-bad+'/'+cs.length,'fields identical: every waypoint (x, y), length, minimum clearance, cells expanded (tolerance 1e-9 m)');process.exit(bad?1:0);
"""
p = subprocess.run(["node", "-e", js, str(SITE / "js" / "planner.js")],
                   input=json.dumps(cases), text=True, capture_output=True)
print(p.stdout.strip() or p.stderr.strip())
sys.exit(p.returncode)
