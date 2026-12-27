'use strict';
{
// ---------- Smått och gott ----------
const $ = id => document.getElementById(id), RAD = Math.PI / 180, DEG = 180 / Math.PI, JORD = 6371;
const lugn = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mod = (a, n) => ((a % n) + n) % n;
const vinkel180 = a => mod(a + 180, 360) - 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mellan = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)) * DEG;
const tal = n => Math.round(n).toLocaleString('sv-SE');
const km = n => tal(n < 100 ? n : Math.round(n / 10) * 10) + ' km';
const spara = (k, v) => { try { localStorage.setItem('ri.' + k, JSON.stringify(v)); } catch {} };
const las = (k, d) => { try { return JSON.parse(localStorage.getItem('ri.' + k)) ?? d; } catch { return d; } };
const landnamn = (() => { let d; try { d = new Intl.DisplayNames(['sv'], { type: 'region' }); } catch {} return c => { try { return c && d ? d.of(c) : ''; } catch { return ''; } }; })();
const VADER = ['norr', 'nordost', 'öster', 'sydost', 'söder', 'sydväst', 'väster', 'nordväst'];
const vader = az => VADER[Math.round(mod(az, 360) / 45) % 8];

// ---------- Geometri: du står på ytan, strålen går genom klotet ----------
// ENU = öst, nord, upp där du står. ECEF = jordfast.
const ecef = (lat, lon) => { const a = lat * RAD, o = lon * RAD; return [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)]; };
let hem = las('hem', null), H = {};
function byggHem() {
  const a = hem.lat * RAD, o = hem.lon * RAD;
  H.e = [-Math.sin(o), Math.cos(o), 0];
  H.n = [-Math.sin(a) * Math.cos(o), -Math.sin(a) * Math.sin(o), Math.cos(a)];
  H.u = ecef(hem.lat, hem.lon);
  H.dekl = missvisning(hem.lat, hem.lon);
}
const tillEnu = v => [dot(v, H.e), dot(v, H.n), dot(v, H.u)];
const tillEcef = v => [0, 1, 2].map(i => v[0] * H.e[i] + v[1] * H.n[i] + v[2] * H.u[i]);
function mot(lat, lon) { // riktning och avstånd från dig till en punkt
  const q = tillEnu(ecef(lat, lon)), p = [q[0], q[1], q[2] - 1], kord = Math.hypot(...p), dir = norm(p);
  return { dir, rakt: kord * JORD, yta: 2 * Math.asin(clamp(kord / 2, 0, 1)) * JORD, dip: Math.asin(clamp(-dir[2], -1, 1)) * DEG, az: mod(Math.atan2(dir[0], dir[1]) * DEG, 360) };
}
function utgang(dir) { // var strålen kommer ut, null om den går ut i rymden
  if (dir[2] >= -0.001) return null;
  const t = -2 * dir[2], q = tillEcef([t * dir[0], t * dir[1], 1 + t * dir[2]]);
  return { lat: Math.asin(clamp(q[2], -1, 1)) * DEG, lon: Math.atan2(q[1], q[0]) * DEG, q };
}
const ytavst = (a, b) => Math.acos(clamp(dot(ecef(a.lat, a.lon), ecef(b.lat, b.lon)), -1, 1)) * JORD;
function missvisning(lat, lon) {
  const y = clamp((lat + 80) / 10, 0, 16), x = (mod(lon + 180, 360)) / 10, y0 = Math.min(15, y | 0), x0 = Math.min(35, x | 0), fy = y - y0, fx = x - x0;
  let s = 0, c = 0;
  for (const [i, j, w] of [[0, 0, (1 - fy) * (1 - fx)], [0, 1, (1 - fy) * fx], [1, 0, fy * (1 - fx)], [1, 1, fy * fx]]) {
    const d = DEKL[(y0 + i) * 37 + x0 + j] * RAD; s += w * Math.sin(d); c += w * Math.cos(d);
  }
  return Math.atan2(s, c) * DEG;
}
let sol = [1, 0, 0];
function solRiktning(ms) {
  const n = ms / 864e5 + 2440587.5 - 2451545, g = (357.528 + .9856003 * n) * RAD, L = 280.46 + .9856474 * n;
  const l = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD;
  const dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) * DEG;
  return ecef(dec * DEG, vinkel180(ra - (280.46062 + 360.98564737 * n)));
}
sol = solRiktning(Date.now());
setInterval(() => { sol = solRiktning(Date.now()); if (fokus) ritaTid(); }, 20000);

// Nivå 1 syns alltid. Nivå 2 (FLER) och 3 (städer) tonar in när synfältet blir smalare än p.max grader.
let platser = [], fler = [], stadP = [];
const invanare = n => n >= 995000 ? (n / 1e6).toLocaleString('sv-SE', { maximumFractionDigits: n < 1e7 ? 1 : 0 }) + ' miljoner' : tal(+n.toPrecision(2));
function raknaStader() {
  const kanda = new Map([...PLATSER, ...FLER, ...SJOAR].map(p => [p.namn, p]));
  stadP = (stader || []).filter(x => { const k = kanda.get(x.namn); return !k || k.cc !== x.cc; }).map((x, i) => ({
    ...x, ...mot(x.lat, x.lon), sort: 's', niva: 3, ordn: i, max: i < 60 ? 24 : i < 200 ? 20 : i < 600 ? 16 : i < 1600 ? 12.5 : 9.5,
    get fakta() { return x.folk ? `Omkring ${invanare(x.folk)} invånare.` : ''; }
  })).filter(p => p.yta > 15);
}
function raknaPlatser() {
  byggHem();
  platser = PLATSER.map(p => ({ ...p, ...mot(p.lat, p.lon), niva: 1 })).filter(p => p.yta > 120);
  fler = [...SJOAR.filter(p => p.max > 40), ...FLER, ...SJOAR.filter(p => p.max <= 40)].map((p, i) => ({ max: 32, ...p, ...mot(p.lat, p.lon), niva: 2, ordn: i })).filter(p => p.yta > 60);
  raknaStader();
  document.querySelectorAll('.hemnamn').forEach(e => e.textContent = hem.namn);
}

// ---------- Var du är ----------
// Positionen används bara här i webbläsaren och sparas avrundad till ungefär en kilometer.
const plats = { vald: !!hem && !hem.gps, fragad: false };
function platsText(vantar) { $('hemA').hidden = vantar; $('hemB').hidden = !vantar; }
async function platsStart() {
  if (plats.vald || !navigator.geolocation) return;
  let st = 'prompt'; try { st = (await navigator.permissions.query({ name: 'geolocation' })).state; } catch {}
  if (st === 'granted') hamtaPlats(); else if (st === 'prompt' && !hem.gps && lage === 'start') platsText(true);
}
function hamtaPlats(sagTill) {
  if (!navigator.geolocation) { if (sagTill) brod('Webbläsaren kan inte ge din plats. Välj en stad i stället.', 5000); return; }
  navigator.geolocation.getCurrentPosition(async p => {
    await stadLadd; if (lage === 'spel') return;
    const lat = Math.round(p.coords.latitude * 100) / 100, lon = Math.round(p.coords.longitude * 100) / 100;
    let b = null, bd = 60; for (const x of stader || []) { if (Math.abs(x.lat - lat) > 1) continue; const d = ytavst(x, { lat, lon }); if (d < bd) { bd = d; b = x; } }
    const nytt = !hem.gps || ytavst(hem, { lat, lon }) > 2; hem = { namn: b ? b.namn : 'Din plats', cc: b ? b.cc : '', lat, lon, gps: true }; plats.vald = false; spara('hem', hem); platsText(false);
    if (!nytt) return;
    const f = fokus && fokus.namn, l = letar && letar.namn; raknaPlatser();
    const hitta = n => n && [...platser, ...fler, ...stadP].find(x => x.namn === n);
    letar = hitta(l) || null; if (!letar) $('leta').hidden = true;
    if (fokus) { const n = hitta(f) || null; visaKort(n); if (n) flygTill(n.dir, 700); } else if (letar) flygTill(letar.dir, 700); else if (fly && !sensor.pa && lage === 'ut') flygTill(platser[0].dir, 1500);
    if (lage === 'ut') brod(b ? `Du är vid ${b.namn}` : 'Din plats är hämtad');
  }, () => { platsText(false); if (sagTill || !hem.gps) brod(`Kom inte åt din plats, utgår från ${hem.namn}. Tryck på namnet för att byta.`, 6000); }, { maximumAge: 6e5, timeout: 12000 });
}
const platsVidStart = () => { if (!plats.vald && !plats.fragad) { plats.fragad = true; hamtaPlats(); } };

// ---------- Kamera ----------
const K = { yaw: 200, pitch: -48, fov: 84, fovMal: 84, basFov: 78, R: [1, 0, 0], U: [0, 0, 1], F: [0, 1, 0] };
let titelY = 1e9, W = 1, Hh = 1, cx = 0, cy = 0, fok = 1, fly = null, vy = [0, 0];
function dragkamera() {
  const y = K.yaw * RAD, p = K.pitch * RAD, sy = Math.sin(y), c = Math.cos(y), sp = Math.sin(p), cp = Math.cos(p);
  K.F = [sy * cp, c * cp, sp]; K.U = [-sy * sp, -c * sp, cp]; K.R = [c, -sy, 0];
}
function proj(d) { const z = dot(d, K.F); return z <= .02 ? null : [cx + dot(d, K.R) / z * fok, cy - dot(d, K.U) / z * fok, z]; }
function flygTill(dir, tid = 1100) {
  if (sensor.pa) return;
  const yaw = mod(Math.atan2(dir[0], dir[1]) * DEG, 360), pitch = Math.asin(clamp(dir[2], -1, 1)) * DEG;
  vy = [0, 0];
  const y0 = K.yaw, dy = Math.abs(pitch) > 89 ? 0 : vinkel180(yaw - y0);
  if (lugn) { K.yaw = y0 + dy; K.pitch = pitch; return; }
  fly = { t: 0, tid, y0, dy, p0: K.pitch, dp: pitch - K.pitch };
}

// ---------- Sensorer ----------
// Gyrot ger en stabil men godtyckligt vriden orientering. Kompassen ger hur mycket den ska vridas.
const sensor = { pa: false, q: null, mal: null, off: null, offVikt: 0, kal: 0, last: false, abs: false, acc: null, beta: 0, gamma: 0, relA: null, relT: 0, handelse: 0 };
const kvat = (a, b, g) => { // W3C: Z-X'-Y''
  const x = b * RAD / 2, y = g * RAD / 2, z = a * RAD / 2, cX = Math.cos(x), cY = Math.cos(y), cZ = Math.cos(z), sX = Math.sin(x), sY = Math.sin(y), sZ = Math.sin(z);
  return [sX * cY * cZ - cX * sY * sZ, cX * sY * cZ + sX * cY * sZ, cX * cY * sZ + sX * sY * cZ, cX * cY * cZ - sX * sY * sZ];
};
const vrid = (q, v) => { const u = [q[0], q[1], q[2]], t = cross(u, v).map(x => x * 2), c = cross(u, t); return [v[0] + q[3] * t[0] + c[0], v[1] + q[3] * t[1] + c[1], v[2] + q[3] * t[2] + c[2]]; };
function kompassProv(off, vikt) { // off = verkligt alfa minus gyrots alfa
  if (sensor.last || !isFinite(off)) return;
  sensor.abs = true;
  if (sensor.off === null) { sensor.off = off; sensor.offVikt = 0; }
  sensor.offVikt = Math.min(60, sensor.offVikt + vikt);
  sensor.off += vinkel180(off - sensor.off) * vikt * Math.max(.02, 1 / (1 + sensor.offVikt));
}
function paOrient(e) {
  if (e.beta === null || e.gamma === null) return;
  const nu = performance.now(), a = e.alpha ?? 0;
  if (e.type === 'deviceorientationabsolute') {
    if (e.alpha === null) return;
    if (sensor.relA !== null && nu - sensor.relT < 120) { kompassProv(vinkel180(a - sensor.relA), Math.max(0, Math.cos(e.beta * RAD)) ** 2); return; }
    if (sensor.relT && nu - sensor.relT < 1000) return;
    sensor.abs = true; if (sensor.off === null) sensor.off = 0; // bara absolut givare finns
  } else {
    sensor.relA = a; sensor.relT = nu;
    if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) {
      sensor.acc = e.webkitCompassAccuracy;
      if (e.beta > -25 && e.beta < 72 && Math.abs(e.gamma) < 50 && !(sensor.acc < 0)) kompassProv(vinkel180(360 - e.webkitCompassHeading - a), .5 + .5 * Math.cos(e.beta * RAD));
    } else if (e.absolute === true) kompassProv(0, 1);
  }
  sensor.mal = kvat(a, e.beta, e.gamma); sensor.beta = e.beta; sensor.gamma = e.gamma; sensor.handelse = nu;
}
function sensorkamera(dt) {
  if (!sensor.mal) return;
  if (!sensor.q) sensor.q = sensor.mal.slice();
  let m = sensor.mal, d = sensor.q.reduce((s, x, i) => s + x * m[i], 0);
  if (d < 0) { m = m.map(x => -x); d = -d; }
  const grad = 2 * Math.acos(Math.min(1, d)) * DEG, k = 1 - Math.exp(-dt * ((K.fov < 50 ? 5 : 9) + grad * 5));
  const q = sensor.q.map((x, i) => x + (m[i] - x) * k), l = Math.hypot(...q);
  sensor.q = q.map(x => x / l);
  const th = ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * RAD, s = Math.sin(th), c = Math.cos(th);
  const z = ((sensor.off ?? 0) - H.dekl + sensor.kal) * RAD, cz = Math.cos(z), sz = Math.sin(z);
  const v = u => { const r = vrid(sensor.q, u); return [r[0] * cz - r[1] * sz, r[0] * sz + r[1] * cz, r[2]]; };
  K.F = v([0, 0, -1]); K.U = v([s, c, 0]); K.R = v([c, -s, 0]);
}
const blickAz = () => { const f = Math.abs(K.F[2]) > .96 ? K.U : K.F; return mod(Math.atan2(f[0], f[1]) * DEG, 360); };

let tillstand = null, motion = 'okand';
if (window.claude && window.claude.use) window.claude.use('permissions').then(async p => {
  tillstand = p; if (!p) return;
  try { motion = await p.state('motion'); } catch {}
  if (motion === 'unavailable') sensorSaknas(); else if (matchMedia('(pointer:coarse)').matches && lage === 'start') { $('bSensor').hidden = false; $('startnot').hidden = true; $('bDra').classList.add('alt'); }
}).catch(() => {});
const UTAN = 'Kompass och gyro når inte fram här. Öppna sidan i Safari eller Chrome på mobilen i stället för i en app, så fungerar de. Tills dess kan du dra med fingret.';
function sensorSaknas() {
  const n = $('startnot'); n.textContent = UTAN; n.hidden = false;
  $('bSensor').hidden = true; $('bDra').classList.remove('alt');
}
async function startaSensorer() {
  const D = window.DeviceOrientationEvent, M = window.DeviceMotionEvent;
  if (!D) return sensorSaknas();
  if (tillstand && motion !== 'granted') {
    try { sessionStorage.setItem('ri.igen', '1'); } catch {}
    try { await tillstand.request(['motion']); motion = await tillstand.state('motion'); } catch { motion = 'denied'; }
    if (motion !== 'granted') return sensorSaknas();
  }
  const be = D.requestPermission ? D : M && M.requestPermission ? M : null;
  if (be) { let s; try { s = await be.requestPermission(); } catch { s = 'denied'; } if (s !== 'granted') return sensorSaknas(); }
  platsVidStart();
  addEventListener('deviceorientationabsolute', paOrient); addEventListener('deviceorientation', paOrient);
  $('bSensor').textContent = 'Letar efter sensorerna …';
  const t0 = performance.now();
  const vanta = setInterval(() => {
    if (sensor.mal) { clearInterval(vanta); sensor.pa = true; $('bKomp').hidden = false; borja(); planLage(); }
    else if (performance.now() - t0 > 2000) { clearInterval(vanta); $('bSensor').textContent = 'Starta kompass och gyro'; removeEventListener('deviceorientationabsolute', paOrient); removeEventListener('deviceorientation', paOrient); sensorSaknas(); }
  }, 100);
}
function planLage() { // håll plant tills kompassen svarat stadigt
  $('plant').hidden = false; $('plantt').textContent = 'Håll mobilen plant framför dig';
  const t0 = performance.now(); let ok = 0;
  const klar = saknas => { clearInterval(i); $('plant').hidden = true; if (saknas) { oppna('aKal'); $('kalp').textContent = 'Kompassen svarar inte, men gyrot fungerar. Rikta mobilens baksida mot norr, mot solen, eller dra bilden i sidled tills den stämmer.'; } else brod('Rikta mot golvet. Zooma in för fler platser.', 4600); };
  $('bHoppa').onclick = () => klar(!sensor.abs);
  const i = setInterval(() => {
    if (Math.abs(sensor.beta) < 38 && Math.abs(sensor.gamma) < 38) ok += .1;
    if (ok > 1.4 && sensor.abs) { $('plantt').textContent = 'Bra. Res den sakta.'; if (ok > 2.2) klar(false); }
    else if (sensor.abs && sensor.offVikt > 30 && performance.now() - t0 > 2600) klar(false); // rest i förtid, men kompassen är redan stabil
    else if (ok > 3 || performance.now() - t0 > 12000) klar(!sensor.abs);
  }, 100);
}

// ---------- WebGL ----------
const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D tJ,tL,tK,tG;uniform vec2 uC;uniform float uF,uIn,uSlor,uT,uRad;uniform vec3 uR,uU,uFr,uE,uN,uUp,uSol,uGiss;
out vec4 ut;
const float PI=3.14159265;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
// B-spline med fyra uppslag: stadsljusen blir runda i stället för rutiga när man zoomar
float mjuk(sampler2D t,vec2 u){vec2 S=vec2(4096.,2048.),x=u*S-.5,f=fract(x);x-=f;vec2 f2=f*f,f3=f2*f;
 vec2 a=(1.-f)*(1.-f)*(1.-f)/6.,b=(4.-6.*f2+3.*f3)/6.,c=(1.+3.*f+3.*f2-3.*f3)/6.,d=f3/6.,p=a+b,q=c+d,m=(x-.5+b/p)/S,n=(x+1.5+d/q)/S;
 return p.y*(p.x*textureLod(t,m,0.).r+q.x*textureLod(t,vec2(n.x,m.y),0.).r)+q.y*(p.x*textureLod(t,vec2(m.x,n.y),0.).r+q.x*textureLod(t,n,0.).r);}
float lin(float v,float w){return clamp(1.-abs(v)/max(w,1e-6),0.,1.);}
void main(){
 vec2 p=(gl_FragCoord.xy-uC)/uF;
 vec3 d=normalize(uR*p.x+uU*p.y+uFr);
 vec3 sE=vec3(dot(uSol,uE),dot(uSol,uN),dot(uSol,uUp));
 float dag=smoothstep(-.18,.12,sE.z);
 float px=1./uF;
 vec3 hor=mix(vec3(.045,.16,.20),vec3(.38,.60,.66),dag);
 vec3 col;
 // himmel
 vec3 zen=mix(vec3(.006,.022,.034),vec3(.05,.20,.30),dag);
 vec3 him=mix(hor,zen,1.-exp(-max(d.z,0.)*3.6));
 vec3 g=d*150.;vec3 ig=floor(g);float r=h3(ig);
 if(r>.988){vec3 f=fract(g)-.5;float s=smoothstep(.34,.0,length(f));him+=s*(r-.988)*70.*(1.-dag)*smoothstep(0.,.18,d.z)*vec3(.85,.95,1.);}
 float so=max(dot(d,sE),0.);
 him+=(pow(so,2200.)*3.+pow(so,60.)*.35+pow(so,8.)*.12)*vec3(1.,.86,.66)*smoothstep(-.06,.03,sE.z);
 // jorden
 float s=max(-d.z,0.),t=2.*s;
 vec3 qe=vec3(0.,0.,1.)+t*d;vec3 q=normalize(uE*qe.x+uN*qe.y+uUp*qe.z);
 float la=asin(clamp(q.z,-1.,1.)),lo=atan(q.y,q.x);
 vec2 u1=vec2(lo/(2.*PI)+.5,.5-la/PI),u2=vec2(fract(u1.x+.5)-.5,u1.y);
 vec2 dx1=dFdx(u1),dy1=dFdy(u1),dx2=dFdx(u2),dy2=dFdy(u2);
 bool b1=abs(dx1.x)+abs(dy1.x)<=abs(dx2.x)+abs(dy2.x);vec2 gx=b1?dx1:dx2,gy=b1?dy1:dy2;
 vec3 al=textureGrad(tJ,u1,gx,gy).rgb;
 float lj=textureGrad(tL,u1,gx,gy).r;float txl=length(vec2(gx.x,gy.x))*4096.;if(txl<1.)lj=mix(mjuk(tL,u1),lj,smoothstep(.6,1.,txl));
 float ku=textureGrad(tK,u1,gx,gy).r-.5019;
 float gr=textureGrad(tG,u1,gx,gy).r;
 float land=smoothstep(-.02,.02,ku);
 al*=al*(1.25-.25*al);
 vec3 hav=vec3(.010,.075,.115)+al*vec3(.7,.95,.9);
 vec3 ytan=mix(hav,al*1.12+.012,land);
 float nl=dot(q,uSol),dg=smoothstep(-.10,.16,nl);
 vec3 dc=ytan*(.50+1.15*clamp(nl,0.,1.));
 float lum=dot(ytan,vec3(.3,.6,.1));
 vec3 nc=mix(vec3(lum),ytan,.45)*vec3(.075,.15,.19)+vec3(.003,.014,.021);
 nc+=lj*vec3(1.,.66,.33)*1.15+pow(textureGrad(tL,u1,gx*5.,gy*5.).r,1.2)*vec3(.9,.42,.16)*.55;
 col=mix(nc,dc,dg);
 col+=exp(-nl*nl/.006)*vec3(.16,.055,.02)*(.35+lum*2.);
 // kust och gränser: jämntjocka linjer
 float fk=length(vec2(dFdx(ku),dFdy(ku)))+1e-5;
 fk=min(fk,.25);float kl=smoothstep(1.5,.3,abs(ku)/fk)*smoothstep(.24,.05,fk);
 col+=kl*mix(vec3(.24,.42,.46),vec3(.30,.36,.34),dg)*.75;
 float fg=min(length(vec2(dFdx(gr),dFdy(gr)))+1e-5,.4);
 col+=smoothstep(1.3,.2,max(gr-.05,0.)/fg)*smoothstep(.3,.06,fg)*land*.13*smoothstep(.10,.2,s);
 // gradnät
 vec2 gn=vec2(lo,la)*12./PI;vec2 gf=abs(fract(gn-.5)-.5);vec2 gw=vec2(12./PI)*vec2(length(vec2(gx.x,gy.x))*2.*PI,length(vec2(gx.y,gy.y))*PI);
 float gl=max(lin(gf.x,gw.x*1.2)*step(gw.x,.12),lin(gf.y,gw.y*1.2)*step(gw.y,.12));
 col+=gl*.030*smoothstep(.1,.35,s);
 // glas: strålens väg genom mantel och kärna
 float b=sqrt(max(1.-s*s,0.));
 float k1=smoothstep(.553,.541,b),k2=smoothstep(.197,.187,b);
 col=mix(col,vec3(.03,.12,.15),.10*s);
 col*=mix(vec3(1.),vec3(1.06,.95,.90),k1);col+=k1*vec3(.050,.013,.005)*(.30+1.5*pow(b/.546,14.))+k2*vec3(.050,.022,.008)*(.25+1.3*pow(b/.1915,8.));
 // frostat glas i spelet
 float w=uSlor;
 if(uRad>=0.){float a=acos(clamp(dot(d,uGiss),-1.,1.));w*=smoothstep(uRad-.10,uRad+.02,a);col+=exp(-pow((a-uRad)/.03,2.))*vec3(.35,.5,.5)*step(.001,uSlor);}
 float brus=h3(floor(d*900.))*.012;
 vec3 fr=mix(vec3(.030,.135,.165),vec3(.012,.055,.072),smoothstep(0.,.9,s))+brus;
 fr+=exp(-pow((s-.22)/.16,2.))*.018;
 col=mix(col,fr,w);
 // avståndsringar 5000, 10000, 15000 km samt väderstrecken
 float dip=asin(clamp(s,0.,1.)),rg=0.;
 for(int i=1;i<4;i++)rg=max(rg,lin(dip-float(i)*PI/8.,px*1.1));
 float az=max(lin(d.x,px*.9),lin(d.y,px*.9))*smoothstep(.0,.06,length(d.xy));
 col+=vec3(.75,.95,.95)*(rg*.26+az*.10);
 // horisont
 float dis=exp(-s*26.);
 col=mix(col,hor*.9,dis*.92);
 float ute=smoothstep(-px,px,d.z);
 col=mix(col,him,ute);
 col+=exp(-abs(d.z)*70.)*mix(vec3(.10,.24,.26),vec3(.22,.24,.22),dag);
 float vg=length((gl_FragCoord.xy-uC)/uC.y);
 col*=1.-.22*smoothstep(.5,1.6,vg);
 col=col/(1.+col*.28)*1.14;
 col=pow(max(col,0.),vec3(.4545));
 col+=(h3(vec3(gl_FragCoord.xy,1.))-.5)/200.;
 ut=vec4(mix(vec3(.016,.082,.106),col,uIn),1.);
}`;
const cGl = $('gl'), cO = $('over'), g2 = cO.getContext('2d');
let gl = null, U = {}, skala = Math.min(2, devicePixelRatio || 1), inTona = 0, laddat = false;
const slor = { v: 0, mal: 0, rad: -1, giss: [0, 0, -1] };
function glStart() {
  gl = cGl.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw Error('WebGL2 saknas');
  const pr = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(pr, o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); }
  gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  for (const n of ['uC', 'uF', 'uIn', 'uSlor', 'uRad', 'uR', 'uU', 'uFr', 'uE', 'uN', 'uUp', 'uSol', 'uGiss', 'tJ', 'tL', 'tK', 'tG']) U[n] = gl.getUniformLocation(pr, n);
  ['tJ', 'tL', 'tK', 'tG'].forEach((n, i) => gl.uniform1i(U[n], i));
}
let bilder = [];
function textur(i, bild) {
  const an = gl.getExtension('EXT_texture_filter_anisotropic'), gra = i > 0;
  gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gra ? gl.R8 : gl.RGBA8, gra ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, bild);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
}
async function ladda() {
  const filer = ['jord.jpg', 'ljus.jpg', 'kust.jpg', 'granser.jpg'], TOT = 2102000; let fatt = 0;
  const blobbar = await Promise.all(filer.map(async f => {
    const r = await fetch(f); if (!r.ok) throw Error(f);
    const l = r.body.getReader(), delar = [];
    for (;;) { const { done, value } = await l.read(); if (done) break; delar.push(value); fatt += value.length; $('ladd').firstElementChild.style.width = Math.min(100, fatt / TOT * 100) + '%'; }
    return new Blob(delar, { type: 'image/jpeg' });
  }));
  bilder = await Promise.all(blobbar.map(b => createImageBitmap(b)));
  bilder.forEach((b, i) => textur(i, b));
  laddat = true; $('ladd').hidden = true;
}
function storlek() {
  W = innerWidth; Hh = innerHeight; const d = Math.min(3, devicePixelRatio || 1);
  cGl.width = Math.round(W * skala); cGl.height = Math.round(Hh * skala); cO.width = Math.round(W * d); cO.height = Math.round(Hh * d);
  titelY = document.querySelector('#start h1').getBoundingClientRect().top || Hh / 2; g2.setTransform(d, 0, 0, d, 0, 0); if (gl) gl.viewport(0, 0, cGl.width, cGl.height);
}
addEventListener('resize', storlek);

// ---------- Rita ----------
const FONT = '"Familjen Grotesk",system-ui,sans-serif';
let lage = 'start', fokus = null, kandidat = null, hall = 0, avvisad = null, letar = null, fast = false, visaStreck = true, bage = null, synliga = [], bildnr = 0, forraRit = 0;
function markor(p, x, y, r, a) {
  g2.globalAlpha = a; g2.fillStyle = '#fff'; g2.strokeStyle = '#04151bcc'; g2.lineWidth = 2.5; g2.beginPath();
  if (p.sort === 'b') { g2.moveTo(x, y - r * 1.25); g2.lineTo(x + r * 1.25, y + r * .9); g2.lineTo(x - r * 1.25, y + r * .9); g2.closePath(); }
  else if (p.sort === 'h') { g2.rect(x - r * .9, y - r * .9, r * 1.8, r * 1.8); }
  else if (p.sort === 'n') { g2.moveTo(x, y - r * 1.3); g2.lineTo(x + r * 1.3, y); g2.lineTo(x, y + r * 1.3); g2.lineTo(x - r * 1.3, y); g2.closePath(); }
  else if (p.sort === 'v') { g2.fillStyle = '#8ed6f2'; g2.moveTo(x, y - r * 1.7); g2.bezierCurveTo(x + r * .5, y - r * .7, x + r * 1.15, y - r * .2, x + r * 1.15, y + r * .35); g2.arc(x, y + r * .35, r * 1.15, 0, Math.PI); g2.bezierCurveTo(x - r * 1.15, y - r * .2, x - r * .5, y - r * .7, x, y - r * 1.7); g2.closePath(); }
  else g2.arc(x, y, r, 0, 7);
  g2.stroke(); g2.fill(); g2.globalAlpha = 1;
}
function text(s, x, y, st, a, j = 'left', fet = 600, farg = '#fff') {
  g2.globalAlpha = a; g2.font = `${fet} ${st}px ${FONT}`; g2.textAlign = j; g2.textBaseline = 'middle';
  g2.lineJoin = 'round'; g2.lineWidth = 4; g2.strokeStyle = '#04151ba8'; g2.strokeText(s, x, y); g2.fillStyle = farg; g2.fillText(s, x, y); g2.globalAlpha = 1;
}
function ritaOver(nu) {
  g2.clearRect(0, 0, W, Hh); synliga = [];
  const spel = lage === 'spel', dolt = spel && !bage;
  // horisont med väderstreck
  if (visaStreck || !spel) for (let a = 0; a < 360; a += 15) {
    const q = proj([Math.sin(a * RAD), Math.cos(a * RAD), 0]); if (!q || q[0] < -40 || q[0] > W + 40 || q[1] < -60 || q[1] > Hh + 60) continue;
    const b = proj([Math.sin(a * RAD), Math.cos(a * RAD), a % 45 ? .012 : .022]); if (!b) continue;
    g2.strokeStyle = '#ffffffb0'; g2.lineWidth = a % 45 ? 1 : 2; g2.beginPath(); g2.moveTo(q[0], q[1]); g2.lineTo(b[0], b[1]); g2.stroke();
    if (a % 45 === 0) { const c = proj([Math.sin(a * RAD), Math.cos(a * RAD), 0.055]); if (c) text(['N', 'NO', 'Ö', 'SO', 'S', 'SV', 'V', 'NV'][a / 45], c[0], c[1], a % 90 ? 15 : 21, 1, 'center', 700, a ? '#fff' : '#ff8a70'); }
    else { const c = proj([Math.sin(a * RAD), Math.cos(a * RAD), .012]); if (c) text(a + '°', c[0], c[1] - 13, 13, .85, 'center', 500, '#d5eceb'); }
  }
  // platser
  const boxar = [];
  if (!dolt) {
    const l = [], start = lage === 'start', dampa = spel ? .4 : 1, kant = Math.cos(Math.min(1.5, Math.atan(Math.hypot(W, Hh * 1.2) / 2 / fok) + .05));
    const prova = p => {
      if (dot(p.dir, K.F) < kant) return; const q = proj(p.dir); if (!q || q[0] < -30 || q[0] > W + 30 || q[1] < -30 || q[1] > Hh + 30) return;
      if (start && q[1] > titelY - 18) return; l.push({ p, x: q[0], y: q[1], d: Math.hypot(q[0] - cx, q[1] - cy) });
    };
    platser.forEach(prova);
    if (!start && !spel) for (const lista of [fler, stadP]) for (const p of lista) if (K.fov < p.max * 1.12 || p === fokus || p === letar) prova(p);
    const rang = o => o.p === fokus ? -2 : o.p === letar ? -1 : o.p.niva;
    l.sort((a, b) => rang(a) - rang(b) || (a.p.niva === 1 ? a.d - b.d : a.p.ordn - b.p.ordn));
    const sikt = lage === 'ut' ? [cx - 34, cy - 34, cx + 34, cy + 34] : [0, 0, 0, 0];
    if (lage === 'ut') boxar.push([W - 64, 62, W, 224], [0, 0, W, 58]);
    const ton = lugn ? 1 : 1 - Math.exp(-Math.min(.1, (nu - forraRit) / 1000) * 9); forraRit = nu; bildnr++;
    l.forEach((o, i) => {
      const p = o.p, f = p === fokus || p === letar || (bage && bage.p === p), sma = p.niva > 1 && !f;
      const r = f ? 6.5 : p.niva === 1 ? 4.5 : p.niva === 2 ? 4 : 2.8, st = f ? 19 : p.niva === 1 ? clamp(16.5 - o.d / 160, 13.5, 16) : p.niva === 2 ? 14.5 : 13.5, fet = p.niva === 3 && !f ? 500 : 600;
      if (!p.br) { g2.font = `600 100px ${FONT}`; p.br = g2.measureText(p.namn).width / 100; }
      const w = p.br * st, h = st * .75, namnlos = start && i > 9 || spel && !f;
      const iSikt = !f && lage === 'ut' && o.d < 34, lagen = f ? [[0, -46, 'center'], [0, 46, 'center']] : iSikt ? [[cx - o.x, cy - 46 - o.y, 'center'], [cx - o.x, cy + 46 - o.y, 'center']] : [[11, 0, 'left'], [-11, 0, 'right'], [0, -17, 'center'], [0, 17, 'center']];
      const box = k => { const [dx, dy, j] = lagen[k], tx = o.x + dx, ty = o.y + dy, x0 = j === 'left' ? tx : j === 'right' ? tx - w : tx - w / 2; return [x0 - 3, ty - h, x0 + w + 3, ty + h]; };
      const ledig = b => !(b[0] < 4 || b[2] > W - 4 || sikt[0] < b[2] && sikt[2] > b[0] && sikt[1] < b[3] && sikt[3] > b[1] || boxar.some(c => c[0] < b[2] && c[2] > b[0] && c[1] < b[3] && c[3] > b[1]));
      const punkt = [o.x - 7, o.y - 7, o.x + 7, o.y + 7];
      let plats = -1;
      if (f) plats = 0;
      else if (!namnlos && (!sma || K.fov < p.max && !boxar.some(c => c[0] < punkt[2] && c[2] > punkt[0] && c[1] < punkt[3] && c[3] > punkt[1]))) {
        if (lagen[p.sida] && ledig(box(p.sida))) plats = p.sida; else for (let k = 0; k < lagen.length && plats < 0; k++) if (ledig(box(k))) plats = k;
      }
      if (p.bildnr !== bildnr - 1) p.syn = 0; p.bildnr = bildnr;
      p.syn += ((plats >= 0 ? 1 : 0) - p.syn) * (p.niva === 1 && !p.syn ? 1 : ton); if (plats >= 0) p.sida = f ? null : plats;
      const a = (f ? 1 : clamp(1.25 - o.d / (Math.max(W, Hh) * .75), .45, 1) * dampa) * inTona * (slor.rad >= 0 ? clamp(slor.rad - .6, 0, 1) : 1);
      if (!sma) markor(p, o.x, o.y, r, a); else if (p.syn > .03) markor(p, o.x, o.y, r, a * p.syn);
      o.syns = !sma || p.syn > .5;
      if (plats >= 0) boxar.push(box(plats)); if (!sma || plats >= 0) boxar.push(punkt);
      const k = plats >= 0 ? plats : p.sida; if (k == null || p.syn < .03 || f && spel) return;
      const [dx, dy, j] = lagen[k] || lagen[0]; text(p.namn, f ? clamp(o.x + dx, w / 2 + 10, W - w / 2 - 10) : o.x + dx, o.y + dy, st, a * p.syn, j, fet, p.sort === 'v' ? '#bfe8f8' : sma && p.niva === 3 ? '#dcebea' : '#fff');
    });
    synliga = l.filter(o => o.syns);
  }
  const fri = (x, y, b) => !boxar.some(o => o[0] < x + b && o[2] > x - b && o[1] < y + 11 && o[3] > y - 11);
  // ringarnas avstånd, i blickens riktning
  if (!spel && lage !== 'start') {
    const az = (blickAz() + clamp(K.fov * .17, 4, 13)) * RAD;
    [5000, 10000, 15000].forEach((n, i) => { const d = (i + 1) * 22.5 * RAD, q = proj([Math.sin(az) * Math.cos(d), Math.cos(az) * Math.cos(d), -Math.sin(d)]); if (q && fri(q[0], q[1], 40)) text(tal(n) + ' km', q[0], q[1], 13, .8, 'center', 500, '#d5eceb'); });
    const n = proj([0, 0, -1]); if (n) { g2.strokeStyle = '#ffffffc0'; g2.lineWidth = 1.5; g2.beginPath(); g2.arc(n[0], n[1], 5, 0, 7); g2.stroke(); if (fri(n[0], n[1] + 18, 66)) text('Rakt ner, 20 000 km', n[0], n[1] + 18, 13, .8, 'center', 500, '#d5eceb'); }
  }
  // gissningens båge längs jordytan
  if (bage) {
    const e = Math.min(1, (nu - bage.t0) / (lugn ? 1 : 1300)), n = Math.ceil(64 * e); g2.beginPath(); let nere = false;
    for (let i = 0; i <= n; i++) { const f = Math.min(e, i / 64), v = bage.steg(f), q = proj(v); if (!q) { nere = false; continue; } nere ? g2.lineTo(q[0], q[1]) : g2.moveTo(q[0], q[1]); nere = true; }
    g2.lineCap = 'round'; g2.strokeStyle = '#04151b99'; g2.lineWidth = 7; g2.stroke(); g2.strokeStyle = '#ff6242'; g2.lineWidth = 3.5; g2.stroke();
    const q = proj(bage.giss); if (q) { g2.fillStyle = '#ff6242'; g2.strokeStyle = '#fff'; g2.lineWidth = 2.5; g2.beginPath(); g2.arc(q[0], q[1], 8, 0, 7); g2.fill(); g2.stroke(); text('Din gissning', q[0], q[1] - 24, 15, 1, 'center'); }
    const m = proj(bage.p.dir); if (m && m[0] > -20 && m[0] < W + 20) text(bage.p.namn, clamp(m[0], 90, W - 90), m[1] + 26, 19, 1, 'center', 700);
  }
  // sikte
  if (lage === 'ut' || dolt) {
    const r = fokus ? 26 : 30; g2.strokeStyle = '#04151b80'; g2.lineWidth = 5; g2.beginPath(); g2.arc(cx, cy, r, 0, 7); g2.stroke();
    g2.strokeStyle = '#fff'; g2.lineWidth = 2; g2.beginPath(); g2.arc(cx, cy, r, 0, 7); g2.stroke();
    if (!fokus && kandidat && hall > 0) { g2.strokeStyle = '#ff6242'; g2.lineWidth = 5; g2.lineCap = 'round'; g2.beginPath(); g2.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + clamp(hall / HALL, 0, 1) * Math.PI * 2); g2.stroke(); }
    if (!fokus) { g2.fillStyle = '#fff'; g2.beginPath(); g2.arc(cx, cy, 2.4, 0, 7); g2.fill(); }
  }
  // vägvisare
  const v = letar ? letar.dir : bage && nu - bage.t0 > 900 && sensor.pa ? bage.p.dir : null;
  if (v) {
    const a = mellan(v, K.F), x = dot(v, K.R), y = -dot(v, K.U), q = proj(v), inne = q && q[0] > 30 && q[0] < W - 30 && q[1] > 60 && q[1] < Hh - 200;
    if (a > 5 && (letar || !inne)) {
      const t = Math.atan2(y, x), R = 64 + (lugn ? 0 : Math.sin(nu / 220) * 5); g2.save(); g2.translate(cx + Math.cos(t) * R, cy + Math.sin(t) * R); g2.rotate(t);
      g2.fillStyle = '#ff6242'; g2.strokeStyle = '#04151b'; g2.lineWidth = 3; g2.beginPath(); g2.moveTo(20, 0); g2.lineTo(-8, -15); g2.lineTo(-2, 0); g2.lineTo(-8, 15); g2.closePath(); g2.stroke(); g2.fill(); g2.restore();
    }
    if (letar) { const s = a < 5 ? `${letar.namn}: håll still` : `${letar.namn}: ${Math.round(a)}° bort`; if ($('letat').textContent !== s) $('letat').textContent = s; }
  }
}

// ---------- Kikaren: håll still så zoomar vyn ----------
const HALL = .85;
function kikare(dt) {
  if (lage !== 'ut' || fast || drar || !$('aKal').hidden || !$('plant').hidden) { if (drar) hall = 0; return; }
  let bast = null, ba = 99; for (const { p } of synliga) { const a = mellan(p.dir, K.F); if (a < ba) { ba = a; bast = p; } }
  const slapp = clamp(K.fov * .18, 1.4, 6.5);
  if (avvisad && (mellan(avvisad.dir, K.F) > slapp + .5)) avvisad = null;
  const nu = fokus ? mellan(fokus.dir, K.F) : 99;
  if (fokus && nu > slapp && !fly) { visaKort(null); }
  const granns = fokus ? K.fov * .045 : 0, nara = letar ? (mellan(letar.dir, K.F) < Math.min(5, K.fov * .12) ? letar : null) : bast;
  let k = nara && nara !== fokus && nara !== avvisad && (letar || ba < clamp(K.fov * (nara.niva === 3 ? .05 : .075), .4, 5.5)) && (!fokus || ba < nu - granns) ? nara : null;
  if (k !== kandidat) { kandidat = k; hall = 0; }
  if (k && !fly) { hall += dt; if (hall > HALL) { if (letar) slutaLeta(); visaKort(k); flygTill(k.dir, 500); hall = 0; kandidat = null; try { navigator.vibrate && navigator.vibrate(18); } catch {} } }
}
function ritaTid() {
  const p = fokus; if (!p) return; const nl = dot(ecef(p.lat, p.lon), sol); let t = '';
  try { t = new Intl.DateTimeFormat('sv-SE', { hour: '2-digit', minute: '2-digit', timeZone: p.tz }).format(new Date()); } catch {}
  $('kTid').textContent = t || (nl > 0 ? 'Dag' : 'Natt');
  $('kDygn').textContent = nl > -.0145 ? 'dagsljus' : nl > -.105 ? 'skymningsljus' : 'natt';
}
function visaKort(p, fasten = false) {
  fokus = p; fast = !!p && fasten; $('kort').hidden = true; K.fovMal = p ? Math.min(K.basFov, 36, Math.max(14, (p.max || 99) * .85)) : K.basFov;
  if (!p) return;
  $('kNamn').textContent = p.namn; const l = landnamn(p.cc);
  $('kLand').textContent = `${l ? l + ', ' : ''}${p.dip > 86 ? 'nästan rakt ner' : `${Math.round(p.dip)}° ner åt ${vader(p.az)}`}`;
  $('kFakta').textContent = p.fakta.replace(/(\d) (?=\d{3})/g, '$1\u00a0'); $('kRakt').textContent = km(p.rakt); $('kYta').textContent = km(p.yta);
  $('kVia').textContent = p.dip > 79 ? 'rakt igenom, via innersta kärnan' : p.dip > 56.9 ? 'rakt igenom, via kärnan' : 'rakt igenom'; ritaTid();
  const a = p.dip * RAD, L = 92 * Math.sin(a), v = p.az > 180 ? -1 : 1, x = v * L * Math.cos(a), y = -46 + L * Math.sin(a);
  for (const [n, k] of [['x2', x], ['y2', y]]) $('korda').setAttribute(n, k); $('kmal').setAttribute('cx', x); $('kmal').setAttribute('cy', y);
  $('kort').hidden = false;
}
$('zIn').onclick = () => zooma(.62); $('zUt').onclick = () => zooma(1.6);
function leta(p) { visaKort(null); avvisad = null; letar = p; $('leta').hidden = false; if (!sensor.pa) { flygTill(p.dir, 1500); } }
function slutaLeta() { letar = null; $('leta').hidden = true; }

// ---------- Bildslingan ----------
let forra = 0, matt = [], tempo = 0;
function bild(nu) {
  requestAnimationFrame(bild);
  const dt = Math.min(.1, (nu - forra) / 1000 || .016); forra = nu; steg(dt, nu);
  if (laddat && !document.hidden) { matt.push(dt); if (matt.length > 60) { const m = matt.sort((a, b) => a - b)[30]; matt = []; if (m > .026 && skala > .8 && ++tempo > 1) { skala = Math.max(.8, skala * .8); tempo = 0; storlek(); } else if (m <= .026) tempo = 0; } }
}
function steg(dt, nu) {
  if (sensor.pa && lage !== 'start') sensorkamera(dt);
  else {
    if (lage === 'start' && !lugn) K.yaw += dt * 3.2;
    if (fly) { fly.t = Math.min(1, fly.t + dt * 1000 / fly.tid); const e = fly.t < .5 ? 4 * fly.t ** 3 : 1 - (-2 * fly.t + 2) ** 3 / 2; K.yaw = fly.y0 + fly.dy * e; K.pitch = fly.p0 + fly.dp * e; if (fly.t >= 1) fly = null; }
    else if (!drar) { K.yaw += vy[0] * dt; K.pitch = clamp(K.pitch + vy[1] * dt, -90, 55); const f = Math.exp(-dt * 4.5); vy[0] *= f; vy[1] *= f; }
    dragkamera();
  }
  K.fov += (K.fovMal - K.fov) * (1 - Math.exp(-dt * (lugn ? 60 : 4.2)));
  cx = W / 2; cy = Hh * (lage === 'start' ? .36 : lage === 'spel' ? .5 : .42); fok = Math.max(W, Hh) / 2 / Math.tan(K.fov * RAD / 2);
  if (laddat) inTona += (1 - inTona) * (1 - Math.exp(-dt * 2.4));
  slor.v += (slor.mal - slor.v) * (1 - Math.exp(-dt * 5)); if (slor.rad >= 0) { slor.rad += dt * (lugn ? 99 : 2.1); if (slor.rad > 3.4) { slor.rad = -1; slor.v = slor.mal = 0; } }
  kikare(dt);
  if (gl && laddat) {
    gl.uniform2f(U.uC, cx * skala, (Hh - cy) * skala); gl.uniform1f(U.uF, fok * skala); gl.uniform1f(U.uIn, inTona); gl.uniform1f(U.uSlor, slor.v); gl.uniform1f(U.uRad, slor.rad);
    for (const [n, v] of [['uR', K.R], ['uU', K.U], ['uFr', K.F], ['uE', H.e], ['uN', H.n], ['uUp', H.u], ['uSol', sol], ['uGiss', slor.giss]]) gl.uniform3f(U[n], ...v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  ritaOver(nu);
  if (sensor.pa && lage === 'ut') {
    const d = sensor.last ? 'Inställd' : !sensor.abs ? 'Ej inställd' : sensor.acc > 0 ? `±${Math.round(sensor.acc)}°` : 'Kompass';
    if ($('kompt').textContent !== d) $('kompt').textContent = d; $('bKomp').classList.toggle('sv', !sensor.last && (!sensor.abs || sensor.acc > 24));
  }
  if (!$('aKal').hidden) { const a = blickAz(), s = `${Math.round(a) % 360}° ${vader(a)}`; if ($('kalg').textContent !== s) $('kalg').textContent = s; }
}

// ---------- Fingrar, mus och tangenter ----------
const MINFOV = 5; let drar = false; const pek = new Map(); let ner = null, knip = 0;
cO.addEventListener('pointerdown', e => {
  if (lage === 'start') return; cO.setPointerCapture(e.pointerId); pek.set(e.pointerId, [e.clientX, e.clientY]);
  if (pek.size === 1) { ner = { x: e.clientX, y: e.clientY, l: 0, t: performance.now() }; if (!sensor.pa) { drar = true; fly = null; vy = [0, 0]; } }
  if (pek.size === 2) { const [a, b] = [...pek.values()]; knip = Math.hypot(a[0] - b[0], a[1] - b[1]); }
});
cO.addEventListener('pointermove', e => {
  const o = pek.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; pek.set(e.pointerId, [e.clientX, e.clientY]);
  if (pek.size === 2) { const [a, b] = [...pek.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]); if (knip) zooma(knip / n); knip = n; if (ner) ner.l = 99; return; }
  if (ner) ner.l += Math.abs(dx) + Math.abs(dy);
  const gr = DEG / fok;
  if (sensor.pa) { if (!$('aKal').hidden) { sensor.kal += dx * gr; sensor.last = true; $('kAter').hidden = !sensor.abs; } return; }
  const cp = Math.max(.35, Math.cos(K.pitch * RAD)); K.yaw -= dx * gr / cp; K.pitch = clamp(K.pitch + dy * gr, -90, 55);
  const t = Math.max(8, e.timeStamp - (ner.sist || e.timeStamp - 16)) / 1000; ner.sist = e.timeStamp; vy = [vy[0] * .6 - dx * gr / cp / t * .4, vy[1] * .6 + dy * gr / t * .4];
});
const upp = e => {
  if (!pek.delete(e.pointerId)) return; if (pek.size) return; drar = false; knip = 0;
  if (ner && e.timeStamp - (ner.sist || 0) > 90) vy = [0, 0];
  if (ner && ner.l < 9 && e.type === 'pointerup' && lage === 'ut' && $('aKal').hidden) {
    let b = null, bd = 34; for (const o of synliga) { const d = Math.hypot(o.x - e.clientX, o.y - e.clientY); if (d < bd) { bd = d; b = o.p; } }
    if (b) { slutaLeta(); visaKort(b, sensor.pa); flygTill(b.dir, 800); } else if (fast) visaKort(null);
  }
  ner = null;
};
cO.addEventListener('pointerup', upp); cO.addEventListener('pointercancel', upp);
function zooma(f) { K.basFov = K.fovMal = clamp(K.fovMal * f, MINFOV, 105); }
cO.addEventListener('wheel', e => { e.preventDefault(); if (lage !== 'start') zooma(Math.exp(clamp(e.deltaY, -80, 80) * .0022)); }, { passive: false });
cO.addEventListener('keydown', e => {
  const s = K.fov * .7, k = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
  if (k && !sensor.pa) { vy = [k[0] || vy[0], k[1] || vy[1]]; fly = null; e.preventDefault(); } else if (e.key === '+') zooma(.85); else if (e.key === '-') zooma(1.18);
});

// ---------- Ark, meddelanden, sök ----------
const KRYSS = '<svg viewBox="0 0 16 16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>';
let oppnad = null, innan = null;
function oppna(id) { stang(); innan = document.activeElement; oppnad = id; $(id).hidden = false; const f = $(id).querySelector('.x,button'); if (f && id !== 'aSok') f.focus({ preventScroll: true }); if (id === 'aKal') $('botten').hidden = true; }
function stang() { if (!oppnad) return; const id = oppnad; $(id).hidden = true; oppnad = null; if (id === 'aKal' && lage === 'ut') $('botten').hidden = false; if (innan && innan.isConnected) innan.focus({ preventScroll: true }); if (id === 'aSpel' || id === 'aSlut') markeraLage(); }
document.querySelectorAll('.ark .x').forEach(b => { b.innerHTML = KRYSS; b.onclick = stang; });
document.querySelectorAll('.ark:not(.klar)').forEach(a => a.addEventListener('click', e => { if (e.target === a && a.id !== 'aByt') stang(); }));
addEventListener('keydown', e => { if (e.key === 'Escape' && oppnad !== 'aByt') { if (oppnad) stang(); else if (fokus) $('bStang').click(); } });
let brodT; function brod(s, ms = 3600) { const b = $('brod'); b.textContent = s; b.hidden = false; clearTimeout(brodT); brodT = setTimeout(() => b.hidden = true, ms); }

const IKON = { s: '<circle cx="9" cy="9" r="5"/>', b: '<path d="M9 2.5 16 15H2z"/>', h: '<rect x="3.6" y="3.6" width="10.8" height="10.8"/>', n: '<path d="M9 2l7 7-7 7-7-7z"/>', v: '<path d="M9 1.500C10.500 4.500 14.500 7.500 14.500 11.200a5.500 5.500 0 0 1-11 0C3.500 7.500 7.500 4.500 9 1.500z" fill="#8ed6f2"/>', hem: '<circle cx="9" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="2"/>' };
const platt = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let stader = null, sokHem = false;
const stadLadd = fetch('stader.json').then(r => r.json()).then(l => { stader = l.map(([namn, cc, lat, lon, tz, folk]) => ({ namn, cc, lat, lon, tz, folk, nyckel: platt(namn), sort: 'hem' })); raknaStader(); }).catch(() => stader = []);
function sokOppna(h) { sokHem = h; $('sokh').textContent = h ? 'Var står du?' : 'Hitta en plats'; $('sokf').value = ''; $('bGps').hidden = !h || !navigator.geolocation; $('sokf').placeholder = h ? 'Sök stad' : 'Sök bland platserna eller en stad'; oppna('aSok'); sokRita(); }
let rader = [];
function sokRita() {
  const s = platt($('sokf').value.trim()), l = stader || [];
  const traff = (n, land) => !s || n.startsWith(s) || n.includes(' ' + s) || platt(land).startsWith(s);
  if (sokHem) rader = (s ? l.filter(x => traff(x.nyckel, landnamn(x.cc))) : [...l.filter(x => x.cc === 'SE').slice(0, 12), ...l.filter(x => x.cc !== 'SE').slice(0, 40)]).slice(0, 60);
  else {
    rader = [...platser, ...fler].filter(p => traff(platt(p.namn), landnamn(p.cc))).sort((a, b) => a.yta - b.yta);
    if (s.length > 1) { rader = [...rader, ...stadP.filter(x => x.nyckel.startsWith(s) || x.nyckel.includes(' ' + s)).slice(0, 40)]; }
  }
  const ul = $('lista'); ul.textContent = '';
  rader.forEach((r, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), sv = document.createElement('span'), t = document.createElement('span'), n = document.createElement('b'), u = document.createElement('small'), a = document.createElement('small');
    sv.innerHTML = `<svg viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">${IKON[r.niva === 3 ? 'hem' : r.sort]}</svg>`; n.textContent = r.namn; u.textContent = landnamn(r.cc) || ({ n: 'Natur', v: 'Sjö' }[r.sort] || ''); a.textContent = sokHem ? '' : km(r.yta); a.className = 'num';
    t.append(n, u); b.append(sv, t, a); b.onclick = () => valj(rader[i]); li.append(b); ul.append(li);
  });
  if (!rader.length) { const li = document.createElement('li'); li.style.cssText = 'padding:18px 0;color:var(--mute)'; li.textContent = 'Ingen träff. Prova en större stad i närheten.'; ul.append(li); }
}
$('sokf').oninput = sokRita; $('bGps').onclick = () => { stang(); plats.fragad = true; hamtaPlats(true); };
function valj(r) {
  stang();
  if (sokHem) { hem = { namn: r.namn, cc: r.cc, lat: r.lat, lon: r.lon }; plats.vald = true; platsText(false); spara('hem', hem); visaKort(null); slutaLeta(); raknaPlatser(); brod(`Nu står du i ${r.namn}`); return; }
  leta(r);
}

// ---------- Lägen ----------
function borja() {
  if (lage !== 'start') return; lage = 'ut'; $('start').classList.add('ut'); setTimeout(() => $('start').hidden = true, 650);
  $('topp').hidden = $('botten').hidden = $('zoom').hidden = $('bLjud').hidden = false; K.fovMal = K.basFov; cO.focus({ preventScroll: true });
  try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch {}
}
$('bSensor').onclick = startaSensorer;
$('bDra').onclick = () => { platsVidStart(); borja(); const p = platser.find(p => p.namn === 'Mount Everest') || platser[0]; K.yaw = mod(K.yaw, 360); flygTill(p.dir, 1900); brod('Dra för att titta runt. Zooma in för fler platser.', 4600); };
$('hem0').onclick = $('bHem').onclick = () => sokOppna(true); $('bSok').onclick = () => sokOppna(false); $('bInfo').onclick = () => oppna('aInfo');
$('bStang').onclick = () => { avvisad = fokus; visaKort(null); }; $('bLetaSlut').onclick = slutaLeta;
$('mUt').onclick = () => {}; $('mSp').onclick = () => { $('mSp').setAttribute('aria-pressed', 'true'); $('mUt').setAttribute('aria-pressed', 'false'); visaBast(); oppna('aSpel'); };
const markeraLage = () => { $('mSp').setAttribute('aria-pressed', 'false'); $('mUt').setAttribute('aria-pressed', 'true'); };
$('bKomp').onclick = () => { visaKort(null); const u = dot(sol, H.u) > .03; $('kSol').disabled = !u; $('kSol').style.opacity = u ? 1 : .45; $('kSol').textContent = u ? 'Här är solen' : 'Solen är nere'; $('kAter').hidden = !(sensor.last && sensor.abs); oppna('aKal'); };
const stallIn = az => { sensor.kal -= vinkel180(az - blickAz()); sensor.last = true; brod('Kompassen är inställd'); stang(); };
$('kNorr').onclick = () => stallIn(0); $('kSol').onclick = () => { const s = tillEnu(sol); stallIn(Math.atan2(s[0], s[1]) * DEG); };
$('kKlar').onclick = stang; $('kAter').onclick = () => { sensor.last = false; sensor.kal = 0; sensor.offVikt = 0; $('kAter').hidden = true; brod('Mobilens kompass används igen'); };

// ---------- Musik ----------
// musik.mp3 tonar själv in och ut under 7 s. Två spelare överlappar varandra så att skarven inte hörs.
const TONA = 7, STYRKA = .8, musik = { pa: las('ljud', true), el: null, n: 0, id: 0 };
function musikKnapp() { $('bLjud').setAttribute('aria-pressed', musik.pa); $('bLjud').setAttribute('aria-label', musik.pa ? 'Stäng av musiken' : 'Sätt på musiken'); }
function musikVolym(mal, efter) { // iPhone bestämmer volymen själv, där slår den bara av och på
  clearInterval(musik.id);
  musik.id = setInterval(() => { let klart = true; for (const e of musik.el) { const d = mal - e.volume; if (Math.abs(d) > .04) { e.volume = clamp(e.volume + Math.sign(d) * .04, 0, 1); klart = false; } else e.volume = mal; } if (klart) { clearInterval(musik.id); efter && efter(); } }, 30);
}
function musikSpela() { // ska anropas direkt från ett tryck första gången
  if (!musik.pa) return;
  if (!musik.el) {
    musik.el = [0, 1].map(i => {
      const e = new Audio('musik.mp3'); e.preload = 'auto'; e.volume = 0;
      e.addEventListener('timeupdate', () => { if (musik.n === i && !e.paused && e.duration - e.currentTime < TONA) byt(); });
      e.addEventListener('ended', () => { if (musik.n === i) byt(); });
      return e;
    });
    const byt = () => { musik.n ^= 1; const e = musik.el[musik.n]; e.muted = false; e.currentTime = 0; e.play().catch(() => {}); };
    const b = musik.el[1]; b.muted = true; b.play().then(() => { b.pause(); b.currentTime = 0; b.muted = false; }).catch(() => {}); // lås upp för senare
  }
  musik.el[musik.n].play().catch(() => {}); musikVolym(STYRKA);
}
const musikPaus = () => musik.el && musik.el.forEach(e => e.pause());
$('bLjud').onclick = () => { musik.pa = !musik.pa; spara('ljud', musik.pa); musikKnapp(); if (musik.pa) musikSpela(); else if (musik.el) musikVolym(0, musikPaus); };
document.addEventListener('visibilitychange', () => { if (!musik.el) return; if (document.hidden) musikPaus(); else if (musik.pa) musikSpela(); });
$('bSensor').addEventListener('click', musikSpela, true); $('bDra').addEventListener('click', musikSpela, true); musikKnapp();

// ---------- Spelet ----------
let sp = null, spelare = las('spelare', 1);
const bastNyckel = () => visaStreck ? 'bast' : 'bastSvar';
function visaBast() { const b = las(bastNyckel(), 0); $('bastp').hidden = !b; $('bastp').textContent = `Ditt bästa ensam: ${tal(b)} av 5 000`; [...$('antal').children].forEach((k, i) => k.setAttribute('aria-pressed', i + 1 === spelare)); }
[...$('antal').children].forEach((k, i) => k.onclick = () => { spelare = i + 1; spara('spelare', spelare); visaBast(); });
visaStreck = las('streck', true); $('vx').setAttribute('aria-checked', visaStreck);
$('vx').onclick = () => { visaStreck = !visaStreck; spara('streck', visaStreck); $('vx').setAttribute('aria-checked', visaStreck); visaBast(); };
const poang = fel => Math.round(1000 * Math.exp(-Math.max(0, fel - 2) / 28));
function dra(n) { // blanda, och sprid ut frågorna över klotet
  const l = platser.filter(p => p.dip > 5).sort(() => Math.random() - .5), ut = [];
  for (const min of [30, 15, 0]) for (const p of l) if (ut.length < n && !ut.includes(p) && ut.slice(-3).every(o => mellan(o.dir, p.dir) > min)) ut.push(p);
  return ut;
}
function spela() {
  stang(); visaKort(null); slutaLeta(); const varv = spelare === 1 ? 5 : 3;
  sp = { varv, n: spelare, i: 0, fragor: dra(varv * spelare), svar: [] }; lage = 'spel';
  $('topp').hidden = $('botten').hidden = $('zoom').hidden = true; $('fraga').hidden = $('spelb').hidden = false; fraga();
}
function fraga() {
  const p = sp.fragor[sp.i], vem = sp.i % sp.n; bage = null; slor.rad = -1; slor.mal = 1; K.fovMal = 78; $('res').hidden = true; $('bLas').hidden = false; $('fPeka').hidden = $('fLand').hidden = false;
  $('fRunda').textContent = (sp.n > 1 ? `Spelare ${vem + 1}, ` : '') + `${sp.n > 1 ? 'fråga' : 'Fråga'} ${(sp.i / sp.n | 0) + 1} av ${sp.varv}`;
  $('fNamn').textContent = p.namn; $('fLand').textContent = landnamn(p.cc);
  if (!sensor.pa && sp.i === 0) flygTill([0, .85, -.52], 700);
  if (sp.n > 1) { $('spelb').hidden = true; $('byth').textContent = `Spelare ${vem + 1}, din tur`; $('bytp').textContent = 'Ta mobilen och tryck när du står stadigt.'; oppna('aByt'); }
}
$('bRedo').onclick = () => { stang(); $('spelb').hidden = false; };
function lasSvar() {
  if (slor.v < .5 && !lugn) return; const p = sp.fragor[sp.i], giss = K.F.slice(), fel = mellan(giss, p.dir), po = poang(fel), ut = utgang(giss);
  sp.svar.push({ p, fel, po, vem: sp.i % sp.n });
  const v = Math.acos(clamp(dot(giss, p.dir), -1, 1)), yta = ut && ecef(ut.lat, ut.lon), mq = ecef(p.lat, p.lon), vy2 = yta ? Math.acos(clamp(dot(yta, mq), -1, 1)) : 0;
  const slerp = (a, b, w, f) => { const s = Math.sin(w); return s < 1e-4 ? b : a.map((x, i) => (x * Math.sin((1 - f) * w) + b[i] * Math.sin(f * w)) / s); };
  bage = { p, giss, t0: performance.now() + 350, steg: f => { if (!yta) return norm(slerp(giss, p.dir, v, f)); const q = tillEnu(slerp(yta, mq, vy2, Math.max(0, f))); return norm([q[0], q[1], q[2] - 1]); } };
  slor.giss = giss; slor.rad = 0; slor.mal = 1; K.fovMal = 92;
  $('bLas').hidden = true; $('fPeka').hidden = $('fLand').hidden = true;
  $('rGrad').textContent = `${fel < 10 ? fel.toFixed(1).replace('.', ',') : Math.round(fel)}° fel`; $('rPo').textContent = `+${tal(po)} poäng`;
  let s; if (!ut) s = 'Du pekade över horisonten, rakt ut i rymden.';
  else { let b = null, bd = 1e9; for (const c of [...platser, ...fler, ...(stader || [])]) { const d = ytavst(c, ut); if (d < bd) { bd = d; b = c; } } const m = ytavst(ut, p); s = b.namn === p.namn ? `Så gott som mitt i prick, ${km(m)} från målet.` : bd > 1500 ? `Du kom ut långt från allt, ${km(m)} från målet.` : `Du kom ut ${bd < 80 ? 'vid' : km(bd) + ' från'} ${b.namn}, ${km(m)} från målet.`; }
  $('rText').textContent = s; $('bNasta').textContent = sp.i + 1 < sp.fragor.length ? 'Nästa' : 'Se resultatet'; $('res').hidden = false; $('bNasta').focus({ preventScroll: true });
  try { navigator.vibrate && navigator.vibrate(fel < 6 ? [20, 50, 20] : 25); } catch {}
  if (!sensor.pa) { const w = fel < 24 ? .5 : 1, runda = sp.i, m = norm(giss.map((x, i) => x * (1 - w) + p.dir[i] * w)); setTimeout(() => { if (bage && sp.i === runda) flygTill(norm([m[0], m[1], m[2] - .12]), 1300); }, lugn ? 0 : 350); }
}
$('bLas').onclick = lasSvar;
$('bNasta').onclick = () => { if (++sp.i < sp.fragor.length) fraga(); else slut(); };
function tillbaka() { lage = 'ut'; slor.mal = 0; slor.rad = -1; bage = null; K.fovMal = K.basFov; $('fraga').hidden = $('spelb').hidden = true; $('topp').hidden = $('botten').hidden = $('zoom').hidden = false; markeraLage(); }
$('bAvsluta').onclick = tillbaka;
let delText = '';
function slut() {
  const s = sp, tot = Array(s.n).fill(0); s.svar.forEach(x => tot[x.vem] += x.po); tillbaka();
  const max = s.varv * 1000, rad = (n, h, po, m) => { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'), i = document.createElement('i'), f = document.createElement('i'); a.textContent = n; b.textContent = h; f.style.width = po / m * 100 + '%'; i.append(f); d.append(a, b, i); $('varv').append(d); };
  $('varv').textContent = '';
  if (s.n === 1) {
    const t = tot[0], gammalt = las(bastNyckel(), 0); if (t > gammalt) spara(bastNyckel(), t);
    $('sluth').textContent = t >= 4500 ? 'Levande kompass' : t >= 3700 ? 'Världsvan' : t >= 2600 ? 'På god väg' : 'Vilse i manteln';
    $('sTot').textContent = tal(t); $('sUnder').textContent = t > gammalt && gammalt ? `av 5 000, nytt rekord (förut ${tal(gammalt)})` : `av 5 000 poäng`;
    s.svar.forEach(x => rad(x.p.namn, `${Math.round(x.fel)}° fel, ${tal(x.po)}`, x.po, 1000));
    delText = `Rakt igenom: ${tal(t)} av 5 000 poäng\n` + s.svar.map(x => `${x.p.namn}: ${Math.round(x.fel)}° fel`).join('\n') + '\nKan du peka bättre?';
  } else {
    const ord = tot.map((po, i) => ({ po, i })).sort((a, b) => b.po - a.po), delad = ord[0].po === ord[1].po;
    $('sluth').textContent = delad ? 'Oavgjort!' : `Spelare ${ord[0].i + 1} vinner`; $('sTot').textContent = tal(ord[0].po); $('sUnder').textContent = `av ${tal(max)} poäng`;
    ord.forEach(o => { const f = s.svar.filter(x => x.vem === o.i); rad(`Spelare ${o.i + 1}`, `snitt ${Math.round(f.reduce((a, x) => a + x.fel, 0) / f.length)}° fel, ${tal(o.po)}`, o.po, max); });
    delText = 'Rakt igenom, gissa riktningen\n' + ord.map((o, k) => `${k + 1}. Spelare ${o.i + 1}: ${tal(o.po)} poäng`).join('\n');
  }
  $('bKop').textContent = 'Kopiera resultatet'; oppna('aSlut');
}
$('bSpela').onclick = $('bIgen').onclick = spela;
$('bKop').onclick = async () => { try { await navigator.clipboard.writeText(delText); $('bKop').textContent = 'Kopierat'; } catch { $('bKop').textContent = 'Gick inte att kopiera här'; } };

// ---------- Start ----------
if (!hem || !isFinite(hem.lat)) {
  hem = { namn: 'Stockholm', cc: 'SE', lat: 59.33, lon: 18.07 }; let z = ''; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {}
  if (z && z !== 'Europe/Stockholm') stadLadd.then(() => { const n = platt(z.split('/').pop().replace(/_/g, ' ')), h = (stader || []).find(x => x.nyckel === n || platt(x.namn) === n); if (h && !las('hem', null) && !hem.gps) { hem = { namn: h.namn, cc: h.cc, lat: h.lat, lon: h.lon }; raknaPlatser(); } });
}
raknaPlatser(); storlek(); visaBast(); platsStart();
if (!matchMedia('(pointer:coarse)').matches) { $('bSensor').hidden = true; $('bDra').classList.remove('alt'); $('bDra').textContent = 'Titta runt'; const n = $('startnot'); n.textContent = 'Öppna sidan i mobilens webbläsare för att styra med kompass och gyro.'; n.hidden = false; }
try { if (sessionStorage.getItem('ri.igen')) { sessionStorage.removeItem('ri.igen'); $('bSensor').textContent = 'Klart, tryck för att starta'; } } catch {}
const felmed = s => { $('ladd').hidden = true; const n = $('startnot'); n.textContent = s; n.hidden = false; };
try { glStart(); ladda().catch(() => felmed('Satellitbilderna gick inte att ladda. Ladda om sidan för att försöka igen.')); } catch { felmed('Webbläsaren saknar WebGL 2, som behövs för att rita jorden. Prova en nyare webbläsare.'); }
if (document.fonts) document.fonts.load(`600 16px ${FONT}`).then(storlek).catch(() => {});
requestAnimationFrame(bild);
window.__ri = { // för felsökning och test
  K, sensor, mot, utgang, solRiktning, steg, slor, blickAz, get platser() { return platser; }, get synliga() { return synliga; }, get fokus() { return fokus; }, get sp() { return sp; }, get lage() { return lage; }, musik, H, satt(y, p) { K.yaw = y; K.pitch = p; fly = null; vy = [0, 0]; } };
}
