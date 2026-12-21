"""Browser self-test for the GARUD website, in headless Edge or Chrome (no packages needed).

    python tests/selftest.py [--browser PATH]

It writes a temporary copy of index.html with a test script added, loads it at desktop width and
again at phone width, and checks (each line printed PASS or FAIL):
  desktop
  * no JavaScript errors; no outside URLs loaded by the page (works offline);
  * the mission does not advance before the visitor reaches mission control, then starts;
  * the mission reaches DONE on seeds 1-12 and the simulated person never comes closer than 1.0 m
    to a mock mine while guided (the UNROUNDED distance is checked);
  * inside a safety circle the person is told BACK and walks out of it; with no route they are told
    STOP and stand still (as garud_auto/mission.py instructs);
  * keyboard map editing: arrow keys + Enter add and remove a mock mine (mission map and path lab);
  * the guided tour shows all its cards in order and closes;
  * presentation mode shows the right section on each slide and restores the page;
  * the path lab finds a route and A* searches no more cells than Dijkstra;
  features (v3)
  * each mission scenario shows the behaviour it names (late mock mine, blocked route -> STOP then
    resumes, deviation twice, lost person -> STOP, lost position -> WAIT and climb, emergency stop,
    low battery -> guard failsafe landing); the person stays >= 1.0 m from every mock mine where
    nothing is forced;
  * replay: going back in time and forward again gives exactly the same state (user actions included);
  * the 90-second judges' demo opens, shows the right stage in each chapter, and closes cleanly;
  * the pipeline has 8 complete steps; the hardware explorer marks only the Pi 5 and the camera as
    confirmed; the evidence centre has exactly the five categories;
  without WebGL: the hero shows its still drawing and the 3D map falls back to 2D, with no errors;
  with reduced motion: the mission does not start by itself and the hero draws one still frame;
  phone width (500 px window, the smallest a headless browser opens)
  * no horizontal overflow; the Menu button opens and closes the section list;
  * every presentation control is on screen;
  widths 360, 390, 768, 1024, 1366, 1440 and 1920 px (the page in iframes)
  * no horizontal overflow, and no element sticks out past the right edge.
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

HEAD_JS = r"""<script>window.__err=[];addEventListener('error',e=>__err.push(e.message+' line '+e.lineno));</script>"""

DESKTOP_JS = r"""
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),M=GarudMission,key=(el,k,o={})=>el.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,...o}));
// 1. nothing runs before the visitor reaches mission control
M.tick(1);M.tick(1);
R.gate={startedAtTop:M.started,tAtTop:M.S.t};
document.getElementById('dash').scrollIntoView({behavior:'instant'});await sleep(400);
const t0=M.S.t;for(let i=0;i<10;i++)M.tick(0.05);
R.gate.startedInView=M.started;R.gate.advancedInView=M.S.t>t0;
window.scrollTo({top:0,behavior:'instant'});await sleep(400);const t1=M.S.t;M.tick(0.5);R.gate.advancedOffScreen=M.S.t>t1;
// 2. twelve seeds, unrounded closest distance
R.seeds=[];
for(let seed=1;seed<=12;seed++){M.newRun(seed);let close=Infinity,S=M.S;
 for(let n=0;n<30*400&&!['DONE','NO_PATH','KILLED'].includes(S.state);n++){M.step(1/30);S=M.S;
  if(S.person&&S.state==='GUIDE')for(const m of S.mines)close=Math.min(close,Math.hypot(m.x-S.person.x,m.y-S.person.y));}
 R.seeds.push({seed,state:S.state,t:S.t,close});}
// 3. BACK inside a safety circle, STOP with no route
M.newRun(3);for(let n=0;n<30*400&&!(M.S.state==='GUIDE'&&M.S.sub>2);n++)M.step(1/30);
{const S=M.S,m=S.mines.find(m=>m.known&&m.x>5&&m.x<35&&m.y>2&&m.y<8);
 S.person.x=m.x+0.7;S.person.y=m.y;S.drift=null;S.paused=false;for(let i=0;i<6;i++)M.step(1/30);
 const d0=Math.hypot(S.person.x-m.x,S.person.y-m.y),w=M.word()[0],gs=S.gd.state,ins=document.getElementById('instr');
 M.panels();const shown=ins.textContent;for(let i=0;i<30;i++)M.step(1/30);
 R.danger={state:gs,word:w,shown,d0,d1:Math.hypot(S.person.x-m.x,S.person.y-m.y)};}
M.newRun(4);for(let n=0;n<30*400&&!(M.S.state==='GUIDE'&&M.S.sub>1);n++)M.step(1/30);
{const S=M.S,x=Math.min(36,S.person.x+6);for(let y=0.2;y<=10;y+=0.8)M.clickAt(x,y);for(let i=0;i<6;i++)M.step(1/30);
 const p0=[S.person.x,S.person.y];M.panels();const shown=document.getElementById('instr').textContent;for(let i=0;i<30;i++)M.step(1/30);
 R.nopath={state:S.state,word:M.word()[0],shown,moved:Math.hypot(S.person.x-p0[0],S.person.y-p0[1])};}
// 4. keyboard map editing
M.newRun(5);{const st=document.getElementById('stage');st.focus();
 const n0=M.S.mines.length;key(st,'ArrowRight',{shiftKey:true});key(st,'ArrowUp');key(st,'Enter');
 const n1=M.S.mines.length,c={...M.cursor};key(st,'Enter');const n2=M.S.mines.length;
 R.kbMission={n0,n1,n2,cursor:[c.x,c.y],live:document.getElementById('map-live').textContent};}
{const lc=document.getElementById('labc'),L=GarudLab;lc.focus();L.cursor.x=20;L.cursor.y=5;
 const n0=L.mines.length;key(lc,'ArrowDown');key(lc,'Enter');const n1=L.mines.length;key(lc,'Enter');const n2=L.mines.length;
 for(let i=0;i<40;i++)key(lc,'ArrowLeft',{shiftKey:true});key(lc,'Enter');
 R.kbLab={n0,n1,n2,start:L.start.slice()};L.load();}
// 5. tour
const seen=[];M.tourStart();
for(let n=0;n<30*600&&M.tour;n++){const t=M.tour;if(t.cur){seen.push(M.TOUR.indexOf(t.cur)+1);M.tourNext();continue;}
 if(M.running)M.step(1/30);M.tourCheck();}
R.tour={seen,closed:!M.tour,total:M.TOUR.length};
// 6. presentation
const GP=GarudPresent,vis=()=>[...document.querySelectorAll('main>section')].filter(s=>getComputedStyle(s).display!=='none').map(s=>s.id);
R.slides=[];GP.start();for(let i=0;i<GP.SLIDES.length;i++){GP.show(i);R.slides.push({want:GP.SLIDES[i].sel,shown:vis()});}
GP.stop();R.after=vis().length;R.sections=document.querySelectorAll('main>section').length;
const Lb=GarudLab.last;R.lab={ok:Lb.a.ok,a:Lb.a.expanded,dj:Lb.dj.expanded};
// 7. offline: every resource the page loaded is a local file
R.remote=performance.getEntriesByType('resource').map(e=>e.name).filter(u=>!u.startsWith('file:'));
R.overflow=document.documentElement.scrollWidth-innerWidth;
"""

PHONE_JS = r"""
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),$=s=>document.querySelector(s);
R.width=innerWidth;R.overflow=document.documentElement.scrollWidth-innerWidth;
const links=$('#links'),menu=$('#menu');
R.menuShown=getComputedStyle(menu).display!=='none';R.linksHiddenAtFirst=getComputedStyle(links).display==='none';
menu.click();R.linksOpen=getComputedStyle(links).display!=='none';R.expanded=menu.getAttribute('aria-expanded');
links.querySelector('a[href="#lab"]').click();await sleep(100);R.closedAfterPick=getComputedStyle(links).display==='none';
GarudPresent.start();await sleep(200);
R.pbar=[...document.querySelectorAll('#pbar button')].map(b=>{const r=b.getBoundingClientRect();return {id:b.id,ok:r.left>=0&&r.right<=innerWidth+0.5&&r.bottom<=innerHeight+0.5&&r.width>0}});
R.presOverflow=document.documentElement.scrollWidth-innerWidth;GarudPresent.stop();
"""


FEATURES_JS = r"""
const M=GarudMission,$=s=>document.querySelector(s);
// 1. scenarios
R.scn={};
for(const k of Object.keys(M.SCN)){M.newRun(2,k);const seen=new Set(),words=new Set(),gds=[];let maxZ=0,minZ=9,zBlind=0;
 for(let n=0;n<30*240&&!['DONE','KILLED'].includes(M.S.state)&&!(M.S.state==='ABORTED'&&M.S.drone.z===0);n++){M.step(1/30);const S=M.S;seen.add(S.state);
  if(S.person)words.add(S.state+':'+M.word()[0]);if(S.gd&&gds[gds.length-1]!==S.gd.state)gds.push(S.gd.state);if(S.state==='POSE_BLIND')zBlind=Math.max(zBlind,S.drone.z);}
 R.scn[k]={end:M.S.state,seen:[...seen],words:[...words],off:gds.filter(g=>g==='OFF_PATH').length,minP:M.S.minP,hidden:M.S.mines.some(m=>m.hidden&&m.known),zBlind,z:M.S.drone.z,
  note:$('#scn-note').textContent.length};}
M.setScenario('full');
// 2. replay determinism, with a user action in the recording
M.newRun(3,'full');for(let i=0;i<600;i++)M.step(1/30);M.clickAt(30,2);for(let i=0;i<900;i++)M.step(1/30);
const snap=()=>JSON.stringify({n:M.S.n,t:M.S.t,st:M.S.state,d:[M.S.drone.x,M.S.drone.y,M.S.drone.z],p:M.S.person&&[M.S.person.x,M.S.person.y],m:M.S.mines.map(m=>[m.x,m.y,m.known]),log:M.S.log.length});
const a=snap(),maxN=M.rec.maxN;M.seekTo(300);const mid=M.S.n;M.seekTo(1500);R.replay={same:a===snap(),maxN,mid,events:M.rec.events.length};
// 3. judges' demo
const D=GarudDemo;D.open();D.pause();R.demo={open:!$('#demo').hidden,at:D.at,segs:[]};
for(const t of [5,15,30,47,62,75,85]){D.seek(t);R.demo.segs.push({t,state:M.S.state,card:!$('#demo-card').hidden,h:$('#demo-h').textContent,lateKnown:M.S.mines.some(m=>m.hidden&&m.known)});}
D.seek(5);const back=M.S.state;D.seek(85);R.demo.backForth=back+'>'+M.S.state;
D.close();R.demo.closed=$('#demo').hidden&&!document.body.classList.contains('demo-on');
// 4. pipeline, hardware, evidence
const H=GarudHow;R.how={n:H.STAGES.length,complete:H.STAGES.every(s=>s.in&&s.out&&s.algo&&s.mod&&s.lim&&s.val&&GARUD_DATA.categories[s.cat]),planOk:H.plan.ok,titles:[]};
for(let i=0;i<8;i++){H.select(i);R.how.titles.push($('#howinfo h3').textContent===H.STAGES[i].t);}
const HW=GarudHardware;R.hw={confirmed:HW.PARTS.filter(p=>p.st==='confirmed').map(p=>p.id),complete:HW.PARTS.every(p=>p.doc&&p.src&&p.not&&HW.ST[p.st]),drawn:document.querySelectorAll('#hw-svg .hwp').length,n:HW.PARTS.length};
R.ev={cats:Object.keys(GARUD_DATA.categories),nav:document.querySelectorAll('#cats a').length,targets:[...document.querySelectorAll('#cats a')].every(a=>document.querySelector(a.getAttribute('href'))),
 matrix:GARUD_DATA.matrix.every(r=>GARUD_DATA.categories[r.cat]),simItems:document.querySelectorAll('#sim-items .item').length,planItems:document.querySelectorAll('#plan-items .item').length};
// 5. view modes
M.setMode('both');R.view=M.view;M.setMode('2d');
// 6. controls: nav links, button names, replay / scrub, presentation buttons, demo buttons
R.nav=[...document.querySelectorAll('.links a, #story a, .evnav a, .ctas a')].map(a=>a.getAttribute('href')).filter(h=>!h.startsWith('#')||!document.querySelector(h));
R.unnamed=[...document.querySelectorAll('button,a[href],select,input,[role=button],[role=tab]')].filter(e=>!(e.getAttribute('aria-label')||e.textContent.trim()||e.title||e.closest('label')||(e.id&&document.querySelector('label[for="'+e.id+'"]'))||e.getAttribute('aria-labelledby'))).map(e=>e.id||e.className).slice(0,5);
M.newRun(4,'full');for(let i=0;i<900;i++)M.step(1/30);$('#replay').click();R.replayBtn={n:M.S.n,running:M.running,maxN:M.rec.maxN};
const sc=$('#scrub');sc.value='450';sc.dispatchEvent(new Event('change'));R.scrub={n:M.S.n,mode:$('#scrub-mode').textContent};
sc.value=String(M.rec.maxN);sc.dispatchEvent(new Event('change'));R.scrub.live=$('#scrub-mode').textContent;
{const b=document.querySelector('#log .tl');if(b){const want=+b.dataset.n;b.click();R.logJump=M.S.n===want;}}
M.running=false;
const GP=GarudPresent,cl=id=>$('#'+id).click();GP.start();R.pres=[GP.cur];cl('p-next');R.pres.push(GP.cur);cl('p-next');R.pres.push(GP.cur);cl('p-prev');R.pres.push(GP.cur);
cl('p-auto');R.presAuto=$('#p-auto').getAttribute('aria-pressed');cl('p-auto');R.presAuto+='>'+$('#p-auto').getAttribute('aria-pressed');
cl('p-replay');R.pres.push(GP.cur);cl('p-prev');R.pres.push(GP.cur);R.credit=[!$('#p-credit').hidden];cl('p-next');R.credit.push(!$('#p-credit').hidden);
cl('p-exit');R.presExit=!document.body.classList.contains('present');
const D2=GarudDemo;$('#demo-open').click();D2.pause();const t0=D2.tau;$('#demo-next').click();const t1=D2.tau;$('#demo-next').click();$('#demo-prev').click();const t2=D2.tau;
$('#demo-replay').click();const t3=D2.tau,pl=D2.playing;$('#demo-play').click();const pl2=D2.playing;
document.querySelector('#demo').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
R.demoBtns={t0,t1,t2,t3,pl,pl2,closed:$('#demo').hidden};
R.hero=$('#hero3d').dataset.state;
if(window.GarudHero&&GarudHero.ROUTE){const H=GarudHero,ds=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)};
 let mn=Infinity;for(let i=1;i<H.ROUTE.length;i++)for(const m of H.MINES)mn=Math.min(mn,ds(m,H.ROUTE[i-1],H.ROUTE[i]));R.heroClear=mn;}
"""

NOWEBGL_JS = r"""
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),M=GarudMission,$=s=>document.querySelector(s);
R.hero=$('#hero3d').dataset.state;R.figShown=getComputedStyle($('#herofig')).display!=='none';
M.setMode('3d');R.view=M.view;R.note=$('#v3note')?!$('#v3note').hidden:null;
R.overflow=document.documentElement.scrollWidth-innerWidth;
"""

REDUCED_JS = r"""
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),M=GarudMission,$=s=>document.querySelector(s);
R.reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;R.heroReduce=window.GarudHero?GarudHero.reduce:null;R.hero=$('#hero3d').dataset.state;
document.getElementById('dash').scrollIntoView({behavior:'instant'});await sleep(300);for(let i=0;i<10;i++)M.tick(0.05);
R.started=M.started;R.t=M.S.t;
R.trans=['.hwp','.hwp .lbl','#hw-all','.prog i','.story a'].map(s=>{const e=document.querySelector(s);if(!e)return s+':missing';const c=getComputedStyle(e);return parseFloat(c.transitionDuration)+parseFloat(c.animationDuration)===0?'ok':s+':'+c.transitionDuration;});
"""

HW_JS = r"""
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],HW=GarudHardware,svg=$('#hw-svg');
svg.classList.add('still');$('#hardware').scrollIntoView({behavior:'instant'});window.scrollBy(0,250);await sleep(200);
const onId=()=>{const g=$('.hwp.on');return g&&g.dataset.id;},hitAt=(x,y)=>document.elementFromPoint(x,y);
const centre=el=>{const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r.width>0&&r.top>=0&&r.bottom<=innerHeight];};
// exploded: each label sits on top and selects its own part
HW.setExploded(true);await sleep(50);R.expl={live:0,select:0,offscreen:0,n:0};
for(const t of $$('.hwp .lbl text')){const id=t.closest('.hwp').dataset.id,[x,y,ok]=centre(t);R.expl.n++;if(!ok){R.expl.offscreen++;continue;}
 const e=hitAt(x,y);if(e&&e.closest('.lbl')&&e.closest('.hwp').dataset.id===id){R.expl.live++;e.dispatchEvent(new MouseEvent('click',{bubbles:true}));if(onId()===id)R.expl.select++;}}
// assembled: hidden labels never catch the pointer; visible parts can be clicked
HW.setExploded(false);await sleep(600);R.asm={labelHits:0,n:0,opacity:getComputedStyle($('.hwp .lbl')).opacity,pe:getComputedStyle($('.hwp .lbl')).pointerEvents,clickable:[]};
for(const t of $$('.hwp .lbl text')){R.asm.n++;const r=t.getBoundingClientRect(),pts=[[r.left+2,r.top+r.height/2],[r.left+r.width/2,r.top+r.height/2],[r.right-2,r.top+r.height/2]];
 for(const [x,y] of pts){const e=hitAt(x,y);if(e&&e.closest('.lbl')){R.asm.labelHits++;break;}}}
for(const g of $$('.hwp')){const id=g.dataset.id,r=g.querySelector('.shape').getBoundingClientRect();let done=false;
 for(let i=1;i<12&&!done;i++)for(let j=1;j<12&&!done;j++){const x=r.left+r.width*i/12,y=r.top+r.height*j/12;if(y<0||y>innerHeight)continue;const e=hitAt(x,y);
  if(e&&e.closest('.shape')&&e.closest('.hwp').dataset.id===id){e.dispatchEvent(new MouseEvent('click',{bubbles:true}));done=onId()===id;}}
 if(done)R.asm.clickable.push(id);}
// keyboard and the list: all 12 parts reachable in both modes
R.kb={};for(const mode of [false,true]){HW.setExploded(mode);let ok=0;const gs=$$('.hwp');
 for(const g of gs){g.focus();const f=document.activeElement===g;g.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));if(f&&onId()===g.dataset.id)ok++;}
 let sp=0;for(const g of gs){g.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));if(onId()===g.dataset.id)sp++;}
 R.kb[mode?'exploded':'assembled']={enter:ok,space:sp,n:gs.length,tab:gs.every(g=>g.tabIndex===0)};}
let lst=0;for(const b of $$('#hw-list button')){b.click();if(onId()===b.dataset.id&&b.getAttribute('aria-pressed')==='true')lst++;}R.list={ok:lst,n:$$('#hw-list button').length};
// toggling repeatedly keeps the class, the button text and aria-pressed in step
const btn=$('#hw-explode');R.toggle=[];for(let i=0;i<7;i++){btn.click();const ex=!svg.classList.contains('assembled');R.toggle.push(ex===(btn.getAttribute('aria-pressed')==='true')&&(btn.textContent===(ex?'Assemble':'Explode'))&&getComputedStyle($('.hwp .lbl')).pointerEvents===(ex?'auto':'none'));}
R.parts=HW.PARTS.length;
"""

WIDTHS = [360, 390, 768, 1024, 1366, 1440, 1920]


def run_widths(browser):
    """Loads the page in one iframe per width and checks for overflow and elements past the right edge."""
    frames = "".join(f'<iframe id="w{w}" src="index.html" width="{w}" height="900" style="border:0;display:block"></iframe>' for w in WIDTHS)
    js = """<script>setTimeout(()=>{const R={};for(const w of %s){const f=document.getElementById('w'+w),d=f.contentDocument,win=f.contentWindow;
 if(!d||!d.body){R[w]={err:'not loaded'};continue;}
 const vw=d.documentElement.clientWidth,bad=[];
 for(const el of d.body.querySelectorAll('*')){const r=el.getBoundingClientRect();if(!r.width||r.right<=vw+1)continue;
  let p=el.parentElement,clipped=false;while(p&&p!==d.body){const o=win.getComputedStyle(p).overflowX;if(o!=='visible'){clipped=true;break;}p=p.parentElement;}
  if(!clipped&&win.getComputedStyle(el).visibility!=='hidden'&&!el.closest('[hidden],.sr,#demo'))bad.push((el.id?'#'+el.id:el.tagName.toLowerCase()+'.'+[...el.classList].join('.'))+' '+Math.round(r.right-vw)+'px');}
 R[w]={vw,ran:!!win.GarudMission&&!!win.GarudHow&&!!win.GarudHardware,h:d.documentElement.scrollHeight,overflow:d.documentElement.scrollWidth-vw,bad:bad.slice(0,6),errors:(win.__err||[]).slice(0,3)};}
 document.getElementById('__out').textContent=JSON.stringify(R);},5000);</script><pre id="__out"></pre>""" % json.dumps(WIDTHS)
    tmp = SITE / "_widths_tmp.html"
    tmp.write_text(f"<!DOCTYPE html><html><body style='margin:0'>{frames}{js}</body></html>", encoding="utf-8")
    try:
        p = subprocess.run([browser, "--headless=new", "--disable-gpu", "--allow-file-access-from-files", "--disable-3d-apis", "--window-size=1940,1000",
                            "--virtual-time-budget=12000", "--dump-dom", tmp.resolve().as_uri()], capture_output=True, text=True, encoding="utf-8", timeout=400)
    finally:
        tmp.unlink(missing_ok=True)
    m = re.search(r'<pre id="__out">([^<]*)</pre>', p.stdout)
    if not m or not m.group(1):
        sys.exit("FAIL: the width test did not report")
    return json.loads(html.unescape(m.group(1)))


def wrap(js):
    return ("<script>setTimeout(async()=>{let R={};try{" + js + "}catch(e){R.exception=e.message+' '+(e.stack||'').split('\\n')[1];}"
            "R.errors=__err;document.getElementById('__out').textContent=JSON.stringify(R);},400);</script><pre id=\"__out\"></pre>")


def find_browser(given):
    for c in ([given] if given else CANDIDATES):
        if c and (Path(c).exists() or shutil.which(c)):
            return c
    sys.exit("No Edge or Chrome found; pass --browser PATH")


def run_page(browser, js, size, flags=()):
    page = (SITE / "index.html").read_text(encoding="utf-8")
    tmp = SITE / "_selftest_tmp.html"
    tmp.write_text(page.replace("<head>", "<head>" + HEAD_JS, 1).replace("</body>", wrap(js) + "</body>"), encoding="utf-8")
    try:
        p = subprocess.run([browser, "--headless=new", "--disable-gpu", f"--window-size={size}", "--virtual-time-budget=90000", *flags,
                            "--dump-dom", tmp.resolve().as_uri()], capture_output=True, text=True, encoding="utf-8", timeout=300)
    finally:
        tmp.unlink(missing_ok=True)
    m = re.search(r'<pre id="__out">([^<]*)</pre>', p.stdout)
    if not m or not m.group(1):
        sys.exit("FAIL: the test script did not report (page did not load?)")
    return json.loads(html.unescape(m.group(1)))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--browser")
    a = ap.parse_args()
    browser = find_browser(a.browser)
    fails = []

    def check(ok, text):
        print(("PASS " if ok else "FAIL ") + text)
        if not ok:
            fails.append(text)

    print("-- desktop (1366 x 900)")
    R = run_page(browser, DESKTOP_JS, "1366,900")
    if "exception" in R:
        check(False, "test script raised: " + R["exception"])
    check(not R["errors"], f"no JavaScript errors {R['errors'] or ''}")
    check(not R.get("remote"), f"no outside URLs loaded (offline) {R.get('remote') or ''}")
    check(R.get("overflow", 1) <= 0, f"no horizontal overflow ({R.get('overflow')} px)")
    g = R.get("gate")
    if g:
        check(not g["startedAtTop"] and g["tAtTop"] == 0, f"mission waits at the top of the page (started={g['startedAtTop']}, t={g['tAtTop']} s)")
        check(g["startedInView"] and g["advancedInView"], "mission starts once mission control is on screen")
        check(not g["advancedOffScreen"], "mission pauses when scrolled away")
    for s in R.get("seeds", []):
        check(s["state"] == "DONE" and s["close"] >= 1.0,
              f"mission seed {s['seed']:2d}: {s['state']} at {s['t']:.1f} s, closest mock mine {s['close']:.6f} m (unrounded, must be >= 1.0)")
    d = R.get("danger")
    if d:
        check(d["state"] == "IN_DANGER" and d["word"] == "BACK" and d["shown"] == "BACK" and d["d1"] > d["d0"],
              f"inside a safety circle: told {d['word']} (panel {d['shown']}), walks out {d['d0']:.2f} -> {d['d1']:.2f} m")
    n = R.get("nopath")
    if n:
        check(n["state"] == "NO_PATH" and n["word"] == "STOP" and n["shown"] == "STOP" and n["moved"] < 1e-9,
              f"no safe route: told {n['word']} (panel {n['shown']}), moves {n['moved']:.3f} m")
    k = R.get("kbMission")
    if k:
        check(k["n1"] == k["n0"] + 1 and k["n2"] == k["n0"] and k["cursor"] == [22, 5.5] and k["live"],
              f"mission map keyboard: Enter adds ({k['n0']}->{k['n1']}) and removes ({k['n2']}) at cursor {k['cursor']}; announced")
    k = R.get("kbLab")
    if k:
        check(k["n1"] == k["n0"] + 1 and k["n2"] == k["n0"] and k["start"][0] <= 1,
              f"path lab keyboard: add {k['n0']}->{k['n1']}, remove ->{k['n2']}, start moved to {k['start']}")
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

    print("-- features (1366 x 900)")
    R = run_page(browser, FEATURES_JS, "1366,900")
    if "exception" in R:
        check(False, "test script raised: " + R["exception"])
    check(not R["errors"], f"no JavaScript errors {R['errors'] or ''}")
    sc = R.get("scn", {})
    def has(k, *states):
        return k in sc and all(s in sc[k]["seen"] for s in states)
    for k in ("full", "normal", "late", "deviate"):
        if k in sc:
            check(sc[k]["end"] == "DONE" and sc[k]["minP"] >= 1.0 and sc[k]["note"] > 40,
                  f"scenario {k}: {sc[k]['end']}, person's closest approach {sc[k]['minP']:.4f} m (>= 1.0), note shown")
    if "normal" in sc: check(not sc["normal"]["hidden"], "scenario normal: no hidden mock mine")
    if "late" in sc: check(sc["late"]["hidden"] and "PLAN" in sc["late"]["seen"], "scenario late: the hidden mock mine is confirmed while guiding")
    if "deviate" in sc: check(sc["deviate"]["off"] >= 2, f"scenario deviate: OFF_PATH {sc['deviate']['off']} times (>= 2)")
    if "blocked" in sc:
        b = sc["blocked"]
        check(has("blocked", "NO_PATH") and "NO_PATH:STOP" in b["words"] and b["end"] == "DONE", f"scenario blocked: NO_PATH, told STOP, then resumes to {b['end']}")
    if "lost" in sc:
        l = sc["lost"]
        check(has("lost", "PERSON_LOST") and "PERSON_LOST:STOP" in l["words"] and l["end"] == "DONE", f"scenario lost: PERSON_LOST, told STOP, found again, {l['end']}")
    if "blind" in sc:
        b = sc["blind"]
        check(has("blind", "POSE_BLIND") and "POSE_BLIND:WAIT" in b["words"] and b["zBlind"] > 2.6 and b["end"] == "DONE",
              f"scenario blind: POSE_BLIND, told WAIT, climbs to {b['zBlind']:.2f} m, {b['end']}")
    if "estop" in sc: check(sc["estop"]["end"] == "KILLED", f"scenario estop: {sc['estop']['end']}")
    if "battery" in sc:
        b = sc["battery"]
        check(b["end"] == "ABORTED" and b["z"] == 0 and "ABORTED:STOP" in b["words"], f"scenario battery: {b['end']}, told STOP, landed (z={b['z']})")
    rp = R.get("replay")
    if rp: check(rp["same"] and rp["mid"] == 300 and rp["events"] == 1, f"replay: back to step {rp['mid']} and forward to {rp['maxN']} gives the same state ({rp['events']} user action replayed)")
    dm = R.get("demo")
    if dm:
        st = [s["state"] for s in dm["segs"]]
        at = dm.get("at") or {}
        check(dm["open"] and all(k in at for k in ("SURVEY", "PLAN", "GUIDE", "late", "ARRIVED", "DONE")), f"judges' demo opens; timeline {sorted(at)}")
        want = ["PREFLIGHT", None, "SURVEY", "PLAN", "GUIDE", "GUIDE", None]
        ok = all(w is None or s == w for s, w in zip(st, want)) and dm["segs"][5]["lateKnown"] and dm["segs"][0]["card"] and dm["segs"][6]["card"] and st[6] in ("ARRIVED", "LAND", "DONE")
        check(ok, f"judges' demo chapters show {st}; late mock mine known in chapter 6; cards on 1 and 7")
        check(dm["backForth"] == f"PREFLIGHT>{st[6]}" and dm["closed"], f"judges' demo seeks back and forth ({dm['backForth']}) and closes")
    hw = R.get("how")
    if hw: check(hw["n"] == 8 and hw["complete"] and hw["planOk"] and all(hw["titles"]), "pipeline: 8 steps, each with input, output, method, source, limits, validation")
    h = R.get("hw")
    if h: check(h["confirmed"] == ["pi", "cam"] and h["complete"] and h["drawn"] == h["n"], f"hardware: confirmed = {h['confirmed']}; {h['n']} parts all documented and drawn")
    e = R.get("ev")
    if e:
        check(e["cats"] == ["rec", "hw", "sim", "syn", "plan"] and e["nav"] == 5 and e["targets"] and e["matrix"], f"evidence: five categories {e['cats']}, each with its section")
        check(e["simItems"] >= 4 and e["planItems"] >= 3, f"evidence: {e['simItems']} simulation items, {e['planItems']} planned or unverified items")
    check(R.get("nav") == [], f"every in-page link has a target {R.get('nav') or ''}")
    check(R.get("unnamed") == [], f"every button, link and field has a name {R.get('unnamed') or ''}")
    rb, scb = R.get("replayBtn"), R.get("scrub")
    if rb: check(rb["n"] == 0 and rb["running"] and rb["maxN"] == 900, f"Replay goes back to the start and plays (step {rb['n']}, recorded {rb['maxN']})")
    if scb: check(scb["n"] == 450 and scb["mode"] == "Replay" and scb["live"] == "Live", f"timeline scrub: step {scb['n']} shows Replay, the end shows {scb['live']}")
    if "logJump" in R: check(R["logJump"], "clicking a time in the event log jumps there")
    pr = R.get("pres")
    if pr: check(pr == [0, 1, 2, 1, 0, 9] and R.get("presAuto") == "true>false" and R.get("credit") == [True, True] and R.get("presExit"),
                 f"presentation buttons: slides {pr}, auto {R.get('presAuto')}, credit on first/last {R.get('credit')}, exit {R.get('presExit')}")
    db = R.get("demoBtns")
    if db: check(db["t0"] == 0 and db["t1"] == 10 and db["t2"] == 10 and db["t3"] == 0 and db["pl"] and not db["pl2"] and db["closed"],
                 f"judges' demo buttons: next 0->{db['t1']} s, next+previous {db['t2']} s, replay {db['t3']} s and plays, play pauses, Escape closes")
    if "heroClear" in R: check(R["heroClear"] >= 1.0, f"hero animation route keeps {R['heroClear']:.2f} m from every mock mine (>= 1.0)")
    check(R.get("view") in ("both", "2d"), f"2D + 3D view switch ({R.get('view')}); hero {R.get('hero')}")

    print("-- hardware explorer (1366 x 1400)")
    R = run_page(browser, HW_JS, "1366,1400")
    check(not R["errors"] and "exception" not in R, f"no JavaScript errors {R['errors'] or R.get('exception') or ''}")
    e, a = R.get("expl", {}), R.get("asm", {})
    if e: check(e["n"] == 12 and e["offscreen"] == 0 and e["live"] == 12 and e["select"] == 12, f"exploded: {e['live']} of {e['n']} labels on top and {e['select']} select their part ({e['offscreen']} off screen)")
    if a:
        check(a["labelHits"] == 0 and a["pe"] == "none" and float(a["opacity"]) == 0, f"assembled: hidden labels catch {a['labelHits']} clicks (pointer-events {a['pe']}, opacity {a['opacity']})")
        check(len(a["clickable"]) == 12, f"assembled: {len(a['clickable'])} of 12 parts can be clicked where they show")
    for mode, k in (R.get("kb") or {}).items():
        check(k["n"] == 12 and k["enter"] == 12 and k["space"] == 12 and k["tab"], f"keyboard ({mode}): {k['enter']} of {k['n']} parts by Tab + Enter, {k['space']} by Space")
    l = R.get("list")
    if l: check(l["ok"] == l["n"] == 12, f"component list: {l['ok']} of {l['n']} buttons select their part")
    t = R.get("toggle")
    if t: check(len(t) == 7 and all(t), f"explode / assemble 7 times: class, button text, aria-pressed and label pointer-events stay in step {t}")

    print("-- no WebGL (--disable-3d-apis)")
    R = run_page(browser, NOWEBGL_JS, "1366,900", ("--disable-3d-apis",))
    check(not R["errors"] and "exception" not in R, f"no JavaScript errors {R['errors'] or R.get('exception') or ''}")
    check(R.get("hero") == "fallback" and R.get("figShown"), f"hero falls back to the still drawing ({R.get('hero')})")
    check(R.get("view") == "2d" and R.get("note"), "3D map button falls back to 2D with a message")
    check(R.get("overflow", 1) <= 0, f"no horizontal overflow ({R.get('overflow')} px)")

    print("-- reduced motion (--force-prefers-reduced-motion)")
    R = run_page(browser, REDUCED_JS, "1366,900", ("--force-prefers-reduced-motion",))
    check(not R["errors"] and "exception" not in R, f"no JavaScript errors {R['errors'] or R.get('exception') or ''}")
    check(R.get("reduce") and not R.get("started") and R.get("t") == 0, "reduced motion: the mission does not start by itself")
    check(R.get("trans") and all(x == "ok" for x in R["trans"]), f"reduced motion: no transitions or animations {[x for x in R.get('trans', []) if x != 'ok'] or ''}")
    check(R.get("heroReduce") in (True, None), f"reduced motion: hero draws a still frame ({R.get('hero')})")

    print("-- phone width (500 x 900 window)")
    R = run_page(browser, PHONE_JS, "500,900")
    if "exception" in R:
        check(False, "test script raised: " + R["exception"])
    check(not R["errors"], f"no JavaScript errors {R['errors'] or ''}")
    check(R.get("overflow", 1) <= 0, f"no horizontal overflow at {R.get('width')} px ({R.get('overflow')} px)")
    check(R.get("menuShown") and R.get("linksHiddenAtFirst"), "Menu button shown, section list folded")
    check(R.get("linksOpen") and R.get("expanded") == "true", "Menu opens the section list (aria-expanded=true)")
    check(R.get("closedAfterPick"), "picking a section closes the menu")
    check(R.get("pbar") and all(b["ok"] for b in R["pbar"]), f"presentation controls on screen {[b['id'] for b in R.get('pbar', []) if not b['ok']] or ''}")
    check(R.get("presOverflow", 1) <= 0, "no horizontal overflow in presentation mode")

    print("-- widths " + ", ".join(map(str, WIDTHS)) + " px")
    W = run_widths(browser)
    for w in WIDTHS:
        x = W.get(str(w), {})
        check("err" not in x and x.get("ran") and w - 20 <= (x.get("vw") or 0) <= w and x.get("overflow", 1) <= 0 and not x.get("bad"), f"{w:4d} px: page ran={x.get('ran')}, width {x.get('vw')} px without the scroll bar, overflow {x.get('overflow')} px, elements past the edge {x.get('bad') or 'none'} {x.get('err', '')}")

    print(f"\n{'ALL PASSED' if not fails else str(len(fails)) + ' FAILED'}")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
