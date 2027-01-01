#!/bin/bash
mkdir -p bench; defaults read /Applications/Safari.app/Contents/Info CFBundleShortVersionString; sw_vers -productVersion
cat > /tmp/listen.mjs <<'J'
import { createServer } from 'node:http';
import { appendFileSync } from 'node:fs';
createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { appendFileSync('/tmp/report.log', b + '\n'); r.setHeader('access-control-allow-origin', '*'); r.end(); }); }).listen(9999);
J
node /tmp/listen.mjs &
python3 - <<'P'
j='''<script>(()=>{const e=[];addEventListener('error',x=>e.push(String(x.message)));addEventListener('unhandledrejection',x=>e.push(String(x.reason?.stack??x.reason)));
const ce=console.error;console.error=(...a)=>{e.push(a.map(String).join(' ').slice(0,300));ce(...a)};
const mm=window.matchMedia.bind(window);window.matchMedia=q=>q==='(pointer: coarse)'?{matches:true,media:q,addEventListener(){},removeEventListener(){}}:mm(q);
for(const [k,v] of [['innerWidth',852],['innerHeight',393],['devicePixelRatio',3]])Object.defineProperty(window,k,{get:()=>v,configurable:true});
const u=new URL(location.href);if(u.searchParams.has('fresh')){localStorage.clear();const sh=u.searchParams.get('sh');if(sh)localStorage.setItem('liminal.sharpness','{"sharpness":'+sh+'}');u.searchParams.delete('sh');u.searchParams.delete('fresh');history.replaceState(null,'',u)}
const q=u.searchParams;const go=Number(q.get('enterAfter')??-1),mute=q.has('mute');
if(q.has('cold'))indexedDB.deleteDatabase("wake-up-textures");
const no=(q.get('no')??'').split('-');const F=window.fetch;window.fetch=function(r,...x){const l=String(r?.url??r);if((no.includes('steps')&&l.includes('sounds/player'))||(no.includes('files')&&l.includes('sounds/')))return new Promise(()=>{});return F.call(this,r,...x)};
if(no.includes('nodes')){const P=window.PannerNode;window.PannerNode=class extends P{constructor(c,o){super(c,{...o,panningModel:'equalpower'})}};BaseAudioContext.prototype.createConvolver=function(){return this.createGain()}}
window.__t='loading';let ready=0;const w=setInterval(()=>{const T=document.querySelector('.title-screen:not(.end-screen)');if(Number(document.body?.dataset.frames??0)<10||!T)return;if(!ready){ready=performance.now();window.__t='card'}
if(go>=0&&window.__t==='card'&&performance.now()-ready>go*1000){window.__t='entered';[...document.querySelectorAll('button')].find(b=>b.textContent==='Enter')?.click();clearInterval(w)}},250);
let f=0,t=performance.now();setInterval(async()=>{const n=Number(document.body?.dataset.frames??0),m=performance.now();const c=document.querySelector('.world-view canvas');const a=await navigator.gpu?.requestAdapter();
fetch('http://localhost:9999/',{method:'POST',mode:'no-cors',body:JSON.stringify({at:Date.now(),phase:window.__t,fps:((n-f)*1000/(m-t)).toFixed(1),frames:n,c:c&&c.width+'x'+c.height,gpu:!!a,tex:a?.limits.maxSampledTexturesPerShaderStage,vis:document.visibilityState,title:document.querySelector('.title-screen:not(.end-screen)')?.className,s:localStorage.getItem('liminal.sharpness'),o:localStorage.getItem('liminal.opening'),d:localStorage.getItem('liminal.drawing.2'),e:[...new Set(e)].slice(0,4)})});f=n;t=m},1000)})()</script>'''
for p in ['dist/index.html','dist-main/index.html']:
    s=open(p).read(); open(p,'w').write(s.replace('<head>','<head>'+j,1))
P
open -a Safari "about:blank"; sleep 8; i=0

sample() { # the biggest page process, by kind of memory
  while [ -e /tmp/sampling ]; do
    for p in $(pgrep -f "com.apple.WebKit.(GPU|WebContent)"); do
      sudo footprint -p $p 2>/dev/null > /tmp/fp.$p; now=$(python3 -c 'import time;print(int(time.time()*1000))')
      python3 - $p $now <<'P' >> /tmp/mem.log
import re,sys,json
p,now=sys.argv[1:]; t=open('/tmp/fp.'+p).read()
m=re.search(r'Footprint: ([\d.]+) (KB|MB|GB)',t)
if m:
    f=float(m[1])*{'KB':1/1024,'MB':1,'GB':1024}[m[2]]
    if f>40:
        cats={}
        for l in t.splitlines():
            r=re.match(r'\s*([\d.]+) (B|KB|MB|GB)\s+.*?\s{2,}\d+\s+(.+)$',l)
            if r:
                v=float(r[1])*{'B':0,'KB':1/1024,'MB':1,'GB':1024}[r[2]]
                if v>=8: cats[r[3].strip()[:34]]=round(v)
        peak=re.search(r'phys_footprint_peak: ([\d.]+) (MB|GB)',t)
        print(json.dumps([int(now),'GPU' if 'GPU' in t.split(chr(10))[1] else p,round(f),peak and peak[0][21:],cats]))
P
    done
  done
}
run() { # name, query
  rm -f /tmp/mem.log; : > /tmp/report.log; : > /tmp/mem.log; touch /tmp/sampling; sample &
  open -a Safari "http://localhost:$PORT/?fresh&seed=7&$2"
  for k in $(seq 1 40); do sleep 3; grep -qE '"phase":"(card|entered)"' /tmp/report.log && break; done
  sleep 62; rm -f /tmp/sampling; sleep 3
  echo "CASE $1"
  python3 - <<'P'
import json
rep=[json.loads(l) for l in open('/tmp/report.log') if l.strip()]
mem=[json.loads(l) for l in open('/tmp/mem.log') if l.strip()]
card=next((r['at'] for r in rep if r['phase']=='card'),None); ent=next((r['at'] for r in rep if r['phase']=='entered'),None)
z=ent or card or (rep and rep[-1]['at']) or 0
last=None
for m in mem:
    r=max((r for r in rep if r['at']<=m[0]),key=lambda r:r['at'],default=None)
    key=(m[1],round((m[0]-z)/2000))
    if key==last: continue
    last=key
    print(f"  T {(m[0]-z)/1000:+6.1f}s {r and r['phase']} {m[1]} {m[2]}MB peak={m[3]} {m[4]}")
print('  END', rep and {k:rep[-1].get(k) for k in ('fps','c','o','e','phase')})
P
  screencapture -x "bench/$1.png"; osascript -e 'quit app "Safari"' 2>/dev/null || pkill -x Safari; sleep 4; pkill -x Safari; sleep 1
}
PORT=5174 run MAIN-steady-cold "drawing=webgl&enterAfter=8&cold"
PORT=5173 run NEW-steady-cold "drawing=webgl&enterAfter=8&cold"
PORT=5174 run MAIN-steady-warm "drawing=webgl&enterAfter=8"
PORT=5173 run NEW-steady-warm "drawing=webgl&enterAfter=8"
PORT=5174 run MAIN-light-warm "drawing=plain&enterAfter=8"
PORT=5173 run NEW-light-warm "drawing=plain&enterAfter=8"
PORT=5174 run MAIN-steady-cold2 "drawing=webgl&enterAfter=8&cold"
PORT=5173 run NEW-steady-cold2 "drawing=webgl&enterAfter=8&cold"
pkill -f listen.mjs; exit 0
