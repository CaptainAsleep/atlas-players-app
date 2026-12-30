// Call Your Hits (2026-12-29): the 3D mini game under Profile > Mini Games.
// Scope: project doc claude/atlas-mini-game-scope.md.
//
// Plain three.js, no React: MiniGames.jsx loads this file only when someone
// opens the game, so three.js never weighs down the rest of the app. It runs
// inside a shadow root, which keeps its styles and ids apart from the app's.
//
// createGame(host, opts) -> { setOwned, setHold, pause, destroy }
//   opts.skins / drawSkin   the ships to show (shipSkins.js)
//   opts.owned              skin ids this account owns (server-written)
//   opts.ship / best        saved ship and personal best
//   opts.onBuy(id)          open the app's own purchase sheet
//   opts.offer(id, owned)   the set this skin belongs to: { label, price } or null
//   opts.onBuySet(id)       open the purchase sheet for that set
//   opts.onShip / onBest    save the choice / a new best
//   opts.onFinish()         a run ended, whatever the score
//   opts.voices             { h1, h2, h3, h4, boss } -> audio URLs
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The Atlas A, traced from the logo (px in a 1266 x 1037 box).
const LOGO = [[[828,690],[827,694],[988,1027],[1242,1028],[1244,1026],[1023,598],[1015,597],[981,605],[930,627],[874,657]],[[1252,441],[1237,441],[1176,451],[1054,477],[929,510],[817,544],[688,588],[593,624],[498,665],[423,704],[421,699],[632,248],[636,250],[755,492],[864,464],[948,448],[951,445],[734,22],[725,9],[511,9],[507,12],[28,986],[10,1023],[10,1027],[256,1028],[283,991],[313,956],[389,886],[495,808],[602,741],[736,667],[919,577],[1090,504]]];

const CSS = `
*{box-sizing:border-box;margin:0}
:host{display:block;position:absolute;inset:0;background:#0a100d}
#root{position:absolute;inset:0;overflow:hidden;color:#f3f0e6;color-scheme:dark;font:600 18px/1.3 "Barlow Condensed","Arial Narrow",sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;--st:env(safe-area-inset-top,0px);--sb:env(safe-area-inset-bottom,0px)}
#stage{position:relative;height:100%;width:min(100%,62vh);margin:auto;overflow:hidden;touch-action:none;background:#1a231b}
canvas{position:absolute;inset:0;display:block}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;touch-action:manipulation}
button:focus-visible{outline:3px solid #8cff6b;outline-offset:3px}
[hidden]{display:none!important}
.hud{position:absolute;pointer-events:none;text-shadow:0 1px 4px #000a}
.shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(#070b0acc,#070b0a00 16%,#070b0a00 84%,#070b0acc)}
.n{font-size:34px;line-height:1;font-weight:700;font-variant-numeric:tabular-nums}
.d{font-size:16px;color:#cbd0c1}
#tl{left:16px;top:calc(14px + var(--st))}#tr{right:68px;top:calc(14px + var(--st));text-align:right}
#pause,#close{position:absolute;right:10px;top:calc(10px + var(--st));width:44px;height:44px;display:grid;place-items:center}
#pause i{width:16px;height:20px;border:solid #f3f0e6;border-width:0 5px}
#boss{left:50%;top:calc(76px + var(--st));transform:translateX(-50%);width:200px;text-align:center}
.bar{height:7px;border-radius:4px;background:#000a;overflow:hidden;margin-top:3px}.bar b{display:block;height:100%;background:#ff6a2b;transform-origin:0 50%}
#bl{left:16px;bottom:calc(18px + var(--sb))}
#pips{display:flex;gap:4px;margin-top:5px}#pips i{width:18px;height:7px;border-radius:2px;background:#fff3}#pips i.on{background:#8cff6b}
#can{color:#ffb35c;font-size:16px;margin-top:5px}
#bomb{position:absolute;right:16px;bottom:calc(18px + var(--sb));width:72px;height:72px;border-radius:50%;border:2.5px solid #ffb35c;background:#1a120ad0;color:#ffe1bc;line-height:1.05;font-size:17px}
#bomb b{display:block;font-size:22px}#bomb.off{opacity:.35}
.tag{position:absolute;left:0;top:0;white-space:nowrap;pointer-events:none;text-shadow:0 1px 4px #000,0 0 2px #000;will-change:transform}
.hit{font-size:27px;font-weight:700;color:#ff5a4d}#shd{color:#7cc0ff;font-size:16px}.say{font-size:20px;color:#fff}.up{font-size:22px;color:#a8ff8c}
#ban{left:0;right:0;top:27%;text-align:center;opacity:0;transition:opacity .25s}#ban.on{opacity:1}#ban b{display:block;font-size:52px;line-height:1;font-weight:700}#ban span{font-size:21px;color:#dfe3d5}
.scr{position:absolute;inset:0;display:flex;flex-direction:column;padding:calc(22px + var(--st)) 22px calc(18px + var(--sb));background:linear-gradient(#0a100dd9,#0a100d66 38%,#0a100d4d 58%,#0a100df2 80%)}#over,#paused{background:#0a100de0}@keyframes in{from{opacity:0}}#over{animation:in .7s ease-out}
.scr h1{font-size:64px;line-height:.9;font-weight:700;margin:8px 0 12px;text-wrap:balance}
.scr p{font-size:20px;max-width:21em;color:#e3e6da}
.sp{flex:1}
.go{height:60px;border-radius:12px;background:#f3f0e6;color:#121813;font-size:25px;font-weight:700;width:100%;flex:none}
.sec{height:48px;width:100%;font-size:19px;margin-top:6px;flex:none}
.row{display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid #fff3;padding:9px 0;font-size:20px}.row b{font-size:28px;font-variant-numeric:tabular-nums}
#menu h1{font-size:46px;margin:4px 0 6px}#menu p{font-size:18px}
#menu{background:linear-gradient(#0a100de6,#0a100d00 34%,#0a100d00 56%,#0a100df0 78%)}
.arw{position:absolute;top:43%;width:48px;height:64px;display:grid;place-items:center}.arw::after{content:"";width:16px;height:16px;border:solid #f3f0e6;border-width:3px 3px 0 0;transform:rotate(45deg)}#pv{left:4px;transform:scaleX(-1)}#nx{right:4px}.arw:disabled{opacity:.2}
#cta{display:flex;gap:10px;flex:none}#cta .go{flex:1;min-width:0;line-height:1.05}#set{background:#1a231bd9;color:#f3f0e6;border:2px solid #f3f0e6}#set span,#start span{display:block;font-size:15px;font-weight:600;opacity:.8}
.two{display:flex;flex:none}.two .sec{margin-top:0;flex:1}
#skin{text-align:center;pointer-events:none}#sn{font-size:32px;line-height:1.1;font-weight:700}#ss{font-size:18px;color:#cbd0c1}#ss.ok{color:#a8ff8c}
@media(max-height:620px){#menu h1{font-size:34px}#alt{height:36px;margin-top:2px}#menu .two .sec{height:36px}#dots{margin:6px 0 8px!important}}
#dots{display:flex;gap:8px;justify-content:center;margin:10px 0 14px}#dots i{width:8px;height:8px;border-radius:50%;background:#fff4}#dots i.on{background:#f3f0e6;width:22px;border-radius:4px}
#close::before,#close::after{content:"";position:absolute;width:22px;height:3px;border-radius:2px;background:#f3f0e6;transform:rotate(45deg)}#close::after{transform:rotate(-45deg)}
#inc{left:0;right:0;top:30%;text-align:center;font-size:84px;line-height:1.1;font-weight:700;color:#ff3b2a;text-shadow:0 2px 14px #000c;opacity:0;background:linear-gradient(90deg,#0000,#000a 25%,#000a 75%,#0000)}
#fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none}
#red{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 90px 20px #ff3b20;opacity:0}

@media (prefers-reduced-motion:reduce){*{transition:none!important}}`;

const HTML = `<div class="shade"></div><div id="red"></div><div id="fade"></div><div id="tags"></div>
<div id="play" hidden>
<div class="hud" id="tl"><div class="n" id="score">0</div><div class="d" id="best"></div></div>
<div class="hud" id="tr"><div class="n" id="wave">Wave 1</div><div class="d" id="lives"></div><div id="shd"></div></div>
<button id="pause" aria-label="Pause"><i></i></button>
<div class="hud" id="boss" hidden>Doesn’t call his hits<div class="bar"><b id="bhp"></b></div></div>
<div class="hud" id="bl"><span id="gl"></span><div id="pips"><i></i><i></i><i></i><i></i><i></i><i></i></div><div id="can"></div></div>
<button id="bomb">Bomb<b id="bn">x1</b></button>
</div>
<div class="hud" id="inc" role="status">Incoming</div><div class="hud" id="ban"><b></b><span></span></div>
<section class="scr" id="menu"><button id="close" aria-label="Close the game"></button><h1 style="padding-right:44px">Call Your Hits</h1><p>Your best: <span id="mb">0</span></p><div class="sp"></div><button class="arw" id="pv" aria-label="Previous skin"></button><button class="arw" id="nx" aria-label="Next skin"></button><div id="skin" aria-live="polite"><div id="sn"></div><div id="ss"></div><div id="dots"></div></div><div id="cta"><button class="go" id="start" disabled>Loading…</button><button class="go" id="set" hidden></button></div><button class="sec" id="alt"></button><div class="two"><button class="sec mus"></button><button class="sec snd"></button></div></section>

<section class="scr" id="paused" hidden><h1>Paused</h1><div class="sp"></div><button class="go" id="resume">Keep playing</button><div class="two"><button class="sec mus"></button><button class="sec snd"></button></div><button class="sec" id="quit">End this run</button></section>
<section class="scr" id="over" hidden><h1 id="ot">You’re hit</h1><p id="op"></p><div class="sp"></div><div class="row"><span>Score</span><b id="os"></b></div><div class="row"><span>Your best</span><b id="ob"></b></div><div class="row"><span>Drones destroyed</span><b id="od"></b></div><div class="row"><span>Hits called</span><b id="oh"></b></div><button class="go" id="again">Play again</button><button class="sec" id="home">Back to menu</button></section>`;

export function createGame(host, opts) {
const root = host.shadowRoot || host.attachShadow({ mode: "open" });
root.innerHTML = `<style>${CSS}</style><div id="root"><main id="stage" aria-label="Call Your Hits">${HTML}</main></div>`;
const ctl = new AbortController(), signal = ctl.signal;
let dead = false, hold = false; // hold: the purchase sheet is open over the game
const $=i=>root.getElementById(i),stage=$('stage'),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const rr=(a,b)=>a+(b-a)*Math.random(),cl=(v,a,b)=>Math.max(a,Math.min(b,v)),pickOf=a=>a[Math.random()*a.length|0],fmt=n=>n.toLocaleString('en-US');

/* ---------- renderer, camera, light ---------- */
const r=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.35;stage.prepend(r.domElement);
const s=new T.Scene();s.background=new T.Color('#0f1a16');s.fog=new T.Fog('#0f1a18',28,46);
const cam=new T.PerspectiveCamera(36,.46,.1,90),CP=new T.Vector3(0,24,14);cam.position.copy(CP);cam.lookAt(0,0,-1.6);cam.updateMatrixWorld();
const FW=cam.getWorldDirection(new T.Vector3()),HT=.1499;
const hemi=new T.HemisphereLight('#fff','#333',1.5);s.add(hemi);
const moon=new T.DirectionalLight('#d5e5ff',2.6);moon.position.set(-9,16,-3);moon.castShadow=true;moon.shadow.mapSize.set(1536,1536);Object.assign(moon.shadow.camera,{left:-13,right:13,top:17,bottom:-15});moon.shadow.bias=-.001;moon.shadow.normalBias=.04;s.add(moon);
let ready=false,W=1,H=1,ZB=6,ZT=-16,dpr=Math.min(devicePixelRatio||1,2);
const ray=new T.Raycaster(),v2=new T.Vector2(),v3=new T.Vector3(),plane=new T.Plane(new T.Vector3(0,1,0),-1);
const toWorld=(px,py)=>{v2.set(px/W*2-1,1-py/H*2);ray.setFromCamera(v2,cam);return ray.ray.intersectPlane(plane,v3)};
const hw=z=>HT*((1-CP.y)*FW.y+(z-CP.z)*FW.z);
function size(){W=stage.clientWidth;H=stage.clientHeight;cam.position.copy(CP);cam.aspect=W/H;cam.fov=2*Math.atan(HT/cam.aspect)*180/Math.PI;cam.updateProjectionMatrix();cam.updateMatrixWorld();r.setPixelRatio(dpr);r.setSize(W,H);ZB=toWorld(W/2,H*.9).z;ZT=toWorld(W/2,H*.0).z;if(ready)draw()}
const ro=new ResizeObserver(size);ro.observe(stage);size();

/* ---------- mesh helpers ---------- */
const M=(c,ro=.8,me=0,o={})=>new T.MeshStandardMaterial({color:c,roughness:ro,metalness:me,...o});
const add=(g,m,x,y,z,p,rx=0,ry=0,rz=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=o.receiveShadow=true;p.add(o);return o};
const Bx=(a,b,c)=>new T.BoxGeometry(a,b,c),Cy=(a,b,h,n=18)=>new T.CylinderGeometry(a,b,h,n),Sp=(a,n=16)=>new T.SphereGeometry(a,n,n*.7|0),To=(a,b,n=24)=>new T.TorusGeometry(a,b,8,n),PI=Math.PI;
const vmat=M('#fff',.75,0,{vertexColors:true});
// Merge a group into one mesh with vertex colours, so each enemy is one draw call
function bake(g){g.updateMatrixWorld(true);const l=[];g.traverse(o=>{if(!o.isMesh)return;let q=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();q.applyMatrix4(o.matrixWorld);for(const k in q.attributes)if(k!='position'&&k!='normal')q.deleteAttribute(k);const n=q.attributes.position.count,c=new Float32Array(n*3),k=o.material.color;for(let i=0;i<n;i++)c.set([k.r,k.g,k.b],i*3);q.setAttribute('color',new T.BufferAttribute(c,3));l.push(q)});return mergeGeometries(l)}
const mesh=g=>{const m=new T.Mesh(g,vmat);m.castShadow=m.receiveShadow=true;return m};
const dark=M('#2a3033',.4,.6),org=M('#ff7a2b'),rub=M('#1a1d1e'),white=M('#f4efe2'),redm=M('#e5482d');

/* ---------- glow sprites ---------- */
const gtx=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const q=c.getContext('2d'),g=q.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(.18,'#ffffffb0');g.addColorStop(.45,'#ffffff30');g.addColorStop(1,'#fff0');q.fillStyle=g;q.fillRect(0,0,64,64);return new T.CanvasTexture(c)})();
const pg=new T.PlaneGeometry(1,1),glow=(p,col,w,l,x,y,z,o=1)=>{const m=new T.Mesh(pg,new T.MeshBasicMaterial({map:gtx,color:col,transparent:true,opacity:o,blending:T.AdditiveBlending,depthWrite:false,fog:false}));m.rotation.x=-PI/2;m.scale.set(w,l,1);m.position.set(x,y,z);p.add(m);return m};
const flashes=Array.from({length:18},()=>{const m=glow(s,'#fff',1,1,0,1.4,0);m.visible=false;return m});let fi=0;
const flash=(x,z,sz,col,life=.3)=>{const m=flashes[fi++%18];m.material.color.set(col);m.position.set(x,1.4,z);m.userData={t:0,life,sz};m.visible=true};

/* ---------- arenas: each is two chunks that leapfrog, built the first time it's needed ---------- */
const CL=32,CW=24;let chunks=[],arena=-1;
function canvasTex(w,h,f){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
// soft blobs that wrap top to bottom, so chunks join without a seam
const blobs=(x,w,h,n,cols,lo,hi,al)=>{for(let i=0;i<n;i++){const X=rr(0,w),Y=rr(0,h),q=rr(lo,hi),k=pickOf(cols);for(const o of[-h,0,h]){const g=x.createRadialGradient(X,Y+o,0,X,Y+o,q);g.addColorStop(0,k+al);g.addColorStop(1,k+'00');x.fillStyle=g;x.fillRect(X-q,Y+o-q,2*q,2*q)}}};
const specks=(x,w,h,n,cols)=>{for(let i=0;i<n;i++){x.fillStyle=pickOf(cols)+'88';x.fillRect(rr(0,w),rr(0,h),rr(1,2),rr(1,3))}};
const dirt=(base,cols,sp,track)=>canvasTex(512,1024,(x,w,h)=>{x.fillStyle=base;x.fillRect(0,0,w,h);blobs(x,w,h,420,cols,12,60,'66');if(track){x.strokeStyle=track;x.lineWidth=26;for(const o of[222,290]){x.beginPath();x.moveTo(o,0);x.bezierCurveTo(o+34,h*.33,o-34,h*.66,o,h);x.stroke()}}specks(x,w,h,9000,sp)});
const slab=()=>canvasTex(1024,1024*4/3|0,(x,w,h)=>{x.fillStyle='#5b605f';x.fillRect(0,0,w,h);blobs(x,w,h,260,['#484d4c','#6a6f6c','#414645','#6d6c64'],30,130,'55');specks(x,w,h,9000,['#3f4443','#7d7f78']);x.strokeStyle='#2f3433';x.lineWidth=3;for(let i=0;i<=8;i++){x.beginPath();x.moveTo(0,i*h/8);x.lineTo(w,i*h/8);x.stroke()}for(let i=0;i<=6;i++){x.beginPath();x.moveTo(i*w/6,0);x.lineTo(i*w/6,h);x.stroke()}
x.strokeStyle='#2f323188';x.lineWidth=7;for(let i=0;i<9;i++){const X=rr(w*.35,w*.65),Y=rr(100,h-160);x.beginPath();x.arc(X,Y,rr(40,110),rr(0,3),rr(3.4,5));x.stroke()}
blobs(x,w,h,8,['#1f2222'],16,40,'99')});
const ply=M('#a98658'),ply2=M('#7d6243'),blu=M('#2f5f80');
const wall=(p,X,Z,w,a,h=.8,m=ply)=>{const g=new T.Group();g.position.set(X,0,Z);g.rotation.y=a;p.add(g);add(Bx(w,h,.1),m,0,h/2,0,g);for(let i=-1;i<2;i++)add(Bx(.09,h,.12),ply2,i*w*.46,h/2,.1,g);add(Bx(w+.05,.07,.2),ply2,0,h,.03,g)};
const drums=(p,X,Z,m)=>{add(Cy(.27,.27,.75),m,X,.38,Z,p);add(Cy(.27,.27,.75),m,X+.5,.38,Z+.3,p)},tyres=(p,X,Z)=>{for(let i=0;i<3;i++)add(To(.3,.13,18),rub,X+rr(-.04,.04),.13+i*.25,Z,p,PI/2)};
const grass=(p,col,n)=>{const m=M(col);for(let i=0;i<n;i++)add(new T.ConeGeometry(.035,rr(.15,.32),3),m,Math.random()<.6?(i%2?1:-1)*rr(2.8,5.5):rr(-3,3),.1,rr(-15.8,15.8),p,rr(-.4,.4),0,rr(-.4,.4))};
const trees=(p,cols,n)=>{const g=cols.map(k=>M(k));for(let i=0;i<n;i++){const X=(i%2?1:-1)*rr(5,8.6),Z=rr(-15.5,15.5),h=rr(1.6,3);for(let k=0;k<3;k++)add(new T.ConeGeometry((1-k*.25)*.9,h*.55,8),g[k],X,h*(.32+k*.27),Z,p)}};
const AR=[
{name:'Woodland',bg:'#0f1a16',fog:['#0f1a18',28,46],hemi:['#b4cde0','#35331f',1.5],sun:['#d5e5ff',2.6,-9,16,-3],tex:()=>dirt('#4d4d35',['#3a4329','#5b5139','#33402a','#6b5f42'],['#2d3520','#7a6d4d','#20271a','#566038'],'#75674a4d'),
 build(p){for(let z=-14;z<15;z+=4.2){const sg=Math.random()<.5?-1:1;wall(p,sg*rr(3.1,3.9),z+rr(-1,1),rr(1.2,1.8),sg*rr(-.4,.4));(Math.random()<.5?drums:tyres)(p,-sg*rr(3.3,4),z+rr(-1,1),blu)}trees(p,['#24402d','#2d4c34','#1d3527'],46);grass(p,'#66774a',260)}},
{name:'Indoor CQB',bg:'#15181a',fog:['#1a1e20',30,50],hemi:['#fff3dc','#6a665c',1.55],sun:['#fff0d2',1.9,3,18,2],tex:slab,
 build(p,c){const yel=M('#e8b820'),steel=M('#58626a'),steel2=M('#475057'),grey=M('#b9b6ab'),pal=M('#b58f5d'),card=M('#a87a48'),blk=M('#22272a');
 for(const sg of[-1,1]){add(Bx(.1,.02,CL),yel,sg*2.75,.01,0,p);add(Bx(.5,3,CL),steel,sg*5.6,1.5,0,p);for(let z=-15.5;z<16;z+=1)add(Bx(.12,3,.34),steel2,sg*5.32,1.5,z,p)}
 for(let z=-14;z<15;z+=4){const sg=(z/4|0)%2?1:-1,X=sg*rr(3.6,4.1);wall(p,X,z,rr(1.7,2.2),0,1.15,grey);wall(p,X-sg*.85,z+.75,1.5,PI/2,1.15,ply);
  const Y=-sg*rr(3.5,4.1),k=Math.random();if(k<.4){for(let i=0;i<4;i++)add(Bx(1,.06,.95),pal,Y,.06+i*.15,z,p,0,.1);add(Bx(.6,.5,.55),card,Y,.85,z,p,0,.3)}else if(k<.7){add(Bx(.8,.7,.8),card,Y,.35,z,p,0,.2);add(Bx(.6,.5,.6),card,Y+.1,.95,z,p,0,.7);add(Bx(.6,.5,.6),card,Y-.7*-sg,.25,z+.9,p,0,.4)}else drums(p,Y,z,blk);
  add(Cy(.03,.13,.32,8),org,sg*2.5,.16,z+2,p)}
 for(let z=-12;z<16;z+=8){glow(c,'#ffe9bd',9,5.5,0,.03,z,.13);for(let i=-2;i<3;i++)add(Bx(.35,.02,.12),yel,i*.62,.012,z+3.5,p)}}},
{name:'Night Field',bg:'#050a14',fog:['#070d1a',25,42],hemi:['#7f9fe0','#141a26',1.05],sun:['#a9c4ff',1.75,8,14,-5],tex:()=>dirt('#2c3a3c',['#223033','#344546','#1d2a30','#3e4a45'],['#17211f','#4d5d58','#121a1c'],null),
 build(p,c){const sand=M('#8d8465'),cont=[M('#8a3a2c'),M('#2d5a72'),M('#4f6a3c')],steel=M('#59636b');
 const bags=(X,Z,a)=>{const g=new T.Group();g.position.set(X,0,Z);g.rotation.y=a;p.add(g);for(let r=0;r<3;r++)for(let i=0;i<4-(r>1?1:0);i++)add(new T.CapsuleGeometry(.13,.26,3,8),sand,(i-1.5)*.42+(r%2?.2:0)+(r>1?.2:0),.12+r*.2,0,g,0,0,PI/2)};
 for(let z=-13;z<15;z+=5.3){const sg=Math.random()<.5?-1:1,X=sg*rr(4.2,4.7),m=pickOf(cont);add(Bx(1.5,1.4,3),m,X,.7,z,p);for(let i=-3;i<4;i++)add(Bx(1.56,1.3,.1),m,X,.7,z+i*.42,p);add(Bx(1.3,.03,2.8),steel,X,1.41,z,p);
  bags(-sg*rr(3,3.6),z+rr(-.6,.6),rr(-.4,.4));bags(sg*3,z+2.6,rr(-.5,.5));
  const F=-sg*4.4;add(Cy(.05,.07,2.6,8),steel,F,1.3,z+2,p);add(Bx(.7,.3,.2),steel,F,2.6,z+2,p);glow(c,'#fff2cf',1.3,1.3,F,2.95,z+2,.95);glow(c,'#ffe3a6',7,6,F*.62,.04,z+2.4,.42);
  const k=pickOf(['#4dff7a','#ff4d5e','#4db8ff']),q=rr(-2.4,2.4);add(Cy(.035,.035,.3,6),M(k),q,.05,z-1,p,PI/2,0,.6);glow(c,k,1.3,1.3,q,.09,z-1,.7)}
 trees(p,['#142624','#1a302d','#10201f'],34);grass(p,'#3d5450',200)}}];
function setArena(i){if(i==arena)return;const A=AR[i];chunks.forEach(c=>c.visible=false);arena=i;
if(!A.chunks){A.mat=M('#fff',1,0,{map:A.tex()});A.chunks=[0,1].map(()=>{const c=new T.Group(),p=new T.Group();A.build(p,c);c.add(mesh(bake(p)));const g=new T.Mesh(new T.PlaneGeometry(CW,CL),A.mat);g.rotation.x=-PI/2;g.receiveShadow=true;c.add(g);s.add(c);return c})}
chunks=A.chunks;chunks.forEach((c,k)=>{c.visible=true;c.position.z=-4-k*CL});s.background.set(A.bg);s.fog.color.set(A.fog[0]);s.fog.near=A.fog[1];s.fog.far=A.fog[2];hemi.color.set(A.hemi[0]);hemi.groundColor.set(A.hemi[1]);hemi.intensity=A.hemi[2];moon.color.set(A.sun[0]);moon.intensity=A.sun[1];moon.position.set(A.sun[2],A.sun[3],A.sun[4])}
setArena(0);

/* ---------- the ship: traced Atlas logo ---------- */
const ship=new T.Group(),SS=.47;{const S=3.15/1266,lx=X=>(X-633)*S,lz=Y=>(Y-518)*S,hull=M('#f4f1e8'),trim=hull;
for(const p of LOGO)add(new T.ExtrudeGeometry(new T.Shape(p.map(([X,Y])=>new T.Vector2(lx(X),-lz(Y)))),{depth:.3,bevelEnabled:true,bevelSize:.022,bevelThickness:.05,bevelSegments:2}),[hull,trim],0,0,0,ship,-PI/2);
const barrel=(X,Y,l,q,p)=>{const g=new T.Group();g.position.set(lx(X),.24,lz(Y));p.add(g);add(Cy(q,q,l),dark,0,0,-l/2,g,PI/2);add(Cy(q*1.35,q*1.35,l*.25),dark,0,0,-l*.95,g,PI/2);return g};
const guns=ship.userData.guns=[new T.Group(),new T.Group(),new T.Group()];guns.forEach(g=>ship.add(g));barrel(618,70,.5,.075,guns[0]);barrel(555,70,.45,.06,guns[1]);barrel(682,70,.45,.06,guns[1]);barrel(400,330,.5,.05,guns[2]);barrel(840,330,.5,.05,guns[2]);
const cn=ship.userData.cannon=new T.Group();ship.add(cn);{const g=barrel(1060,505,.95,.12,cn);add(Bx(.42,.26,.5),dark,0,.06,.1,g);add(Bx(.44,.06,.12),org,0,.2,.12,g);for(let i=0;i<3;i++)add(To(.135,.02),org,0,0,-.35-i*.14,g)}
const b=ship.userData.bomb=new T.Group();b.position.set(lx(628),.3,lz(530));ship.add(b);add(Sp(.2),dark,0,0,0,b);add(To(.205,.032),new T.MeshBasicMaterial({color:'#ffa24a'}),0,0,0,b,PI/2);add(Cy(.07,.08,.12),org,0,.22,0,b);glow(b,'#ff8a2b',1,1,0,.3,0,.7);
const fl=ship.userData.fl=[];for(const X of[136,1116]){const g=new T.Group();g.position.set(lx(X),.16,lz(1028));ship.add(g);add(Bx(.5,.3,.14),dark,0,0,.04,g);add(new T.CylinderGeometry(.25,.17,.34,20,1,true),M('#3a4144',.4,.6,{side:T.DoubleSide}),0,0,.26,g,PI/2);add(To(.25,.03),new T.MeshBasicMaterial({color:'#8fdcff'}),0,0,.43,g);
const f=new T.Group();f.name='fl';f.position.z=.42;g.add(f);fl.push(f);for(const[q,l,k,o]of[[.23,1.6,'#2f8dff',.55],[.16,1.15,'#7fd4ff',.8],[.09,.7,'#fff',1]]){const m=new T.Mesh(new T.ConeGeometry(q,l,16,1,true),new T.MeshBasicMaterial({color:k,transparent:true,opacity:o,blending:T.AdditiveBlending,depthWrite:false,fog:false}));m.rotation.x=PI/2;m.position.z=l/2;f.add(m)}glow(f,'#3d9bff',1.5,2.4,0,-.1,.5,.7)}}
ship.scale.setScalar(SS);s.add(ship);
const bubble=new T.Mesh(new T.SphereGeometry(1,32,20),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{k:{value:1}},vertexShader:'varying float f;varying vec3 p;void main(){vec4 v=modelViewMatrix*vec4(position,1.);p=position;f=1.-abs(dot(normalize(normalMatrix*normal),normalize(-v.xyz)));gl_Position=projectionMatrix*v;}',fragmentShader:'uniform float k;varying float f;varying vec3 p;void main(){float a=pow(f,2.)*1.2+.2;a+=.12*step(.93,fract(p.y*3.+k*.35));gl_FragColor=vec4(vec3(.16,.52,1.)*a+vec3(.5,.75,1.)*pow(f,6.),a);}'}));bubble.visible=false;s.add(bubble);

/* ---------- ship skins: the app's own skins (see shipSkins.js) ---------- */
const SK=opts.skins.map(k=>({...k}));
for(const k of SK){let x=null;if(k.id!='white'){x=new T.CanvasTexture(opts.drawSkin(k.id,()=>{if(!dead)x.needsUpdate=true}));x.colorSpace=T.SRGBColorSpace;x.wrapS=x.wrapT=T.MirroredRepeatWrapping;x.repeat.set(.42,.42);x.offset.set(.5,.5);x.anisotropy=4}
k.mats=[M(k.color||'#fff',.45,.1,{map:x,...(k.glow?{emissive:'#fff',emissiveMap:x,emissiveIntensity:.8}:{})}),M(k.trim,.4,.1,k.glow?{emissive:k.trim,emissiveIntensity:.7}:{})]}
const paint=(g,k)=>g.traverse(o=>{if(Array.isArray(o.material))o.material=k.mats});
let own=['white',...opts.owned],worn=SK.find(k=>k.id==opts.ship&&own.includes(k.id))||SK[0],wanted=null;
const keep=()=>opts.onShip(worn.id);paint(ship,worn);
// Hangar: one floating ship per skin, laid out as a carousel
const ud=ship.userData;ud.guns[0].visible=ud.guns[2].visible=false;ship.userData={};
const show6=SK.map(k=>{const g=ship.clone(true);paint(g,k);g.userData.fl=[];g.traverse(o=>{if(o.name=='fl')g.userData.fl.push(o)});s.add(g);return g});ship.userData=ud;
let cur=SK.indexOf(worn),pos=cur,vel=0,held=null,spin=0;
function card(){const k=SK[cur],o=own.includes(k.id);$('sn').textContent=k.name;$('ss').textContent=o?(k==worn?'Equipped':'Owned'):k.price;$('ss').className=o?'ok':'';const set=o?null:opts.offer(k.id,own);$('set').hidden=!set;if(set)$('set').innerHTML=`${set.label}<span>${set.price}</span>`;if(set)$('start').innerHTML=`Buy this<span>${k.price}</span>`;else $('start').textContent=o?'Play':'Buy for '+k.price;$('alt').textContent='Play with '+worn.name;$('alt').style.visibility=o?'hidden':'visible';$('dots').innerHTML=SK.map((_,i)=>`<i class="${i==cur?'on':''}"></i>`).join('');$('pv').disabled=!cur;$('nx').disabled=cur==SK.length-1}
function go(i){i=cl(i,0,SK.length-1);if(i!=cur){cur=i;snap('triangle',300,420,.07,.03)}if(own.includes(SK[cur].id)&&worn!=SK[cur]){worn=SK[cur];paint(ship,worn);keep()}card()}
function hangar(dt){const on=mode=='menu';const p0=pos;if(on){if(!held)pos+=(cur-pos)*(1-Math.exp(-9*dt));vel+=((pos-p0)/Math.max(dt,.001)-vel)*Math.min(1,10*dt);spin*=Math.exp(-2.6*dt)}
const c=toWorld(W/2,H*(H<620?.39:.46)),cz=c?c.z:0;show6.forEach((g,i)=>{const d=i-pos;g.visible=on&&Math.abs(d)<1.3;if(!g.visible)return;const t=time+i*1.7;
g.position.set(d*5.6+Math.sin(t*.7)*.14,1.3+Math.sin(t*1.5)*.28,cz+Math.sin(t*1.05)*.2+Math.abs(d)*.7);g.rotation.set(.12+Math.sin(t*1.05+1)*.09,Math.sin(t*.55)*.13+spin,cl(vel*.16,-.6,.6)+Math.sin(t*.7+.6)*.15);g.scale.setScalar(1.12-Math.min(Math.abs(d),1)*.2);for(const f of g.userData.fl)f.scale.set(1,1,.75+Math.sin(t*1.5)*.15+rr(0,.12))})}

/* ---------- enemies ---------- */
const droneG=(body,k=1)=>{const g=new T.Group();add(Cy(.34,.38,.2,24),body,0,0,0,g);[[.33,white],[.265,redm],[.18,white],[.1,redm]].forEach(([q,m],i)=>add(new T.CircleGeometry(q,24),m,0,.105+i*.004,0,g,-PI/2));for(const[a,b]of[[1,1],[-1,1],[1,-1],[-1,-1]]){add(Bx(.42,.06,.07),body,a*.38,0,b*.38,g,0,-a*b*PI/4);add(Cy(.06,.06,.14,10),org,a*.54,.06,b*.54,g);add(To(.27,.03,20),body,a*.54,.06,b*.54,g,PI/2);add(Bx(.48,.01,.05),M('#8b9692'),a*.54,.14,b*.54,g,0,a+b)}g.scale.setScalar(k);return bake(g)};
const man=(o={})=>{const g=new T.Group(),c=M(o.c||'#7d8058'),v=M(o.v||'#454a36'),sk=M('#c99a74'),cap=(q,l)=>new T.CapsuleGeometry(q,l,4,10);
for(const a of[-1,1]){add(cap(.13,.38),c,a*.17,.4,a*.17,g,-a*.45);add(Bx(.22,.16,.36),rub,a*.17,.08,.05+a*.3,g)}
add(cap(.27,.32),c,0,.98,0,g);add(Bx(.6,.48,.5),v,0,1.02,.02,g);for(let i=-1;i<2;i++)add(Bx(.15,.22,.1),c,i*.18,.95,.3,g);
add(Sp(.24),sk,0,1.58,0,g);add(new T.SphereGeometry(.3,18,12,0,6.3,0,1.75),v,0,1.62,0,g);add(Bx(.36,.12,.14),M('#ffb54a'),0,1.6,.23,g);add(Bx(.28,.15,.14),dark,0,1.45,.2,g);
if(o.up){for(const a of[-1,1]){add(cap(.1,.5),c,a*.46,1.55,.02,g,0,0,-a*.42);add(Sp(.12),rub,a*.62,1.98,.02,g)}add(Bx(.6,.06,.5),M('#f0040c'),.02,1.95,.02,g,.1,.3,.1);add(Bx(.6,.26,.05),M('#c90009'),.05,1.84,.27,g,.25,.3,.1);add(Bx(.07,.07,.75),rub,-.62,2,.1,g)}
else{add(cap(.1,.4),c,-.36,1.1,.2,g,1.1,0,.35);add(cap(.1,.4),c,.36,1.1,.22,g,1.1,0,-.45);add(Bx(.12,.18,.75),rub,0,1.12,.6,g);add(Cy(.035,.035,.45,8),rub,0,1.15,1.15,g,PI/2);add(Cy(.06,.06,.12,8),org,0,1.15,1.4,g,PI/2);add(Bx(.09,.28,.12),rub,0,.93,.62,g)}return bake(g)};
const GEO={drone:droneG(M('#39434a')),heavy:droneG(M('#6b3b2a'),1.6),diver:droneG(M('#c9602a'),.75),man:man(),manUp:man({up:1}),boss:man({c:'#8f8460',v:'#4d3b30'}),bossUp:man({c:'#8f8460',v:'#4d3b30',up:1})};
const hexG=(()=>{const g=To(.42,.045,6);g.rotateX(-PI/2);return g})(),PK={gun:['#8cff6b','Gun upgrade'],cannon:['#ffb35c','Heavy cannon'],bomb:['#ff8a4a','Bomb'],life:['#ff7f9c','Extra life'],shield:['#3f9dff','Shield']};
function pickMesh(k){const g=new T.Group();add(hexG,new T.MeshBasicMaterial({color:PK[k][0]}),0,0,0,g);add(Cy(.38,.38,.06,6),M('#1b2220'),0,-.05,0,g,0,PI/6);glow(g,PK[k][0],1.9,1.9,0,-.1,0,.6);
if(k=='gun')for(const a of[-.12,.12])add(Cy(.055,.055,.46,10),white,a,.1,0,g,PI/2);if(k=='cannon'){add(Cy(.1,.1,.5,12),org,0,.12,-.05,g,PI/2);add(Bx(.3,.16,.2),dark,0,.1,.14,g)}if(k=='bomb'){add(Sp(.19),dark,0,.14,0,g);add(Cy(.06,.07,.1),org,0,.34,0,g)}if(k=='shield')add(Sp(.24,18),M('#4aa8ff',.25,.1,{emissive:'#1a6dff',emissiveIntensity:.9}),0,.14,0,g);if(k=='life'){add(Bx(.42,.1,.13),white,0,.1,0,g);add(Bx(.13,.1,.42),white,0,.1,0,g)}return g}

/* ---------- instanced bullets and debris ---------- */
const o3=new T.Object3D();const inst=(geo,mat,n)=>{const m=new T.InstancedMesh(geo,mat,n);m.frustumCulled=false;m.count=0;s.add(m);return m};
const bg=(q,l)=>{const a=Sp(q,10).toNonIndexed(),b=new T.ConeGeometry(q*.75,l,8).toNonIndexed();b.rotateX(PI/2);b.translate(0,0,l/2);return[a,b]};
const bm=(c,o=1)=>new T.MeshBasicMaterial({color:c,toneMapped:false,fog:false,...(o<1?{transparent:true,opacity:o,blending:T.AdditiveBlending,depthWrite:false}:{})});
const [pa,pb]=bg(.062,.55),[ea,eb]=bg(.095,.4);
const pI=[inst(pa,bm('#c9ffb8'),220),inst(pb,bm('#5cff3a',.55),220)],eI=[inst(ea,bm('#ffd2b0'),320),inst(new T.SphereGeometry(.155,12,8),new T.MeshBasicMaterial({color:'#ff2f12',toneMapped:false,fog:false,transparent:true,opacity:.8,depthWrite:false}),320)];
const dI=inst(Bx(1,.35,.8),M('#fff',.7),260);for(let i=0;i<260;i++)dI.setColorAt(i,new T.Color('#fff'));
const shellM=()=>{const g=new T.Group();add(Sp(.15),bm('#ffe0a8'),0,0,0,g);glow(g,'#ff8a2b',1.1,2.4,0,0,.5,.9);return g};

/* ---------- sound: tiny synth ---------- */
let ac=null,snd=true;try{snd=localStorage.getItem('cyh-sound')!='0'}catch{}
const snap=(ty,f0,f1,d,v)=>{if(!snd||!ac||ac.state!='running')return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type=ty;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d)};
let nb;const noise=(d,v,f)=>{if(!snd||!ac||ac.state!='running')return;if(!nb){nb=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const a=nb.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1}const t=ac.currentTime,n=ac.createBufferSource(),l=ac.createBiquadFilter(),g=ac.createGain();n.buffer=nb;l.type='lowpass';l.frequency.setValueAtTime(f,t);l.frequency.exponentialRampToValueAtTime(80,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);n.connect(l).connect(g).connect(ac.destination);n.start(t);n.stop(t+d)};
/* ---------- music: an original loop, scheduled a little ahead of the clock ---------- */
const hz=n=>440*2**((n-69)/12),CH={game:[[33,[57,60,64,69]],[29,[57,60,65,69]],[31,[55,59,62,67]],[28,[55,59,64,67]]],boss:[[33,[57,60,64,69]],[34,[58,62,65,70]],[33,[57,60,64,69]],[32,[56,59,64,68]]]};
const HOOK=[76,0,0,74,0,0,72,0,74,0,0,0,69,0,0,0, 72,0,0,74,0,0,76,0,79,0,0,0,76,0,0,0, 74,0,0,72,0,0,71,0,67,0,0,0,71,0,0,0, 71,0,0,72,0,0,71,0,64,0,0,0,0,0,0,0];
const noiseBuf=c=>{const b=c.createBuffer(1,c.sampleRate/2,c.sampleRate),a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;return b};
function note(c,out,ty,f,t,d,v,cut,f2){const o=c.createOscillator(),g=c.createGain(),l=c.createBiquadFilter();o.type=ty;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d*.6);l.type='lowpass';l.frequency.setValueAtTime(cut,t);l.frequency.exponentialRampToValueAtTime(Math.max(120,cut*.35),t+d);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(l).connect(g).connect(out);o.start(t);o.stop(t+d+.02)}
function tick(c,out,nz,t,d,v,hp){const n=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();n.buffer=nz;f.type='highpass';f.frequency.value=hp;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);n.connect(f).connect(g).connect(out);n.start(t,Math.random()*.3);n.stop(t+d)}
// kind: menu | game | boss. lv adds layers as waves climb
function bar16(c,out,nz,k,t,s16,kind,lv){const st=k%16,b=(k>>4)%4,sec=(k>>6)%4,[root,ch]=CH[kind=='boss'?'boss':'game'][b];
if(st==0)for(const n of ch.slice(0,3))for(const d of[-.06,.06])note(c,out,'sawtooth',hz(n-12+d),t,s16*17,kind=='menu'?.035:.024,kind=='menu'?700:900);
if(kind=='menu'){if(st%4==0||st==6||st==14)note(c,out,'triangle',hz(ch[(st*3+b)%4]+12),t,.5,.07,2600);if(st==0)note(c,out,'sine',hz(root),t,s16*14,.2,400);return}
if([0,3,6,8,11,14].includes(st)||(kind=='boss'&&st%2==0))note(c,out,'sawtooth',hz(root+(st==14?12:0)),t,s16*1.7,.17,kind=='boss'?900:620);
if(st%4==0)note(c,out,'sine',135,t,.2,.42,3000,42);
if(kind=='boss'&&(st==7||st==15))note(c,out,'sine',120,t,.14,.26,3000,45);
if(lv>1){if(st==4||st==12){tick(c,out,nz,t,.15,.13,1300);note(c,out,'triangle',190,t,.1,.13,2000,120)}if(st%2==0)tick(c,out,nz,t,st%4==2?.07:.03,.045,7500)}
if(lv>3||kind=='boss'?st%2==0||st%8==7:st%4!=1&&st%2==0)note(c,out,'square',hz(ch[(st/2+b*(sec&1?3:1)|0)%4]+(sec>1?12:0)),t,.13,.032,2300);
if(kind=='game'&&lv>1&&sec%2==1){const h=HOOK[b*16+st];if(h)note(c,out,'triangle',hz(h),t,s16*3.4,.13,3200)}
if(kind=='boss'&&st%8==0)note(c,out,'sawtooth',hz(st?ch[2]+12:ch[0]+12),t,s16*5,.055,1500)}
let mus=true,mg=null,mf2=null,mk=0,mt=0,mkind='';try{mus=localStorage.getItem('cyh-music')!='0'}catch{}
function music(){if(!ac||ac.state!='running'||!mus||document.hidden){if(mg)mg.gain.setTargetAtTime(0,ac.currentTime,.05);mt=0;return}
if(!mg){mg=ac.createGain();mg.gain.value=0;mf2=ac.createBiquadFilter();mf2.type='lowpass';mf2.frequency.value=12000;const q=ac.createDynamicsCompressor();mg.connect(mf2).connect(q).connect(ac.destination);mg.nz=noiseBuf(ac)}
const kind=mode=='menu'||mode=='over'?'menu':G.boss?'boss':'game',now=ac.currentTime;if(now>duck)mg.gain.setTargetAtTime(G.dying?.12:mode=='paused'?.3:.75,now,.15);mf2.frequency.setTargetAtTime(mode=='paused'||G.dying?450:12000,now,.12);
if(kind!=mkind&&(mk%4==0||!mt)){mkind=kind;mk=0}if(!mt||mt<now-.3)mt=now+.06;
const s16=60/(mkind=='boss'?138:mkind=='menu'?84:118+Math.min(G.wave,12))/4;while(mt<now+.25){bar16(ac,mg,mg.nz,mk++,mt,s16,mkind,G.wave);mt+=s16;if(kind!=mkind&&mk%4==0){mkind=kind;mk=0;break}}}
const musicTimer=setInterval(music,60);
const VO=opts.voices,vb={};let vload=0,vlast=0;
const loadVo=()=>{if(vload||!ac)return;vload=1;for(const k in VO)fetch(VO[k]).then(q=>q.arrayBuffer()).then(b=>ac.decodeAudioData(b,q=>{vb[k]=q},()=>{})).catch(()=>{})};
function yell(k,x=0){if(!snd||!ac||ac.state!='running')return;if(!k){const o=['h1','h2','h3','h4'].filter(q=>q!=yell.l);k=yell.l=pickOf(o)}if(!vb[k])return;const now=ac.currentTime,at=Math.max(now,Math.min(vlast+.13,now+.4));vlast=at;const n=ac.createBufferSource(),g=ac.createGain();n.buffer=vb[k];n.playbackRate.value=k=='boss'?.94:rr(.93,1.1);g.gain.value=k=='boss'?1:.85;let o=g;if(ac.createStereoPanner){o=ac.createStereoPanner();o.pan.value=cl(x/5,-.6,.6);g.connect(o)}n.connect(g);o.connect(ac.destination);n.start(at);
if(mg){mg.gain.cancelScheduledValues(at);mg.gain.setTargetAtTime(.3,at,.02);duck=at+.45}}
let duck=0;
const wake=()=>{try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();if(ac.state!='running')ac.resume();loadVo()}catch{}};
for(const n of['pointerup','touchend','click','keydown'])window.addEventListener(n,wake,{capture:true,signal});
const sndLbl=()=>root.querySelectorAll('.snd').forEach(b=>b.textContent=snd?'Sounds on':'Sounds off')||0,musLbl=()=>root.querySelectorAll('.mus').forEach(b=>b.textContent=mus?'Music on':'Music off');
root.querySelectorAll('.mus').forEach(b=>b.onclick=()=>{mus=!mus;wake();try{localStorage.setItem('cyh-music',mus?'1':'0')}catch{}musLbl()});musLbl();
root.querySelectorAll('.snd').forEach(b=>b.onclick=()=>{snd=!snd;wake();try{localStorage.setItem('cyh-sound',snd?'1':'0')}catch{}sndLbl()});sndLbl();

/* ---------- state ---------- */
let best=opts.best||0;
let mode='menu',G,en=[],pB=[],eB=[],sh=[],pk=[],db=[],tags=[],shake=0,time=0;
const fresh=()=>({score:0,wave:0,lives:3,gun:1,shells:0,bombs:1,x:0,z:4.5,tx:0,tz:4.5,inv:0,fire:0,cf:0,kills:0,called:0,q:[],wt:0,gap:1,drops:[],wk:0,boss:null,add:0,sh:0,fly:null,inc:0,beep:0,dying:null});G=fresh();
function tag(txt,cls,x,y,z,life=1.1,rise=26){const e=document.createElement('div');e.className='tag '+cls;e.textContent=txt;$('tags').append(e);const t={e,x,y,z,t:0,life,rise};tags.push(t);return t}
const wipe=()=>{clearWreck();for(const l of[en,sh,pk])l.forEach(e=>s.remove(e.m));tags.forEach(t=>t.e.remove());en=[];pB=[];eB=[];sh=[];pk=[];db=[];tags=[]};
function hud(){$('score').textContent=fmt(G.score);$('best').textContent='Best '+fmt(Math.max(best,G.score));$('wave').textContent='Wave '+Math.max(1,G.wave);$('lives').textContent=G.lives<=0?'Out of lives':G.lives==1?'Last life':G.lives+' lives';$('shd').textContent=G.sh?'Shield up':'';$('gl').textContent='Gun level '+G.gun;[...$('pips').children].forEach((p,i)=>p.className=i<G.gun?'on':'');$('can').textContent=G.shells?'Heavy cannon, '+G.shells+(G.shells==1?' shell':' shells'):'';$('bn').textContent='x'+G.bombs;$('bomb').className=G.bombs?'':'off';$('boss').hidden=!G.boss;if(G.boss)$('bhp').style.transform=`scaleX(${Math.max(0,G.boss.hp/G.boss.max)})`;
const u=ship.userData;u.cannon.visible=G.shells>0;u.bomb.visible=G.bombs>0;u.guns[0].visible=G.gun==1||G.gun>=5;u.guns[1].visible=G.gun>1;u.guns[2].visible=G.gun>3}
let bt=0;const banner=(a,b='',d=2.4)=>{$('ban').children[0].textContent=a;$('ban').children[1].textContent=b;$('ban').className='hud on';bt=d};
const show=m=>{mode=m;$('menu').hidden=m!='menu';$('paused').hidden=m!='paused';$('over').hidden=m!='over';$('play').hidden=m=='menu'||m=='over';$('tags').hidden=$('inc').hidden=m!='play';if(m!='play')$('ban').className='hud'};
function start(){wake();wipe();fade(0);$('inc').style.opacity=0;setArena(0);G=fresh();G.z=G.tz=ZB-1.6;show('play');hud()}
function finish(){opts.onFinish?.();const nb=G.score>best;if(nb){best=G.score;opts.onBest(best)}$('ot').textContent=nb?'New best':'You’re hit';$('op').textContent='You made it to wave '+Math.max(1,G.wave)+'.';$('os').textContent=fmt(G.score);$('ob').textContent=$('mb').textContent=fmt(best);$('od').textContent=G.kills;$('oh').textContent=G.called;show('over')}

/* ---------- spawning ---------- */
function spawn(t,x,z,o={}){const n=G.wave,m=mesh(GEO[t]);s.add(m);const hp={drone:2+(n*.45|0),heavy:16+n*3,diver:2+(n>>2),man:4+(n*.7|0),boss:60+n*42}[t];const e={t,m,x,z,x0:x,hp,max:hp,r:{drone:.55,heavy:.85,diver:.42,man:.45,boss:.75}[t],age:0,ph:rr(0,6),fire:rr(.7,1.7),bl:0,...o};if(t=='man')m.scale.setScalar(.85);if(t=='boss')m.scale.setScalar(1.5);en.push(e);return e}
// after each boss: fly out the top, fade, swap the arena, fly back in from the bottom
const fade=v=>$('fade').style.opacity=v;
function flight(dt){const f=G.fly;f.t+=dt;G.inv=0;const z0=G.z;
 if(f.p==0){const t=f.t;if(t<.45)G.z+=(.9-t)*1.6*dt;else G.z-=Math.min(26,4+(t-.45)*30)*dt;G.z=Math.min(G.z,ZB-.3);G.x+=(0-G.x)*Math.min(1,2.5*dt);if(t>.45&&!f.s){f.s=1;noise(1.1,.3,2600);snap('sawtooth',90,420,.9,.05)}fade(cl((t-1.05)/.45,0,1));
  if(t>1.6){f.p=1;f.t=0;setArena((arena+1)%AR.length);for(const l of[en,sh,pk])l.forEach(e=>s.remove(e.m));tags.forEach(t=>t.e.remove());en=[];sh=[];pk=[];tags=[];db=[];pB=[];eB=[];G.x=0;G.z=ZB+3}}
 else if(f.p==1){if(f.t>.35){f.p=2;f.t=0;banner(AR[arena].name,'New arena',2)}}
 else{const k=Math.min(1,f.t/1.25);G.z=ZB+3+(ZB-1.6-ZB-3)*(1-(1-k)**3);fade(cl(1-f.t/.7,0,1));if(f.t>2.1){G.fly=null;G.gap=2;G.done=0;fade(0);wave()}}
 G.tx=G.x;G.tz=G.z;G.vx=0;G.vz=(G.z-z0)/Math.max(dt,.001)*.6}
const INC=2.8; // four flashes, under two a second
function incoming(dt){G.inc-=dt;const t=INC-G.inc,k=t%.7;$('inc').style.opacity=G.inc<=0?0:calm?1:k<.45?1:.06;if(G.inc>0&&t>=G.beep*.7){G.beep++;snap('sawtooth',392,370,.36,.075);snap('square',196,185,.36,.05)}}
function wave(){const n=++G.wave,top=ZT-1;G.q=[];G.wt=0;G.wk=0;G.drops=['gun'];if(n%2==0)G.drops.push('cannon');else if(n>1)G.drops.push('bomb');if(!G.sh&&n>1&&(n%3==2||Math.random()<.4))G.drops.splice(1,0,'shield');
if(n%3==0){$('ban').className='hud';G.inc=INC;G.beep=0;G.q.push([INC+.1,()=>{G.boss=spawn('boss',0,top-1,{fire:2,pat:0,say:0});G.add=5}]);if(G.shells<6)G.drops.unshift('cannon')}
else{banner('Wave '+n,n==1?'Drag to fly. Guns fire on their own.':n==2?'Players on the field':'');let t=1.2;const L=n<2?3:Math.min(3+(n>>1),9),kinds=['line','sine','side'];if(n>1)kinds.push('men','men');if(n>3)kinds.push('div','heavy');if(n>6)kinds.push('heavy','div');let last='';
for(let i=0;i<L;i++){const k=n==2&&i==1?'men':pickOf(kinds.filter(q=>q!=last));last=k;const c=Math.min(3+(n>>2),5),sg=Math.random()<.5?-1:1;
for(let j=0;j<c;j++){const a=j-(c-1)/2;
if(k=='line')G.q.push([t,()=>spawn('drone',a*1.5,top-Math.abs(a)*.7,{mv:'hold',tz:rr(-7.5,-6.8)+Math.abs(a)*.8})]);
if(k=='sine')G.q.push([t+j*.55,()=>spawn('drone',sg*1.2,top,{mv:'sine',ph:0,sg})]);
if(k=='side')G.q.push([t+j*.6,()=>spawn('drone',-sg*(hw(-6)+1),-7+j*.5,{mv:'side',sg})]);
if(k=='men'&&j<Math.min(2+(n>>2),4))G.q.push([t+j*.5,()=>spawn('man',a*1.9,top,{tz:rr(-7,-3.5)})]);
if(k=='div')G.q.push([t+j*.5,()=>spawn('diver',a*1.4,top,{mv:'dive'})]);
if(k=='heavy'&&j<(n>7?2:1))G.q.push([t,()=>spawn('heavy',n>7?(j?1.8:-1.8):0,top,{mv:'hold',tz:-6.5})])}
t+=Math.max(3.7-n*.13,1.7)}}
hud()}
const shoot=(x,z,a,v)=>{if(eB.length<320)eB.push({x,z,vx:Math.sin(a)*v,vz:Math.cos(a)*v})},aim=e=>Math.atan2(G.x-e.x,G.z-e.z);
function boom(x,z,k=1){flash(x,z,2.6*k,'#ffa347',.35);flash(x,z,1.2*k,'#fff',.16);for(let i=0;i<13*k&&db.length<258;i++){const a=rr(0,6.3),v=rr(1,4.5)*k;db.push({x,y:1,z,vx:Math.cos(a)*v,vy:rr(1,4.5),vz:Math.sin(a)*v,t:0,sz:rr(.05,.16)*k,c:pickOf(['#2a3033','#ff7a2b','#f4efe2','#ffc46b'])})}shake=Math.min(shake+.09*k,.3);noise(.35*k,.22,1400)}
function drop(k,x,z){if(k=='shield'&&(G.sh||pk.some(p=>p.k=='shield')))return;const m=pickMesh(k);s.add(m);pk.push({k,m,x:cl(x,-2.9,2.9),z:Math.max(z,-8),age:0,tg:tag(PK[k][1],'',x,1,z+.75,1e9,0)})}
const TAUNT=['Nah','Missed me','Ricochet','Didn’t feel it','Hit my gun','You’re out of range','That was a leaf'];
function kill(e){e.dead=1;const P={drone:100,heavy:400,diver:150,man:200,boss:3000}[e.t]*(1+(G.wave-1)*.1);G.score+=Math.round(P/10)*10;
if(e.t=='man'||e.t=='boss'){G.called++;const b=e.t=='boss';e.out=1;e.dead=0;e.dir=e.x<0?-1:1;e.m.geometry=GEO[b?'bossUp':'manUp'];tag(b?'Fine. HIT!':'HIT!','hit',e.x,b?3.4:2.2,e.z,b?2.4:1.4);yell(b?'boss':0,e.x);if(b){G.boss=null;G.add=0;eB=[];drop('life',e.x,e.z);en.forEach(q=>{if(q!=e&&!q.out)kill(q)});flash(e.x,e.z,5,'#fff',.4)}}
else{G.kills++;boom(e.x,e.z,e.t=='heavy'?1.7:1);s.remove(e.m)}
G.wk++;if(G.drops.length&&(G.wk%4==0||(G.boss&&G.wk%2==0)))drop(G.drops.shift(),e.x,e.z)}
function hurt(e,d){if(e.out||e.dead)return;e.hp-=d;e.fl=.09;if(e.t=='boss'){e.say-=d;if(e.say<=0&&e.hp>0&&time>(e.sayAt||0)){e.say=17;e.sayAt=time+1.5;tag(pickOf(TAUNT),'say',e.x+(e.x>0?-1.7:1.7),1.2,e.z+.4,1.3);snap('triangle',180,140,.12,.06)}}if(e.hp<=0)kill(e)}
/* ---------- losing the last life: slow motion, the A breaks apart, then the score fades in ---------- */
const wreck=[],ring=new T.Mesh(new T.RingGeometry(.86,1,64),new T.MeshBasicMaterial({color:'#ffd9a0',transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false,side:T.DoubleSide}));ring.rotation.x=-PI/2;ring.visible=false;s.add(ring);
const clearWreck=()=>{for(const w of wreck)s.remove(w.g);wreck.length=0;ring.visible=false};
function die(){G.dying={t:0,n:0};pB=[];eB=[];G.shells=0;G.sh=0;
 for(const c of ship.children){if(!c.visible||c.name=='fl')continue;const g=new T.Group(),m=c.clone(true);m.traverse(o=>{if(o.name=='fl')o.visible=false});
  const b=new T.Box3().setFromObject(m),k=b.getCenter(new T.Vector3());m.position.sub(k);g.add(m);g.scale.setScalar(SS);g.position.set(G.x+k.x*SS,1+k.y*SS,G.z+k.z*SS);s.add(g);
  const a=Math.atan2(k.x,k.z)+rr(-.5,.5),v=rr(1.4,2.9);wreck.push({g,vx:Math.sin(a)*v,vy:rr(1.6,3.8),vz:Math.cos(a)*v,rx:rr(-4,4),ry:rr(-3,3),rz:rr(-5,5)})}
 boom(G.x,G.z,2);flash(G.x,G.z,7,'#fff',.5);noise(1.5,.5,1600);snap('sawtooth',420,28,1.5,.12);snap('sine',110,26,1.2,.4);if(!calm)shake=.55}
function dying(dt){const d=G.dying;d.t+=dt;const t=d.t,sl=calm?1:t<.95?.3:Math.min(1,.3+(t-.95)*1.6),q=dt*sl;
 for(const w of wreck){w.vy-=5.5*q;const p=w.g.position;p.x+=w.vx*q;p.z+=w.vz*q;p.y+=w.vy*q;if(p.y<.12){p.y=.12;w.vy*=-.3;w.vx*=.6;w.vz*=.6;w.rx*=.4;w.ry*=.5;w.rz*=.4}w.g.rotation.x+=w.rx*q;w.g.rotation.y+=w.ry*q;w.g.rotation.z+=w.rz*q}
 const at=[.28,.52,.78,1.12];while(d.n<at.length&&t>=at[d.n]){const last=d.n==at.length-1,w=pickOf(wreck).g.position;boom(last?G.x:w.x,last?G.z:w.z,last?2.3:1);if(last){flash(G.x,G.z,10,'#ffb469',.7);noise(1.3,.5,700);d.r=t;if(!calm)shake=.6}d.n++}
 if(d.r!=null){const k=(t-d.r)/.75;ring.visible=k<1;ring.position.set(G.x,.6,G.z);ring.scale.setScalar(.5+k*7);ring.material.opacity=Math.max(0,1-k)*.8}
 if(t>2.7){G.dying=null;finish()}return q}
function lose(){if(G.inv>0||G.fly||G.dying)return;
 if(G.sh){G.sh=0;G.inv=1.3;eB=eB.filter(b=>Math.hypot(b.x-G.x,b.z-G.z)>2.4);flash(G.x,G.z,4.5,'#4aa8ff',.45);flash(G.x,G.z,2,'#fff',.2);for(let i=0;i<16;i++){const a=i/16*6.28;db.push({x:G.x+Math.cos(a)*.8,y:1,z:G.z+Math.sin(a)*.8,vx:Math.cos(a)*4,vy:rr(1,3),vz:Math.sin(a)*4,t:0,sz:.1,c:'#7cc0ff'})}tag('Shield down','up',G.x,1,G.z-1.2);snap('triangle',1200,180,.35,.12);noise(.2,.2,5000);hud();return}
 G.lives--;G.inv=2.4;G.gun=Math.max(1,G.gun-1);eB=eB.filter(b=>Math.hypot(b.x-G.x,b.z-G.z)>3.5);boom(G.x,G.z,1.3);$('red').style.opacity=.8;snap('sawtooth',300,60,.4,.09);if(G.lives<=0)die();hud()}
function bomb(){if(mode!='play'||!G.bombs||G.dying)return;G.bombs--;eB=[];flash(G.x,G.z-4,18,'#ffb469',.6);flash(G.x,G.z-4,9,'#fff',.35);shake=calm?0:.45;noise(1,.4,900);en.slice().forEach(e=>{if(e.t!='man'&&e.t!='boss')hurt(e,40)});hud()}

/* ---------- one simulation step ---------- */
function step(dt){if(G.dying&&mode=='play'){dt=dying(dt);if(!dt)return}time+=dt;hangar(dt);const V=mode=='menu'||mode=='over'?.8:G.fly?(G.fly.p==0?1.3+Math.max(0,G.fly.t-.45)*9:3):1.3;
for(const c of chunks){c.position.z+=V*dt;if(c.position.z>10+CL/2)c.position.z-=2*CL}
if(mode=='play'&&G.fly)flight(dt);
if(mode=='play'&&!G.fly&&!G.dying){
 // move: follow the finger, capped so the ship still has weight
 const kx=(K.ArrowRight||K.d?1:0)-(K.ArrowLeft||K.a?1:0),kz=(K.ArrowDown||K.s?1:0)-(K.ArrowUp||K.w?1:0);if(kx||kz){G.tx=G.x+kx*.9;G.tz=G.z+kz*.9}
 G.tz=cl(G.tz,ZT*.3,ZB-.7);G.tx=cl(G.tx,-hw(G.tz)+.75,hw(G.tz)-.75);const f=1-Math.exp(-16*dt);let dx=(G.tx-G.x)*f,dz=(G.tz-G.z)*f;const mx=19*dt,l=Math.hypot(dx,dz);if(l>mx){dx*=mx/l;dz*=mx/l}G.x+=dx;G.z+=dz;G.vx=(G.vx||0)*.8+dx/dt*.2;G.vz=(G.vz||0)*.8+dz/dt*.2;
 if(G.inv>0)G.inv-=dt;
 // guns
 G.fire-=dt;if(G.fire<=0){const g=G.gun;G.fire=[0,.15,.15,.12,.13,.125,.12][g];const p=(x,a=0,z=-.75)=>pB.push({x:G.x+x,z:G.z+z,vx:Math.sin(a)*17,vz:-Math.cos(a)*17,a});if(g==1||g>4)p(-.02);if(g>1){p(-.1);p(.08)}if(g>3){p(-.24,-.025,-.3);p(.21,.025,-.3)}if(g>5){p(-.36,-.06,-.2);p(.33,.06,-.2)}flash(G.x-.02,G.z-.85,.5,'#8cff6b',.06);snap('square',900,420,.04,.012)}
 G.cf-=dt;if(G.shells&&G.cf<=0&&en.some(e=>!e.out&&e.t!='man'&&e.t!='boss'&&e.z>ZT)){G.cf=.85;G.shells--;const m=shellM();s.add(m);sh.push({m,x:G.x+.5,z:G.z-.5,hit:new Set});flash(G.x+.5,G.z-.6,1.6,'#ff9a40',.15);noise(.25,.25,700);hud()}
 // wave flow
 if(G.inc>0)incoming(dt);
 G.wt+=dt;G.q=G.q.filter(([t,fn])=>t>G.wt||(fn(),false));
 if(G.boss&&(G.add-=dt)<=0){G.add=7;for(const a of[-1,1])spawn('drone',a*2.4,ZT-1,{mv:'hold',tz:-4.5})}
 if(!G.q.length&&!en.some(e=>!e.out)){if(G.wave&&!G.done){G.done=1;G.score+=G.wave*250;G.drops.forEach((k,i)=>drop(k,i?1.4:-1.4,-6));G.drops=[]}G.gap-=dt;if(G.gap<=0){if(G.wave&&G.wave%3==0&&!G.fly){for(const p of pk)p.pull=1;if(!pk.length)G.fly={t:0,p:0}}else{G.gap=2;G.done=0;wave()}}}
}
// enemies
const bv=Math.min(3.6+G.wave*.15,7),live=mode=='play'&&!G.dying;
for(const e of en){e.age+=dt;if(e.fl>0)e.fl-=dt;const m=e.m;
 if(e.out){const w=e.t=='boss'?1.5:.85;e.x+=e.dir*2.1*dt;e.z+=.9*dt;m.position.set(e.x,Math.abs(Math.sin(e.age*9))*.09,e.z);m.rotation.set(0,e.dir*1.1,Math.sin(e.age*9)*.07);m.scale.setScalar(w);if(Math.abs(e.x)>hw(e.z)+1.2)e.dead=1;if(e.dead)s.remove(m);continue}
 if(e.t=='man'){if(e.z<e.tz)e.z+=2.4*dt;else{e.z+=.25*dt;e.x=e.x0+Math.sin((e.at=(e.at||0)+dt)*.9)*1.1}e.x=cl(e.x,-hw(e.z)+.6,hw(e.z)-.6)}
 else if(e.t=='boss'){const en2=e.hp<e.max*.45;if(e.z<-7)e.z+=2.2*dt;else{e.at=(e.at||0)+dt*(en2?1.5:1);e.x=Math.sin(e.at*.7)*2.3;e.z=-7+Math.sin(e.at*1.1)*.7}}
 else if(e.mv=='hold'){if(e.age<11){e.z+=(e.tz-e.z)*Math.min(1,1.9*dt);const m=hw(e.z)-.95;e.x=cl(e.x0,-m+.7,m-.7)+Math.sin(e.age*1.1+e.x0*.3)*.7}else e.z+=3.2*dt}
 else if(e.mv=='sine'){e.z+=(1.9+G.wave*.06)*dt;e.x=e.sg*Math.cos(e.age*1.5)*2.3}
 else if(e.mv=='side'){e.x+=e.sg*2.1*dt;e.z+=.75*dt+Math.sin(e.age*2)*.012;if(e.sg*e.x>hw(e.z)+1.2)e.dead=1}
 else if(e.mv=='dive'){if(e.age<1.5)e.z+=(-8-e.z)*Math.min(1,3*dt);else{if(!e.va){e.va=aim(e);snap('sawtooth',500,1100,.25,.025)}e.x+=Math.sin(e.va)*7*dt;e.z+=Math.cos(e.va)*7*dt}}
 if(e.z>ZB+2.5)e.dead=1;
 const g=e.t=='man'||e.t=='boss';m.position.set(e.x,g?Math.abs(Math.sin(e.age*7))*.05:1+Math.sin(e.age*3+e.ph)*.06,e.z);if(g)m.rotation.y=cl(aim(e),-.9,.9);else{m.rotation.set(.12,e.t=='diver'?e.age*6:Math.sin(e.age+e.ph)*.3,Math.sin(e.age*1.3+e.ph)*.14)}
 const b=(e.t=='boss'?1.5:e.t=='man'?.85:1)*(e.fl>0?1.09:1);m.scale.setScalar(b);
 if(live&&e.z>ZT+.5&&e.z<G.z-1.5){e.fire-=dt;if(e.fire<=0){const a=aim(e);
  const n=G.wave,fast=Math.max(.42,1-n*.035),lead=n>3&&Math.random()<.45?cl((G.vx||0)*.09,-.35,.35):0; // later waves fire faster and aim ahead of a moving ship
  if(e.t=='drone'){if(!e.bl)e.bl=n>9?3:n>3?2:1;shoot(e.x,e.z+.4,a+lead,bv);if(n>10&&e.bl==1)for(const q of[-.28,.28])shoot(e.x,e.z+.4,a+q,bv*.9);e.fire=--e.bl?.16:rr(1.9,3.3)*fast}
  else if(e.t=='man'){if(!e.bl)e.bl=Math.min(3+(n>>2),7);shoot(e.x,e.z+.9,a+lead*.6+rr(-.09,.09),bv*1.05);e.fire=--e.bl?.12:1.7*fast+.3}
  else if(e.t=='heavy'){e.fire=1.9*fast+.35;const c=n>9?4:3;for(let i=-c;i<=c;i++)shoot(e.x,e.z+.7,a+i*.19,bv*.8)}
  else if(e.t=='boss'){const an=e.hp<e.max*.45;e.pat++;const p=(e.pat/14|0)%3;if(p==0){e.fire=e.pat%5?.11:.6*fast+(n<5?.5:.15);shoot(e.x,e.z+1.8,a+lead*.5,bv*1.15);if(an&&e.pat%5==0)for(const q of[-.3,.3])shoot(e.x,e.z+1.8,a+q,bv)}else if(p==1){e.fire=(an?.1:.13)+(n<5?.1:0);const q=Math.sin(e.pat*.62)*.85;shoot(e.x,e.z+1.8,q,bv*.85);if(n>5)shoot(e.x,e.z+1.8,-q,bv*.85)}else{e.fire=(an?.8:1.05)*fast+(n<5?.45:.15);e.pat+=2;const c=n>5?5:3,h=e.pat%4<2?.09:0;for(let i=-c;i<=c;i++)shoot(e.x,e.z+1.8,a+i*.19+h,bv*.72)}}
 }}
 if(live&&!g&&!e.dead&&Math.hypot(e.x-G.x,e.z-G.z)<e.r+.3&&G.inv<=0){hurt(e,8);lose()}}
// player BBs
for(const b of pB){b.x+=b.vx*dt;b.z+=b.vz*dt;if(b.z<ZT-.5){b.dead=1;continue}for(const e of en){if(e.out||e.dead||e.z<ZT-.3)continue;const dx=b.x-e.x,dz=b.z-e.z;if(dx*dx+dz*dz<e.r*e.r){b.dead=1;flash(b.x,b.z,.55,'#d6ffc4',.09);hurt(e,1);break}}}
for(const b of sh){b.z-=12*dt;b.m.position.set(b.x,1,b.z);if(b.z<ZT)b.dead=1;for(const e of en)if(!e.out&&!e.dead&&e.t!='man'&&e.t!='boss'&&!b.hit.has(e)&&Math.hypot(b.x-e.x,b.z-e.z)<e.r+.35){b.hit.add(e);boom(e.x,e.z,.7);hurt(e,14)}if(b.dead)s.remove(b.m)}
for(const b of eB){b.x+=b.vx*dt;b.z+=b.vz*dt;if(b.z>ZB+2||Math.abs(b.x)>7||b.z<ZT-2)b.dead=1;else if(live&&G.inv<=0&&Math.hypot(b.x-G.x,b.z-G.z)<.27){b.dead=1;lose()}}
// pickups
for(const p of pk){p.age+=dt;p.z+=1.5*dt;const d=Math.hypot(p.x-G.x,p.z-G.z);if(live&&(d<1.7||p.pull)){const q=p.pull?7:5;p.x+=(G.x-p.x)*q*dt;p.z+=(G.z-p.z)*q*dt}p.m.position.set(p.x,1+Math.sin(p.age*3)*.08,p.z);p.m.rotation.set(.2,p.age*.9,0);p.tg.x=p.x;p.tg.z=p.z+.8;if(live&&d<.72){p.dead=1;let t;if(p.k=='gun'){if(G.gun<6)t='Gun level '+ ++G.gun;else{t='+500';G.score+=500}}if(p.k=='cannon'){G.shells=Math.min(24,G.shells+12);t='Heavy cannon'}if(p.k=='bomb'){G.bombs=Math.min(5,G.bombs+1);t='+1 bomb'}if(p.k=='shield'){t='Shield up';G.sh=1;snap('sine',300,900,.35,.1)}if(p.k=='life'){G.lives=Math.min(5,G.lives+1);t='+1 life'}tag(t,'up',G.x,1,G.z-1.2-.75*tags.filter(q=>q.e.className=='tag up'&&q.t<.7).length);snap('triangle',440,990,.2,.09);flash(G.x,G.z,2.4,PK[p.k][0],.35)}if(p.z>ZB+2)p.dead=1;if(p.dead){s.remove(p.m);p.tg.life=0}}
for(const d of db){d.t+=dt;d.vy-=9*dt;d.x+=d.vx*dt;d.y=Math.max(.05,d.y+d.vy*dt);d.z+=d.vz*dt+V*dt*.4;if(d.y<=.05){d.vx*=.9;d.vz*=.9}if(d.t>1.1)d.dead=1}
const al=a=>a.filter(o=>!o.dead);en=al(en);pB=al(pB);eB=al(eB);sh=al(sh);pk=al(pk);db=al(db);
for(const m of flashes)if(m.visible){const u=m.userData;u.t+=dt;const k=u.t/u.life;if(k>=1)m.visible=false;else{m.scale.setScalar(u.sz*(.6+k*.5));m.material.opacity=1-k}}
for(const t of tags)t.t+=dt;
if(bt>0&&(bt-=dt)<=0)$('ban').className='hud';shake=Math.max(0,shake-dt*.9);const re=$('red').style;if(+re.opacity>0)re.opacity=Math.max(0,re.opacity-dt*1.5)}

/* ---------- draw ---------- */
const setI=(L,arr)=>{for(const m of L){m.count=arr.length;m.instanceMatrix.needsUpdate=true}};let ls=-1;
function draw(){ship.position.set(G.x,1,G.z),ship.rotation.set(cl((G.vz||0)*.02,-.25,.25)+.06,0,cl(-(G.vx||0)*.045,-.5,.5));
 bubble.visible=!!G.sh&&mode!='menu'&&mode!='over';if(bubble.visible){bubble.position.set(G.x,1.05,G.z+.08);bubble.scale.set(.98,.8,.98).multiplyScalar(1+Math.sin(time*4)*.025);bubble.material.uniforms.k.value=time}
 ship.scale.setScalar(SS);ship.visible=(mode=='play'||mode=='paused')&&!G.dying&&!(G.inv>0&&mode=='play'&&(time*12|0)%2);
 for(const f of ship.userData.fl)f.scale.set(1,1,cl(1-(G.vz||0)*.07,.5,G.fly?2.4:1.7)*rr(.88,1.12));
 const S=calm?0:shake;cam.position.set(CP.x+rr(-S,S),CP.y,CP.z+rr(-S,S));cam.updateMatrixWorld();
 o3.scale.setScalar(1);pB.forEach((b,i)=>{if(i>219)return;o3.position.set(b.x,1.05,b.z);o3.rotation.set(0,-b.a,0);o3.updateMatrix();pI[0].setMatrixAt(i,o3.matrix);pI[1].setMatrixAt(i,o3.matrix)});setI(pI,pB.length>220?pB.slice(0,220):pB);
 eB.forEach((b,i)=>{o3.position.set(b.x,1.05,b.z);o3.rotation.set(0,0,0);o3.updateMatrix();eI[0].setMatrixAt(i,o3.matrix);eI[1].setMatrixAt(i,o3.matrix)});setI(eI,eB);
 const c=new T.Color;db.forEach((d,i)=>{o3.position.set(d.x,d.y,d.z);o3.rotation.set(d.t*7+i,d.t*5,i);o3.scale.setScalar(d.sz*(d.t>.8?(1.1-d.t)/.3:1)+.001);o3.updateMatrix();dI.setMatrixAt(i,o3.matrix);dI.setColorAt(i,c.set(d.c))});setI([dI],db);if(db.length)dI.instanceColor.needsUpdate=true;
 tags=tags.filter(t=>{if(t.t>=t.life){t.e.remove();return false}v3.set(t.x,t.y,t.z).project(cam);const px=cl((v3.x+1)/2*W,54,W-54);t.e.style.transform=`translate(${px}px,${(1-v3.y)/2*H-t.rise*Math.min(1,t.t*2)}px) translate(-50%,-50%)`;t.e.style.opacity=t.life-t.t<.3?(t.life-t.t)/.3:1;return true});
 if(mode=='play'){if(G.score!=ls){ls=G.score;$('score').textContent=fmt(ls);$('best').textContent='Best '+fmt(Math.max(best,ls))}if(G.boss)$('bhp').style.transform=`scaleX(${Math.max(0,G.boss.hp/G.boss.max)})`;if($('boss').hidden==!!G.boss)$('boss').hidden=!G.boss;if(hs!=(hs=[G.sh,G.gun,G.lives,G.bombs,G.shells,G.wave].join()))hud()}
 r.render(s,cam)}
let hs='';

/* ---------- input: one thumb steers, a second finger can hit Bomb ---------- */
const K={};let pid=null;
const steer=e=>{const b=stage.getBoundingClientRect(),off=e.pointerType=='mouse'?0:62;const w=toWorld(e.clientX-b.left,e.clientY-b.top-off);if(w){G.tx=w.x;G.tz=w.z}};
stage.addEventListener('pointerdown',e=>{if(mode!='play'||e.target.closest('button')||pid!=null)return;pid=e.pointerId;try{stage.setPointerCapture(pid)}catch{}steer(e)});
stage.addEventListener('pointermove',e=>{if(mode=='play'&&(e.pointerId==pid))steer(e)});
for(const n of['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(n,e=>{if(e.pointerId==pid)pid=null});
stage.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});stage.addEventListener('contextmenu',e=>e.preventDefault());
let sx=0,sp=0,st=0;const inMenu=e=>mode=='menu'&&!e.target.closest('button');
stage.addEventListener('pointerdown',e=>{if(!inMenu(e)||held)return;held={id:e.pointerId};sx=e.clientX;sp=pos;st=performance.now();try{stage.setPointerCapture(e.pointerId)}catch{}});
stage.addEventListener('pointermove',e=>{if(held?.id!==e.pointerId)return;let p=sp-(e.clientX-sx)/(W*.7);if(p<0)p*=.3;const m=SK.length-1;if(p>m)p=m+(p-m)*.3;pos=p});
for(const n of['pointerup','pointercancel'])stage.addEventListener(n,e=>{if(held?.id!==e.pointerId)return;held=null;const d=e.clientX-sx,quick=performance.now()-st<300&&Math.abs(d)>24;go(n=='pointercancel'?cur:Math.abs(d)>W*.2||quick?cur-Math.sign(d):cur)});
$('pv').onclick=()=>go(cur-1);$('nx').onclick=()=>go(cur+1);
$('start').onclick=()=>{const k=SK[cur];if(own.includes(k.id))start();else{wanted=k.id;opts.onBuy(k.id)}};$('set').onclick=()=>{wanted=SK[cur].id;opts.onBuySet(SK[cur].id)};
$('alt').onclick=()=>{cur=SK.indexOf(worn);card();start()};$('close').onclick=()=>opts.onClose();
// The app calls this whenever the server's list of owned skins changes. A skin is never treated as owned before that.
function setOwned(ids){own=['white',...ids];if(wanted&&own.includes(wanted)){const i=SK.findIndex(k=>k.id==wanted);wanted=null;if(i>=0&&mode=='menu'){cur=i;go(i);if(!calm)spin=-6.283;snap('triangle',440,1320,.3,.09)}}card()}
const pause=()=>{if(mode=='play'){pid=null;show('paused')}};
window.addEventListener('keydown',e=>{if(hold)return;const k=e.key.length==1?e.key.toLowerCase():e.key;K[k]=1;if(k==' '&&mode=='play'){e.preventDefault();if(!e.repeat)bomb()}if(k.startsWith('Arrow'))e.preventDefault();if(mode=='menu'){if(k=='Escape')opts.onClose();if(k=='ArrowLeft')go(cur-1);if(k=='ArrowRight')go(cur+1)}if(k=='Escape'||k=='p')mode=='paused'?$('resume').click():pause()},{signal});
window.addEventListener('keyup',e=>{K[e.key.length==1?e.key.toLowerCase():e.key]=0},{signal});window.addEventListener('blur',()=>{for(const k in K)K[k]=0},{signal});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
$('bomb').addEventListener('pointerdown',e=>{e.preventDefault();bomb()});$('pause').onclick=pause;$('resume').onclick=()=>{wake();show('play');hud()};$('quit').onclick=finish;$('again').onclick=start;$('home').onclick=()=>{wipe();fade(0);setArena(0);cur=SK.indexOf(worn);pos=cur;card();show('menu')};
$('mb').textContent=fmt(best);

/* ---------- loop, with quality that steps down on slow phones ---------- */
let lt=0,slow=0,fr=0,stopLoop=false,raf=0;
function loop(t){if(stopLoop)return;raf=requestAnimationFrame(loop);const d=Math.min((t-lt)/1000,.1);lt=t;if(mode!='paused'){let k=Math.min(d,.05);const n=k>.022?2:1;for(let i=0;i<n;i++)step(k/n||.001);draw()}
if(d<.1){fr++;if(d>.026)slow++;if(fr==120){if(slow>60){if(dpr>1.25){dpr=1.25;size()}else if(r.shadowMap.enabled){r.shadowMap.enabled=false;moon.castShadow=false;s.traverse(o=>{if(o.material)o.material.needsUpdate=true})}else if(dpr>1){dpr=1;size()}}fr=slow=0}}}
ready=true;
function destroy(){if(dead)return;dead=stopLoop=true;cancelAnimationFrame(raf);clearInterval(musicTimer);ctl.abort();ro.disconnect();if(ac)ac.close().catch(()=>{});
s.traverse(o=>{o.geometry?.dispose();for(const m of[o.material].flat())if(m){m.map?.dispose();m.emissiveMap?.dispose();m.dispose()}});r.dispose();r.forceContextLoss();root.innerHTML=''}
$('start').disabled=false;card();raf=requestAnimationFrame(loop);
return{setOwned,setHold(v){hold=v;if(v)pause()},pause,destroy,...(opts.debug?{test:{AR,setArena,yell,get arena(){return arena},get vb(){return vb},spawn,lose,drop,bar16,noiseBuf,get G(){return G},get mode(){return mode},get en(){return en},get eB(){return eB},get pk(){return pk},step,draw,start,bomb,halt(){stopLoop=true},hw,get ZT(){return ZT},get ZB(){return ZB}}}:{})};
}
