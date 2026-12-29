// Draws the image textures for the Winter Drop and Black Mire skins
// (2026-12-28). Not used at runtime: the app loads the finished files in
// src/assets/skins. Rerun only to change the art.
//   node scripts/skin-textures.mjs <outDir>
// writes <skin>-head.svg (1600x230) and <skin>-hero.svg (760x220). Render
// each at 2x and save as webp. They're wider than a phone on purpose:
// "background-size: cover" shows a phone the middle and desktop the rest.
// The camo is Atlas's own drawing in the UCP style, not a scan.
import fs from "node:fs";

const rng=s=>()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
const h=(x,y,s)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,982451653);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296};
const vn=(x,y,s)=>{const X=Math.floor(x),Y=Math.floor(y),f=t=>t*t*(3-2*t),u=f(x-X),v=f(y-Y),l=(a,b,t)=>a+(b-a)*t;return l(l(h(X,Y,s),h(X+1,Y,s),u),l(h(X,Y+1,s),h(X+1,Y+1,s),u),v)};
const fbm=(x,y,s,o=3)=>{let a=0,w=.5,t=0;for(let i=0;i<o;i++){a+=w*vn(x,y,s+i*17);t+=w;x*=2;y*=2;w/=2}return a/t};
const ice=(W,H,sd)=>{const r=rng(31+sd),c=46,nx=Math.ceil(W/c)+2,ny=Math.ceil(H/c)+2,P=[];
 for(let j=0;j<=ny;j++){P[j]=[];for(let i=0;i<=nx;i++)P[j][i]=[(i-1+(j%2)*.5+(r()-.5)*.85)*c,(j-1+(r()-.5)*.85)*c]}
 let o=`<rect width="${W}" height="${H}" fill="#24282C"/>`;const sh=["#1E2225","#262B2F","#2E3439","#373F45","#435058","#5B717D"],w=[.24,.5,.72,.88,.965,1];
 const t=(a,b,d)=>{const q=r(),f=sh[w.findIndex(k=>q<=k)];const e=r();o+=`<path d="M${[a,b,d].map(p=>p.map(v=>v.toFixed(1)).join(" ")).join("L")}Z" fill="${f}" stroke="#9ADCF8" stroke-opacity="${(e>.86?.75:.05+e*.17).toFixed(2)}" stroke-width="${e>.86?1.1:.7}" stroke-linejoin="round"/>`};
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=P[j][i],b=P[j][i+1],d=P[j+1][i],e=P[j+1][i+1];if(j%2){t(a,b,e);t(a,e,d)}else{t(a,b,d);t(b,e,d)}}return o};
const topo=(W,H,sd)=>{const g=5,s=88+sd,f=(x,y)=>fbm(x/125,y/105,s,2),nx=Math.ceil(W/g),ny=Math.ceil(H/g);let o=`<rect width="${W}" height="${H}" fill="#173023"/>`;
 for(let k=0;k<22;k++){const L=.14+k*.034;let d="";for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const x=i*g,y=j*g,a=f(x,y),b=f(x+g,y),c=f(x+g,y+g),e=f(x,y+g),p=[];const z=(u,v)=>(L-u)/(v-u);
  if((a<L)!=(b<L))p.push([x+g*z(a,b),y]);if((b<L)!=(c<L))p.push([x+g,y+g*z(b,c)]);if((e<L)!=(c<L))p.push([x+g*z(e,c),y+g]);if((a<L)!=(e<L))p.push([x,y+g*z(a,e)]);
  for(let q=0;q+1<p.length;q+=2)d+=`M${p[q].map(v=>v.toFixed(1)).join(" ")}L${p[q+1].map(v=>v.toFixed(1)).join(" ")}`}
  const M=k%4==0;o+=`<path d="${d}" fill="none" stroke="#DDA765" stroke-opacity="${M?.85:.36}" stroke-width="${M?1.5:.8}" stroke-linecap="round"/>`}return o};
const tokyo=(W,H,sd)=>{const r=rng(77+sd);let o=`<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#130F40"/><stop offset=".38" stop-color="#5B2A86"/><stop offset=".72" stop-color="#C724B1"/><stop offset="1" stop-color="#FF7EE3"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#s)"/>`;
 for(let i=0;i<W/15;i++)o+=`<circle cx="${(r()*W).toFixed(1)}" cy="${(r()*H*.3).toFixed(1)}" r="${(.4+r()*.7).toFixed(1)}" fill="#fff" fill-opacity="${(.3+r()*.5).toFixed(2)}"/>`;
 [["#7E2A98",.30,.30,22,.0],["#3F1F70",.30,.36,26,.16],["#130F40",.12,.40,30,.42]].forEach(([c,lo,sp,bw,win],L)=>{let x=-8;while(x<W){const w=bw*(.6+r()*.9),t=H*(lo+r()*sp),y=H-t;o+=`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(w+.5).toFixed(1)}" height="${(t+2).toFixed(1)}" fill="${c}"/>`;
  if(L&&r()>.62)o+=`<rect x="${(x+w/2).toFixed(1)}" y="${(y-12-r()*8).toFixed(1)}" width="1.2" height="22" fill="${c}"/>`;
  if(win)for(let a=x+4;a<x+w-4;a+=5)for(let b=y+6;b<H;b+=7)if(r()<win)o+=`<rect x="${a.toFixed(1)}" y="${b.toFixed(1)}" width="2.4" height="3.2" fill="${r()>.3?"#FF7EE3":"#FBF3FF"}" fill-opacity="${(.45+r()*.55).toFixed(2)}"/>`;
  if(L==2&&w>26&&r()>.5){o+=`<rect x="${(x+w-6).toFixed(1)}" y="${(y+8).toFixed(1)}" width="3.5" height="${(t*.42).toFixed(1)}" rx="1" fill="#FF7EE3"/>`}
  x+=w+(L==2&&r()>.6?5:0)}});return o};
const ucp=(W,H,sd)=>{const c=4,C=["#CFCAB8","#A4A89E","#717A6C"];const nx=Math.ceil(W/c),ny=Math.ceil(H/c),A=[];
 for(let j=0;j<ny;j++){A[j]=[];for(let i=0;i<nx;i++){const bx=Math.floor(i/2),by=j;const a=fbm(i/13,j/6.5,5+sd,3)+(h(bx,by,3)-.5)*.13,b=fbm(i/11+40,j/5.5+9,61+sd,3)+(h(bx,by,8)-.5)*.13;A[j][i]=b>.60?2:a>.49?1:0}}
 let o=`<rect width="${W}" height="${H}" fill="${C[0]}"/>`;for(let j=0;j<ny;j++)for(let i=0;i<nx;){const v=A[j][i];let k=i;while(k<nx&&A[j][k]==v)k++;if(v)o+=`<rect x="${i*c}" y="${j*c}" width="${(k-i)*c}" height="${c}" fill="${C[v]}"/>`;i=k}return `<g shape-rendering="crispEdges">${o}</g>`};
// R = the phone-width slice at the center the scene is composed for.
const swamp=(W,H,sd,R=W)=>{const r=rng(404+sd*13),n=v=>v.toFixed(1),hz=H*.70,x0=(W-R)/2,N=W/R,X=f=>x0+R*f;
 const tree=(x,b,ht,w,c,moss)=>{const top=b-ht,lean=(r()-.5)*w*1.2,tx=x+lean;let p=`<path d="M${n(x-w*1.9)} ${n(b)}Q${n(x-w*.62)} ${n(b-ht*.07)} ${n(x-w*.5)} ${n(b-ht*.26)}L${n(tx-w*.2)} ${n(top)}L${n(tx+w*.2)} ${n(top)}L${n(x+w*.5)} ${n(b-ht*.26)}Q${n(x+w*.62)} ${n(b-ht*.07)} ${n(x+w*1.9)} ${n(b)}Q${n(x+w*.9)} ${n(b-2)} ${n(x+w*.5)} ${n(b)}Q${n(x)} ${n(b-4)} ${n(x-w*.5)} ${n(b)}Q${n(x-w*.9)} ${n(b-2)} ${n(x-w*1.9)} ${n(b)}Z" fill="${c}"/>`;
  const k=5+Math.floor(r()*3);for(let i=0;i<k;i++){const f=i/k,y=top+ht*(.02+f*.48),d=i%2?1:-1,L=w*(2.2+r()*2.6)*(.6+f*.6),bx=x+lean*(1-(y-top)/ht),ex=bx+d*L,ey=y-L*(.05+r()*.2);
   p+=`<path d="M${n(bx)} ${n(y+w*.25)}Q${n(bx+d*L*.5)} ${n(y-L*.02)} ${n(ex)} ${n(ey)}" fill="none" stroke="${c}" stroke-width="${n(Math.max(.8,w*.17))}" stroke-linecap="round"/>`;
   for(let q=0;q<4;q++){const g=.35+q*.2,cx=bx+d*L*g,cy=y+(ey-y)*g;p+=`<ellipse cx="${n(cx)}" cy="${n(cy-w*.12)}" rx="${n(w*(.55+r()*.5))}" ry="${n(w*(.16+r()*.14))}" fill="${c}"/>`;
    if(moss)for(let m=0;m<4;m++){const mx=cx+(r()-.5)*w*1.3,l=w*(.6+r()*1.9);p+=`<path d="M${n(mx-1.3)} ${n(cy)}Q${n(mx+(r()-.5)*3)} ${n(cy+l*.6)} ${n(mx+(r()-.5)*4)} ${n(cy+l)}Q${n(mx+1.4)} ${n(cy+l*.5)} ${n(mx+1.5)} ${n(cy)}Z" fill="${c}"/>`}}}
  return p};
 const row=(num,b,h0,h1,w0,w1,c,m)=>{let o="";for(let i=0;i<num;i++)o+=tree((i+.15+r()*.7)*W/num,b+r()*3,h0+r()*(h1-h0),w0+r()*(w1-w0),c,m);return o};
 const far=row(Math.round(11*N),hz,H*.30,H*.46,3,5,"#54766A",0),mid=row(Math.round(7*N),hz+3,H*.46,H*.62,6,9,"#2C473F",1);
 const near=[.80,.985,.07,-.32,-.75,-1.2,1.42,1.8,2.3].map(X).filter(x=>x>-40&&x<W+40).map((x,i)=>tree(x,hz+18+(i%3)*4,H*[.84,.95,.9][i%3],[17,20,16][i%3],"#0B1613",1)).join("");
 let o=`<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10201C"/><stop offset=".45" stop-color="#2F5046"/><stop offset=".8" stop-color="#6F9384"/><stop offset="1" stop-color="#B5C48C"/></linearGradient><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7E9C7E"/><stop offset=".3" stop-color="#33524A"/><stop offset="1" stop-color="#0C1815"/></linearGradient><radialGradient id="m"><stop offset="0" stop-color="#F0F3CF" stop-opacity=".75"/><stop offset=".3" stop-color="#DCE6A8" stop-opacity=".28"/><stop offset="1" stop-color="#DCE6A8" stop-opacity="0"/></radialGradient><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A9BFA0" stop-opacity="0"/><stop offset=".6" stop-color="#A9BFA0" stop-opacity=".5"/><stop offset="1" stop-color="#A9BFA0" stop-opacity="0"/></linearGradient><clipPath id="c"><rect y="${n(hz)}" width="${W}" height="${n(H-hz)}"/></clipPath></defs>`;
 o+=`<rect width="${W}" height="${n(hz+1)}" fill="url(#s)"/><circle cx="${n(X(.62))}" cy="${n(H*.30)}" r="${n(H*.34)}" fill="url(#m)"/><circle cx="${n(X(.62))}" cy="${n(H*.30)}" r="${n(H*.062)}" fill="#EFF2D2" fill-opacity=".9"/>`;
 o+=far+`<rect y="${n(hz-H*.26)}" width="${W}" height="${n(H*.3)}" fill="url(#f)"/>`+mid+`<rect y="${n(hz)}" width="${W}" height="${n(H-hz)}" fill="url(#w)"/>`;
 o+=`<g clip-path="url(#c)"><g transform="translate(0 ${n(hz*2)}) scale(1 -1)" opacity=".5">${mid}</g></g><rect y="${n(hz-H*.11)}" width="${W}" height="${n(H*.16)}" fill="url(#f)"/>`;
 for(let i=0;i<150*N;i++){const f=Math.pow(r(),.8),y=hz+4+f*(H-hz-4),x=r()*W,w=1.5+f*6*r();o+=`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(w)}" ry="${n(.5+f*.8)}" fill="${r()>.4?"#BACD62":"#7F9A45"}" fill-opacity="${(.3+r()*.55).toFixed(2)}"/>`}
 o+=near;for(let i=0;i<9;i++){const x=X(i<6?.66+r()*.3:.1+r()*.1),b=hz+16+r()*12,h=5+r()*11;o+=`<path d="M${n(x-3.4)} ${n(b)}Q${n(x-1.4)} ${n(b-h)} ${n(x)} ${n(b-h)}Q${n(x+1.6)} ${n(b-h)} ${n(x+3.6)} ${n(b)}Z" fill="#0B1613"/>`}
 const gx=X(.555),gy=hz+H*.17;o+=`<path d="M${n(gx-9)} ${n(gy+2)}Q${n(gx-7)} ${n(gy-4)} ${n(gx-3)} ${n(gy-3)}Q${n(gx)} ${n(gy)} ${n(gx+3)} ${n(gy-3)}Q${n(gx+7)} ${n(gy-4)} ${n(gx+10)} ${n(gy)}L${n(gx+31)} ${n(gy)}Q${n(gx+35)} ${n(gy-2.5)} ${n(gx+38)} ${n(gy+2)}Z" fill="#07100D"/><circle cx="${n(gx-4.5)}" cy="${n(gy-1.4)}" r="1.25" fill="#F2A65A"/><circle cx="${n(gx+4.5)}" cy="${n(gy-1.4)}" r="1.25" fill="#F2A65A"/>`;
 return o};

const ART = { "black-ice": ice, "forest-bronze": topo, "tokyo-night": tokyo, ucp, "black-mire": swamp };
const out = process.argv[2];
if (!out) { console.log("Usage: node scripts/skin-textures.mjs <outDir>"); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
for (const [id, draw] of Object.entries(ART)) {
  for (const [part, W, H, seed, R] of [["head", 1600, 230, 0, 400], ["hero", 760, 220, 7, 360]]) {
    fs.writeFileSync(`${out}/${id}-${part}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${draw(W, H, seed, R)}</svg>`);
  }
}
