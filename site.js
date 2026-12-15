/* Michael Rawson — personal site. Plain files, no build step.
   Content lives in:  posts/ (journal), trips/ (trip write-ups), photos/ (standalone photos),
   writing/ (essays), data/music/ (Musicboard sync), and the log's Supabase (adventures, trips, trip photos). */
(function(){
const C = window.SITE_CONFIG;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const KINDS = {temple:"Temple & sacred site",backpacking:"Backpacking",highline:"Highline & rope swing",hike:"Hike",trailrun:"Trail run",bike:"Bike ride",mtb:"Mountain bike",ski:"Backcountry ski",climb:"Climbing & canyoneering",water:"Water & river",city:"City & culture",show:"Show & performance",offroad:"4x4",road:"Road trip",other:"Other"};
const MI = 1609.344, FT = 3.28084;
const fmtDate = (d, o={month:"short",day:"numeric",year:"numeric"}) => d ? new Date(d.length<=10 ? d+"T12:00" : d).toLocaleDateString(undefined,o) : "";
const ymd = d => (d||"").slice(0,10);

/* ---------- data loading (cached per visit) ---------- */
const cache = {};
const once = (k, fn) => cache[k] || (cache[k] = fn().catch(e => { delete cache[k]; throw e; }));
async function getJSON(url){ const r = await fetch(url, {cache:"no-cache"}); if (!r.ok) throw new Error(url+" "+r.status); return r.json(); }
async function getText(url){ const r = await fetch(url, {cache:"no-cache"}); if (!r.ok) throw new Error(url+" "+r.status); return r.text(); }
async function sb(table, query){
  const r = await fetch(`${C.supabaseUrl}/rest/v1/${table}?${query}`, {headers:{apikey:C.supabaseAnonKey, Authorization:"Bearer "+C.supabaseAnonKey}});
  if (!r.ok) throw new Error(table+" "+r.status); return r.json();
}
const photoUrl = p => p.url || `${C.supabaseUrl}/storage/v1/object/public/photos/${String(p.path).split("/").map(encodeURIComponent).join("/")}`;
function normEntry(e){
  return {...e, photos:Array.isArray(e.photos)?e.photos:[], stats:e.stats&&typeof e.stats==="object"?e.stats:{}, peaks:Array.isArray(e.peaks)?e.peaks:[],
    route:Array.isArray(e.route)?e.route.filter(p=>Array.isArray(p)&&isFinite(p[0])&&isFinite(p[1])):[], kind:KINDS[e.kind]?e.kind:"other", notes:String(e.notes||"").replace(/\[strava:\/\/[^\]]*\]/g,""), place:e.place||""};
}
const getLog = () => once("log", async () => {
  let entries, trips;
  try { [entries, trips] = await Promise.all([sb("entries","select=*&order=start_date.desc"), sb("trips","select=*")]); }
  catch { [entries, trips] = await Promise.all([getJSON(C.logBackup), getJSON(C.tripsBackup).catch(()=>[])]); }
  entries = entries.map(normEntry).sort((a,b)=>(b.start_date||"").localeCompare(a.start_date||""));
  return {entries, trips};
});
const getPosts = () => once("posts", async () => {
  const list = await getJSON("posts/index.json").catch(()=>[]);
  return list.filter(p=>!p.draft).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
});
const getTripNotes = () => once("tripnotes", () => getJSON("trips/index.json").catch(()=>({})));
const getPhotos = () => once("photos", () => getJSON("photos/index.json").catch(()=>[]));
const getWriting = () => once("writing", () => getJSON("writing/index.json").catch(()=>[]));
const getMusic = () => once("music", async () => {
  const [mb, rk, gn, cv] = await Promise.all(["musicboard","rankings","genres","covers"].map(n=>getJSON(`data/music/${n}.json`).catch(()=>null)));
  return {albums:(mb&&mb.albums||[]).filter(a=>a.kind==="album"), syncedAt:mb&&mb.syncedAt, rk, gn, cv};
});

/* ---------- trips: the log's grouped trips, plus anything with a write-up in trips/ ---------- */
async function getTrips(){
  const [{entries, trips}, notes] = await Promise.all([getLog(), getTripNotes()]);
  const byId = new Map();
  for (const t of trips) byId.set(t.id, {id:t.id, title:t.title, notes:t.notes||"", entries:[]});
  for (const [id, n] of Object.entries(notes)) byId.set(id, {...(byId.get(id)||{id, entries:[]}), ...n, notes:(byId.get(id)||{}).notes||""});
  for (const e of entries) if (e.trip_id && byId.has(e.trip_id)) byId.get(e.trip_id).entries.push(e);
  const list = [...byId.values()].map(t => {
    const es = t.entries.slice().sort((a,b)=>(a.start_date||"").localeCompare(b.start_date||""));
    const start = t.start || (es[0]&&es[0].start_date) || "", end = t.end || (es.length ? es.map(e=>e.end_date||e.start_date).sort().pop() : "");
    const photos = es.flatMap(e => e.photos.filter(p=>p.type!=="video").map(p => ({src:photoUrl(p), cap:p.name||e.title, place:e.place, date:e.start_date})));
    const meters = es.reduce((s,e)=>s+(+e.stats.meters||0),0), vert = es.reduce((s,e)=>s+(+e.stats.vertical_m||0),0);
    return {...t, entries:es, start, end, photos, meters, vert, peaks:es.flatMap(e=>e.peaks)};
  });
  return list.sort((a,b)=>(b.start||"").localeCompare(a.start||""));
}
function dateRange(a, b){
  if (!a) return "";
  if (!b || ymd(a)===ymd(b)) return fmtDate(a);
  const A = new Date(a+"T12:00"), B = new Date(b+"T12:00");
  if (A.getFullYear()===B.getFullYear()) return `${A.toLocaleDateString(undefined,{month:"short",day:"numeric"})} – ${fmtDate(b)}`;
  return `${fmtDate(a)} – ${fmtDate(b)}`;
}

/* ---------- route sketches (the GPS line, drawn from the log's route points) ---------- */
function sketch(routes, pts){
  const all = routes.flat().concat(pts||[]);
  if (!all.length) return "";
  const lat0 = all.reduce((s,p)=>s+p[0],0)/all.length, k = Math.cos(lat0*Math.PI/180);
  const xs = all.map(p=>p[1]*k), ys = all.map(p=>-p[0]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const span = Math.max(maxx-minx, maxy-miny) || 0.01, pad = span*0.08, S = span+pad*2;
  const ox = minx - pad - (span-(maxx-minx))/2, oy = miny - pad - (span-(maxy-miny))/2;
  const P = p => [((p[1]*k-ox)/S*100).toFixed(2), ((-p[0]-oy)/S*100).toFixed(2)];
  const paths = routes.filter(r=>r.length>1).map(r => `<path d="M${r.map(p=>P(p).join(" ")).join("L")}"/>`).join("");
  const dots = (pts||[]).map(p => { const [x,y]=P(p); return `<circle cx="${x}" cy="${y}" r="2.2"/>`; }).join("");
  return `<svg class="route" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${paths}${dots}</svg>`;
}
const entrySketch = e => sketch(e.route.length>1?[e.route]:[], e.route.length>1?[]:[[e.lat,e.lng]]);

/* ---------- lightbox ---------- */
let lbItems = [], lbI = 0;
function openLB(items, i){ lbItems = items; lbI = i; drawLB(); $("#lb").hidden = false; document.body.style.overflow = "hidden"; }
function drawLB(){ const it = lbItems[lbI]; if (!it) return; $("#lb img").src = it.src; $("#lb img").alt = it.cap||""; $("#lb figcaption").textContent = [it.cap, it.place, it.date&&fmtDate(it.date)].filter(Boolean).join(" · "); $("#lb .lbp").style.visibility = $("#lb .lbn").style.visibility = lbItems.length>1?"visible":"hidden"; }
function closeLB(){ $("#lb").hidden = true; document.body.style.overflow = ""; }
$("#lb").addEventListener("click", e => {
  if (e.target.closest(".lbp")) { lbI = (lbI-1+lbItems.length)%lbItems.length; drawLB(); return; }
  if (e.target.closest(".lbn")) { lbI = (lbI+1)%lbItems.length; drawLB(); return; }
  if (e.target.tagName !== "IMG") closeLB();
});
document.addEventListener("keydown", e => {
  if ($("#lb").hidden) { if (e.key==="Escape") closeSheet(); return; }
  if (e.key==="Escape") closeLB(); else if (e.key==="ArrowLeft") $("#lb .lbp").click(); else if (e.key==="ArrowRight") $("#lb .lbn").click();
});
// Any button.ph[data-i] inside a [data-gallery] opens that gallery; a lone .ph[data-full] opens by itself.
let galleries = {};
document.addEventListener("click", e => {
  const ph = e.target.closest(".ph, .plate"); if (!ph) return;
  const g = ph.closest("[data-gallery]");
  if (g && galleries[g.dataset.gallery] && ph.dataset.i != null) return openLB(galleries[g.dataset.gallery], +ph.dataset.i);
  const src = ph.dataset.full || ph.dataset.src || (ph.querySelector("img")||{}).src;
  if (src) openLB([{src, cap:(ph.closest("figure")?.querySelector("figcaption")?.textContent)||""}], 0);
});
function gallery(id, items, cls="grid"){
  galleries[id] = items;
  return `<div class="${cls}" data-gallery="${id}">${items.map((p,i)=>`<button class="ph" type="button" data-i="${i}" aria-label="${esc(p.cap||"Photo")}"><img src="${esc(p.thumb||p.src)}" alt="${esc(p.cap||"")}" loading="lazy">${p.cap?`<span class="cap">${esc(p.cap)}</span>`:""}</button>`).join("")}</div>`;
}

/* ---------- router ---------- */
const routes = {"":home, journal, trips:tripsPage, log:logPage, photos:photosPage, music:musicPage, writing:writingPage};
let token = 0;
async function route(){
  const parts = location.hash.replace(/^#\/?/,"").split("/").map(decodeURIComponent);
  const page = routes[parts[0]] ? parts[0] : "";
  document.querySelectorAll("#nav a").forEach(a => a.getAttribute("href")===`#/${page}` ? a.setAttribute("aria-current","page") : a.removeAttribute("aria-current"));
  if (page==="music" && parts[1]==="review" && $("#mbody") && M){ openReview(parts[2]); return; }
  closeSheet(true);
  const my = ++token, v = $("#view");
  galleries = {};
  try {
    const html = await routes[page](parts.slice(1));
    if (my !== token) return;
    v.innerHTML = html; window.scrollTo(0,0);
    afterRender[page] && afterRender[page](parts.slice(1));
  } catch (err) {
    if (my !== token) return;
    console.error(err);
    v.innerHTML = `<div class="empty"><h2>Couldn't load this page</h2><p>Check your connection and reload.</p></div>`;
  }
  document.title = (v.querySelector("h1")?.textContent && page ? v.querySelector("h1").textContent+" · " : "") + "Michael Rawson";
}
const afterRender = {};
// In-page anchors (essay footnotes, table of contents) scroll instead of changing the route.
document.addEventListener("click", e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const h = a.getAttribute("href"); if (h.startsWith("#/") || h==="#") return;
  const t = document.getElementById(h.slice(1)); if (t){ e.preventDefault(); t.scrollIntoView({behavior:"smooth", block:"start"}); }
});
window.addEventListener("hashchange", route);

/* ---------- home ---------- */
async function home(){
  const [log, posts, music, trips, photos] = await Promise.all([getLog().catch(()=>({entries:[]})), getPosts(), getMusic().catch(()=>({albums:[]})), getTrips().catch(()=>[]), getPhotos()]);
  const yr = String(new Date().getFullYear());
  const thisYear = log.entries.filter(e=>(e.start_date||"").startsWith(yr));
  const miles = thisYear.reduce((s,e)=>s+(+e.stats.meters||0),0)/MI;
  const recentPhotos = allPhotos(log.entries, photos).slice(0,12);
  const latestReviews = music.albums.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,5);
  return `<section class="hero"><h1>Michael<br>Rawson</h1><p>Adventures, trips, photographs, albums and writing, kept in one place.</p></section>
  <div class="tiles">
    <a class="tile" href="#/log"><b>${log.entries.length}</b><span class="label">Adventures logged</span></a>
    <a class="tile" href="#/log"><b>${Math.round(miles).toLocaleString()}</b><span class="label">Miles in ${yr}</span></a>
    <a class="tile" href="#/trips"><b>${trips.length}</b><span class="label">Trips</span></a>
    <a class="tile" href="#/music"><b>${music.albums.length}</b><span class="label">Albums reviewed</span></a>
  </div>
  ${posts.length?`<div class="sec"><h2 class="label">Journal</h2><a class="label" href="#/journal">All posts →</a></div><div class="rows">${posts.slice(0,4).map(postRow).join("")}</div>`:""}
  ${recentPhotos.length?`<div class="sec"><h2 class="label">Recent photographs</h2><a class="label" href="#/photos">All photos →</a></div>${gallery("home", recentPhotos, "grid strip")}`:""}
  <div class="two">
    <div><div class="sec"><h2 class="label">Lately outside</h2><a class="label" href="#/log">The log →</a></div><div class="rows">${log.entries.slice(0,6).map(entryRow).join("")}</div></div>
    <div><div class="sec"><h2 class="label">Lately listening</h2><a class="label" href="#/music">Music →</a></div><div class="rows">${latestReviews.map(a=>albumRow(a)).join("")}</div></div>
  </div>
  ${trips.length?`<div class="sec"><h2 class="label">Trips</h2><a class="label" href="#/trips">All trips →</a></div><div class="cards">${trips.slice(0,4).map(tripCard).join("")}</div>`:""}`;
}

/* ---------- journal ---------- */
function postRow(p){
  return `<a class="row" href="#/journal/${encodeURIComponent(p.slug)}"><span class="d">${esc(fmtDate(p.date))}</span><span><span class="t">${esc(p.title)}</span>${p.summary?`<span class="s">${esc(p.summary)}</span>`:""}</span><span class="x">${esc((p.tags||[]).join(" · "))}</span></a>`;
}
async function journal([slug]){
  const posts = await getPosts();
  if (slug){
    const p = posts.find(x=>x.slug===slug);
    if (!p) return `<div class="empty"><h2>Post not found</h2><p><a class="link" href="#/journal">Back to the journal</a></p></div>`;
    const {body} = frontMatter(await getText(`posts/${p.file||p.slug+".md"}`));
    const i = posts.indexOf(p), newer = posts[i-1], older = posts[i+1];
    return `<article class="read"><p class="kick">Journal</p><h1>${esc(p.title)}</h1><p class="meta"><span>${esc(fmtDate(p.date))}</span>${(p.tags||[]).map(t=>`<span>${esc(t)}</span>`).join("")}</p>
      ${md(body, "posts/")}
      <hr><p class="meta">${older?`<a class="link" href="#/journal/${encodeURIComponent(older.slug)}">← ${esc(older.title)}</a>`:""}<span style="flex:1"></span>${newer?`<a class="link" href="#/journal/${encodeURIComponent(newer.slug)}">${esc(newer.title)} →</a>`:""}</p></article>`;
  }
  const tags = [...new Set(posts.flatMap(p=>p.tags||[]))];
  return `<div class="phead"><h1>Journal</h1><p>Posts, notes, edits and whatever else is worth writing down.</p></div>
    ${tags.length?`<div class="chips label" id="tagchips"><button class="chip" type="button" data-tag="" aria-pressed="true">All<sup>${posts.length}</sup></button>${tags.map(t=>`<button class="chip" type="button" data-tag="${esc(t)}" aria-pressed="false">${esc(t)}<sup>${posts.filter(p=>(p.tags||[]).includes(t)).length}</sup></button>`).join("")}</div>`:""}
    ${posts.length?`<div class="rows" id="postlist">${posts.map(postRow).join("")}</div>`:`<div class="empty"><h2>Nothing posted yet</h2><p>The first post will show up here.</p></div>`}`;
}
afterRender.journal = () => {
  const chips = $("#tagchips"); if (!chips) return;
  chips.addEventListener("click", async e => {
    const b = e.target.closest("[data-tag]"); if (!b) return;
    chips.querySelectorAll(".chip").forEach(c=>c.setAttribute("aria-pressed", c===b));
    const posts = await getPosts(), t = b.dataset.tag;
    $("#postlist").innerHTML = posts.filter(p=>!t||(p.tags||[]).includes(t)).map(postRow).join("");
  });
};

/* ---------- trips ---------- */
function tripCard(t){
  const cover = t.cover || (t.photos[0]&&t.photos[0].src);
  const sk = sketch(t.entries.filter(e=>e.route.length>1).map(e=>e.route), t.entries.filter(e=>e.route.length<2).map(e=>[e.lat,e.lng]));
  return `<a class="card" href="#/trips/${encodeURIComponent(t.id)}"><span class="img"${cover?` style="background-image:url('${esc(cover)}')"`:""}>${cover?"":sk}</span>
    <span class="t">${esc(t.title)}</span><span class="s">${esc(dateRange(t.start,t.end))}${t.entries.length?` · ${t.entries.length} stop${t.entries.length===1?"":"s"}`:""}</span></a>`;
}
async function tripsPage([id]){
  const trips = await getTrips();
  if (!id) return `<div class="phead"><h1>Trips</h1><p>The bigger outings, each with its days, routes and photos. Every stop is also on the <a class="link" href="${esc(C.logUrl)}">adventure map</a>.</p></div>
    ${trips.length?`<div class="cards">${trips.map(tripCard).join("")}</div>`:`<div class="empty"><h2>No trips yet</h2></div>`}`;
  const t = trips.find(x=>x.id===id);
  if (!t) return `<div class="empty"><h2>Trip not found</h2><p><a class="link" href="#/trips">All trips</a></p></div>`;
  let story = "";
  if (t.file) story = md(frontMatter(await getText(`trips/${t.file}`)).body, "trips/");
  else if (t.notes) story = md(t.notes);
  const sk = sketch(t.entries.filter(e=>e.route.length>1).map(e=>e.route), t.entries.map(e=>[e.lat,e.lng]));
  const facts = [t.entries.length&&`${t.entries.length} stops`, t.meters&&`${(t.meters/MI).toFixed(1)} mi`, t.vert&&`${Math.round(t.vert*FT).toLocaleString()} ft up`, t.peaks.length&&`${t.peaks.length} summit${t.peaks.length===1?"":"s"}`].filter(Boolean);
  return `<div class="phead"><a class="back label" href="#/trips">← Trips</a><h1>${esc(t.title)}</h1><p>${esc(dateRange(t.start,t.end))}${facts.length?" · "+facts.join(" · "):""}</p></div>
    ${story?`<div class="read">${story}</div>`:""}
    ${sk?`<div style="max-width:420px;aspect-ratio:1;background:var(--tile);margin:28px 0 0;padding:14px">${sk}</div>`:""}
    ${t.photos.length?`<div class="sec"><h2 class="label">Photographs · ${t.photos.length}</h2></div>${gallery("trip", t.photos)}`:""}
    ${t.entries.length?`<div class="sec"><h2 class="label">Day by day</h2><a class="label" href="${esc(C.logUrl)}">Open the map ↗</a></div><div class="rows">${t.entries.map(e=>entryRow(e,true)).join("")}</div>`:""}`;
}

/* ---------- log ---------- */
function entryStats(e){
  const s = e.stats, out = [];
  if (+s.meters) out.push(`${(s.meters/MI).toFixed(1)} mi`);
  if (+s.vertical_m) out.push(`${Math.round(s.vertical_m*FT).toLocaleString()} ft`);
  return out.join(" · ");
}
function entryRow(e, withNotes){
  return `<a class="row" href="${esc(C.logUrl)}?e=${encodeURIComponent(e.id)}"><span class="d">${esc(fmtDate(e.start_date,{month:"short",day:"numeric",year:"2-digit"}))}</span>
    <span><span class="t">${esc(e.title)}</span><span class="s"><span class="k">${esc(KINDS[e.kind])}</span>${e.place?" · "+esc(e.place):""}</span>${withNotes&&e.notes?`<span class="s" style="color:var(--fg);margin-top:6px;max-width:70ch">${esc(e.notes)}</span>`:""}</span>
    <span class="x">${entryStats(e)}</span></a>`;
}
async function logPage(){
  const {entries} = await getLog();
  const years = [...new Set(entries.map(e=>(e.start_date||"").slice(0,4)).filter(Boolean))].sort().reverse();
  const tot = es => ({n:es.length, mi:es.reduce((s,e)=>s+(+e.stats.meters||0),0)/MI, ft:es.reduce((s,e)=>s+(+e.stats.vertical_m||0),0)*FT});
  const all = tot(entries), peaks = new Set(entries.flatMap(e=>e.peaks.map(p=>p.name))).size;
  const byKind = Object.entries(entries.reduce((m,e)=>(m[e.kind]=(m[e.kind]||0)+1,m),{})).sort((a,b)=>b[1]-a[1]);
  const byYear = years.map(y=>[y, tot(entries.filter(e=>e.start_date.startsWith(y)))]);
  const mxK = Math.max(1,...byKind.map(k=>k[1])), mxY = Math.max(1,...byYear.map(y=>y[1].mi));
  return `<div class="phead"><h1>The log</h1><p>Every hike, run, ride, ski tour and backpacking trip, pinned on a 3D map with routes and photos.</p><div><a class="cta solid label" href="${esc(C.logUrl)}">Open the map ↗</a></div></div>
    <div class="tiles"><div class="tile"><b>${all.n}</b><span class="label">Adventures</span></div><div class="tile"><b>${Math.round(all.mi).toLocaleString()}</b><span class="label">Miles</span></div>
    <div class="tile"><b>${Math.round(all.ft).toLocaleString()}</b><span class="label">Feet climbed</span></div><div class="tile"><b>${peaks}</b><span class="label">Summits</span></div></div>
    <div class="two"><div><div class="sec"><h2 class="label">By activity</h2></div><div class="bars">${byKind.map(([k,n])=>`<div class="bar2"><span>${esc(KINDS[k])}</span><span class="tr"><i style="width:${n/mxK*100}%"></i></span><span class="v">${n}</span></div>`).join("")}</div></div>
    <div><div class="sec"><h2 class="label">By year</h2></div><div class="bars">${byYear.map(([y,t])=>`<div class="bar2"><span class="mono">${y}</span><span class="tr"><i style="width:${t.mi/mxY*100}%"></i></span><span class="v">${Math.round(t.mi)} mi · ${t.n}</span></div>`).join("")}</div></div></div>
    <div class="sec"><h2 class="label">Everything</h2></div>
    <div class="chips label" id="kindchips"><button class="chip" type="button" data-k="" aria-pressed="true">All<sup>${entries.length}</sup></button>${byKind.map(([k,n])=>`<button class="chip" type="button" data-k="${k}" aria-pressed="false">${esc(KINDS[k])}<sup>${n}</sup></button>`).join("")}</div>
    <div class="rows" id="loglist">${entries.map(e=>entryRow(e)).join("")}</div>`;
}
afterRender.log = () => $("#kindchips").addEventListener("click", async e => {
  const b = e.target.closest("[data-k]"); if (!b) return;
  $("#kindchips").querySelectorAll(".chip").forEach(c=>c.setAttribute("aria-pressed", c===b));
  const {entries} = await getLog();
  $("#loglist").innerHTML = entries.filter(x=>!b.dataset.k||x.kind===b.dataset.k).map(x=>entryRow(x)).join("");
});

/* ---------- photos ---------- */
function allPhotos(entries, extra){
  const fromLog = entries.flatMap(e => e.photos.filter(p=>p.type!=="video").map(p => ({src:photoUrl(p), cap:p.name||e.title, place:e.place, date:e.start_date, trip:e.trip_id})));
  const own = (extra||[]).map(p => ({...p, src:/^https?:/.test(p.src)?p.src:"photos/"+p.src}));
  return own.concat(fromLog).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
}
async function photosPage(){
  const [{entries}, extra] = await Promise.all([getLog(), getPhotos()]);
  const ph = allPhotos(entries, extra);
  const years = [...new Set(ph.map(p=>(p.date||"").slice(0,4)).filter(Boolean))].sort().reverse();
  cache.photoList = ph;
  return `<div class="phead"><h1>Photographs</h1><p>${ph.length} photos from the trail, trips and everything in between.</p></div>
    <div class="chips label" id="yearchips"><button class="chip" type="button" data-y="" aria-pressed="true">All<sup>${ph.length}</sup></button>${years.map(y=>`<button class="chip" type="button" data-y="${y}" aria-pressed="false">${y}<sup>${ph.filter(p=>(p.date||"").startsWith(y)).length}</sup></button>`).join("")}</div>
    <div id="phgrid">${gallery("all", ph)}</div>`;
}
afterRender.photos = () => $("#yearchips").addEventListener("click", e => {
  const b = e.target.closest("[data-y]"); if (!b) return;
  $("#yearchips").querySelectorAll(".chip").forEach(c=>c.setAttribute("aria-pressed", c===b));
  $("#phgrid").innerHTML = gallery("all", cache.photoList.filter(p=>!b.dataset.y||(p.date||"").startsWith(b.dataset.y)));
});

/* ---------- music (copied from the Musicboard sync) ---------- */
const stars = r => { if (r==null||r==="") return ""; r=+r; return "★".repeat(Math.floor(r))+(r%1>=.5?"½":""); };
const fmtS = x => (+x).toFixed(Math.round(x*100)%10?2:1);
let M = null, mState = {tab:"reviews", q:"", sort:"date", shown:50, year:"all", genre:null, sub:"all"};
function cover(albumId, px){
  const c = M&&M.cv, i = c&&c.map[String(albumId)];
  if (i==null) return `<span class="cv" style="width:${px}px;height:${px}px" aria-hidden="true"></span>`;
  return `<span class="cv" aria-hidden="true" style="width:${px}px;height:${px}px;background-image:url(data/music/covers.jpg);background-size:${c.cols*px}px auto;background-position:-${(i%c.cols)*px}px -${Math.floor(i/c.cols)*px}px"></span>`;
}
function albumRow(a){
  return `<a class="row" href="#/music/review/${encodeURIComponent(a.id)}"><span class="d">${esc(fmtDate(a.date,{month:"short",day:"numeric",year:"2-digit"}))}</span><span><span class="t">${esc(a.title)}</span><span class="s">${esc(a.artist)}</span></span><span class="x stars">${stars(a.rating)}</span></a>`;
}
function scoreOf(id){ const r = M.rk && M.rk.reviews[id]; return r ? r.score : null; }
function rankedRows(){
  if (!M.rk) return [];
  const byId = new Map(M.albums.map(a=>[a.id,a]));
  return Object.entries(M.rk.reviews).map(([id,r])=>({...r, id, albumId:(byId.get(id)||{}).albumId}))
    .sort((a,b)=>(b.score-a.score)||(b.stars-a.stars)||a.album.toLowerCase().localeCompare(b.album.toLowerCase()));
}
const matchQ = h => !mState.q || mState.q.toLowerCase().split(/\s+/).every(w=>h.toLowerCase().includes(w));
function rankRow(x, sub){
  return `<a class="mrow${x.rank<=10?" top":""}" href="#/music/review/${encodeURIComponent(x.id)}"><span class="rk">${x.rank}</span>${cover(x.albumId,44)}
    <span><span class="t">${esc(x.album)}</span><span class="a">${esc([x.artist, x.year, sub].filter(Boolean).join(" · "))}</span></span>
    <span class="sc"><b>${fmtS(x.score)}</b><span class="stars">${stars(x.stars)}</span></span></a>`;
}
function musicBody(){
  const s = mState;
  if (s.tab==="reviews"){
    const list = M.albums.filter(a=>matchQ([a.title,a.artist,a.year,a.headline,a.review,(a.genres||[]).join(" ")].join(" ")))
      .sort((a,b)=> s.sort==="score" ? ((scoreOf(b.id)??-1)-(scoreOf(a.id)??-1)) : s.sort==="artist" ? a.artist.localeCompare(b.artist) : (b.date||"").localeCompare(a.date||""));
    return `<div class="tools label"><span>${list.length} review${list.length===1?"":"s"}</span><label>Sort <select id="msort">${[["date","Newest"],["score","Highest score"],["artist","Artist A–Z"]].map(([k,l])=>`<option value="${k}"${s.sort===k?" selected":""}>${l}</option>`).join("")}</select></label></div>
      <div class="rows">${list.slice(0,s.shown).map(a=>{const sc=scoreOf(a.id);return `<a class="mrow nr" href="#/music/review/${encodeURIComponent(a.id)}">${cover(a.albumId,56)}
        <span><span class="t">${esc(a.title)}</span><span class="a">${esc([a.artist,a.year,(a.genres||[]).slice(0,2).join(", ")].filter(Boolean).join(" · "))}</span>${a.headline?`<span class="hl">${esc(a.headline)}</span>`:""}</span>
        <span class="sc">${sc!=null?`<b>${fmtS(sc)}</b>`:""}<span class="stars">${stars(a.rating)}</span><span class="mono muted" style="font-size:11px">${esc(fmtDate(a.date,{month:"short",day:"numeric",year:"2-digit"}))}</span></span></a>`}).join("")}</div>
      ${list.length>s.shown?`<div class="more"><button class="label" type="button" id="mmore">Show more</button></div>`:""}`;
  }
  if (s.tab==="years"){
    const all = rankedRows(), counts = {}; all.forEach(r=>counts[r.year]=(counts[r.year]||0)+1);
    const years = Object.keys(counts).map(Number).sort((a,b)=>b-a);
    const pool = (s.year==="all"?all:all.filter(r=>r.year===s.year)).map((x,i)=>({...x,rank:i+1}));
    return `<div class="chips label"><button class="chip" type="button" data-my="all" aria-pressed="${s.year==="all"}">All time<sup>${all.length}</sup></button>${years.map(y=>`<button class="chip" type="button" data-my="${y}" aria-pressed="${s.year===y}">${y}<sup>${counts[y]}</sup></button>`).join("")}</div>
      <p class="note" style="margin:6px 0">Ranked by the /10 score in each review, grouped by original release year.</p>
      <div class="rows">${pool.filter(x=>matchQ([x.album,x.artist,x.year].join(" "))).map(x=>rankRow(x)).join("")}</div>`;
  }
  if (s.tab==="genres"){
    if (!M.gn) return `<p class="note pad">Genres aren't available yet.</p>`;
    const rows = rankedRows(), byG = {};
    for (const r of rows) for (const [g,sub] of (M.gn.reviews[r.id]||[])) (byG[g]=byG[g]||[]).push({...r,sub});
    const order = M.gn.order.filter(g=>byG[g]); if (!s.genre||!byG[s.genre]) s.genre = order[0];
    const subs = (M.gn.subs[s.genre]||[]).filter(x=>byG[s.genre].some(r=>r.sub===x)); if (s.sub!=="all"&&!subs.includes(s.sub)) s.sub="all";
    const pool = (s.sub==="all"?byG[s.genre]:byG[s.genre].filter(r=>r.sub===s.sub)).map((x,i)=>({...x,rank:i+1}));
    return `<div class="chips label">${order.map(g=>`<button class="chip" type="button" data-mg="${esc(g)}" aria-pressed="${g===s.genre}">${esc(g)}<sup>${byG[g].length}</sup></button>`).join("")}</div>
      ${subs.length?`<div class="chips label" style="padding-top:0"><button class="chip" type="button" data-ms="all" aria-pressed="${s.sub==="all"}">All<sup>${byG[s.genre].length}</sup></button>${subs.map(x=>`<button class="chip" type="button" data-ms="${esc(x)}" aria-pressed="${s.sub===x}">${esc(x)}<sup>${byG[s.genre].filter(r=>r.sub===x).length}</sup></button>`).join("")}</div>`:""}
      <div class="rows">${pool.filter(x=>matchQ([x.album,x.artist,x.year,x.sub].join(" "))).map(x=>rankRow(x, s.sub==="all"?x.sub:null)).join("")}</div>`;
  }
  // numbers
  const rated = M.albums.filter(a=>a.rating!=null), rs = rated.map(a=>+a.rating), avg = rs.reduce((a,b)=>a+b,0)/(rs.length||1);
  const sc = rankedRows(), avgS = sc.reduce((a,r)=>a+r.score,0)/(sc.length||1);
  const steps = [.5,1,1.5,2,2.5,3,3.5,4,4.5,5], dist = steps.map(x=>rs.filter(r=>r===x).length), dm = Math.max(1,...dist);
  const art = Object.entries(rated.reduce((m,a)=>(m[a.artist]=(m[a.artist]||0)+1,m),{})).sort((a,b)=>b[1]-a[1]).slice(0,10), am = Math.max(1,...art.map(a=>a[1]));
  const dec = {}; sc.forEach(r=>{const d=Math.floor(r.year/10)*10+"s";(dec[d]=dec[d]||[]).push(r.score)});
  const decs = Object.entries(dec).sort().map(([d,v])=>[d,v.reduce((a,b)=>a+b,0)/v.length,v.length]);
  return `<div class="tiles"><div class="tile"><b>${M.albums.length}</b><span class="label">Albums reviewed</span></div><div class="tile"><b>${fmtS(avgS)}</b><span class="label">Average score /10</span></div>
    <div class="tile"><b>${avg.toFixed(2)}</b><span class="label">Average stars</span></div><div class="tile"><b>${new Set(M.albums.map(a=>a.artist)).size}</b><span class="label">Artists</span></div></div>
    <div class="two"><div><div class="sec"><h2 class="label">Star ratings</h2></div><div class="bars">${steps.slice().reverse().map(x=>{const n=dist[steps.indexOf(x)];return `<div class="bar2"><span class="stars">${stars(x)}</span><span class="tr"><i style="width:${n/dm*100}%"></i></span><span class="v">${n}</span></div>`}).join("")}</div></div>
    <div><div class="sec"><h2 class="label">Most reviewed artists</h2></div><div class="bars">${art.map(([a,n])=>`<div class="bar2"><span>${esc(a)}</span><span class="tr"><i style="width:${n/am*100}%"></i></span><span class="v">${n}</span></div>`).join("")}</div>
    <div class="sec"><h2 class="label">Average score by release decade</h2></div><div class="bars">${decs.map(([d,v,n])=>`<div class="bar2"><span class="mono">${d}</span><span class="tr"><i style="width:${v*10}%"></i></span><span class="v">${fmtS(v)} · ${n}</span></div>`).join("")}</div></div></div>`;
}
async function musicPage([sub, id]){
  M = await getMusic();
  if (sub==="review" && id) setTimeout(()=>openReview(id), 0);
  const T = {reviews:"Reviews", years:"Ranked by year", genres:"By genre", numbers:"Numbers"};
  return `<div class="phead"><h1>Music</h1><p>Every album I've reviewed on <a class="link" href="https://musicboard.app/${esc(C.musicboardUser)}" target="_blank" rel="noopener">Musicboard</a>, with a score out of 10.${M.syncedAt?` Last synced ${esc(fmtDate(M.syncedAt))}.`:""}</p></div>
    <div class="tools label" style="border-bottom:1px solid var(--line);padding-top:0"><span class="chips" style="padding:0" id="mtabs">${Object.entries(T).map(([k,l])=>`<button class="chip" type="button" data-mt="${k}" aria-pressed="${mState.tab===k}">${l}</button>`).join("")}</span>
      <input id="mq" type="search" placeholder="Search albums and artists" aria-label="Search albums and artists" value="${esc(mState.q)}"></div>
    <div id="mbody">${musicBody()}</div>`;
}
const redrawMusic = () => { $("#mbody").innerHTML = musicBody(); document.querySelectorAll("#mtabs .chip").forEach(c=>c.setAttribute("aria-pressed", c.dataset.mt===mState.tab)); };
afterRender.music = () => {
  let qt; $("#mq").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(()=>{ mState.q = e.target.value.trim(); mState.shown = 50; if (mState.tab==="numbers") mState.tab="reviews"; redrawMusic(); }, 150); });
  $("#view").addEventListener("change", e => { if (e.target.id==="msort"){ mState.sort = e.target.value; mState.shown = 50; redrawMusic(); } });
};
document.addEventListener("click", e => {
  const t = e.target.closest("[data-mt],[data-my],[data-mg],[data-ms],#mmore"); if (!t || !M) return;
  if (t.dataset.mt) mState.tab = t.dataset.mt;
  else if (t.dataset.my) mState.year = t.dataset.my==="all" ? "all" : +t.dataset.my;
  else if (t.dataset.mg){ mState.genre = t.dataset.mg; mState.sub = "all"; }
  else if (t.dataset.ms) mState.sub = t.dataset.ms;
  else mState.shown += 50;
  redrawMusic();
});
function openReview(id){
  const a = M.albums.find(x=>x.id===id); if (!a) return;
  const sc = scoreOf(id);
  const root = document.createElement("div"); root.id = "sheet";
  root.innerHTML = `<div class="scrim" data-close></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(a.title)}"><button class="x" type="button" data-close aria-label="Close">×</button>
    ${cover(a.albumId,140)}<h2>${esc(a.title)}</h2><p class="note">${esc([a.artist,a.year,(a.genres||[]).join(", ")].filter(Boolean).join(" · "))}</p>
    <p class="note"><span class="stars">${stars(a.rating)}</span>${sc!=null?` · <b class="mono" style="color:var(--fg)">${fmtS(sc)}/10</b>`:""}${a.date?` · ${esc(fmtDate(a.date))}`:""}</p>
    ${a.headline?`<p style="margin:0;font-weight:600">${esc(a.headline)}</p>`:""}${a.review?`<div class="full">${esc(a.review)}</div>`:""}
    ${a.url?`<a class="link label" href="${esc(a.url)}" target="_blank" rel="noopener">Read on Musicboard ↗</a>`:""}</div>`;
  closeSheet(); document.body.appendChild(root); root.querySelector(".x").focus();
}
function closeSheet(quiet){ const s = $("#sheet"); if (!s) return; s.remove(); if (!quiet && location.hash.includes("/review/")) history.replaceState(null,"","#/music"); }
document.addEventListener("click", e => { if (e.target.closest("[data-close]")) closeSheet(); });

/* ---------- writing ---------- */
async function writingPage([id]){
  const list = await getWriting();
  if (!id) return `<div class="phead"><h1>Writing</h1><p>Essays and papers.</p></div>
    <div class="rows">${list.map(w=>`<a class="row" href="#/writing/${encodeURIComponent(w.id)}"><span class="d">${esc(w.kind||"")}</span><span><span class="t">${esc(w.title)}</span><span class="s">${esc(w.desc||"")}</span></span><span class="x"></span></a>`).join("")}</div>`;
  const w = list.find(x=>x.id===id);
  if (!w) return `<div class="empty"><h2>Not found</h2><p><a class="link" href="#/writing">All writing</a></p></div>`;
  const html = await getText(`writing/${w.file||w.id+".html"}`);
  return `<div class="phead" style="padding-bottom:0"><a class="back label" href="#/writing">← Writing</a></div><article class="read essay">${html}</article>`;
}

route();
})();
