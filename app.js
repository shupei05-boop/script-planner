{
const $ = i => document.getElementById(i);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const LS = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const split = s => String(s || "").split(/[、,，;；\n]+(?![^（(]*[）)])/).map(x => x.replace(/^[-•·\s]+/, "").trim()).filter(Boolean);
const lines = s => String(s || "").split(/[;；\n]+/).map(x => x.replace(/^[-•·\s]+/, "").trim()).filter(Boolean);

/* ---------- 資料：雲端（db）或這台瀏覽器 ---------- */
let all = [], p = null, tab = "write", db = null, assets = null, dl = null, ready = false;
let dirty = {}, timer = 0, chain = Promise.resolve(), hotState = null;
const newCut = o => ({ id: uid(), sec: "", shot: "", line: "", broll: "", snd: "", note: "", scene: "", who: "", prop: "", img: "", size: "", move: "", part: "", ...o });
const newPart = o => ({ id: uid(), name: "", head: "", who: "", len: "", point: "", cover: "", copy: "", pin: "", ...o });
const newProject = o => ({ title: "", cuts: [newCut()], crew: [], flow: [], gear: [], got: [], parts: [], asks: [], cast: [], createdAt: Date.now(), updatedAt: Date.now(), ...o });
const fill = d => ({ ...d, title: d.title || "", cuts: Array.isArray(d.cuts) ? d.cuts : [], crew: d.crew || [], flow: d.flow || [], gear: d.gear || [], got: d.got || [], parts: d.parts || [], asks: d.asks || [], cast: d.cast || [], fields: Array.isArray(d.fields) ? d.fields : null });
/* 沒有雲端時存在這台裝置的瀏覽器（IndexedDB，放得下圖片） */
const box = () => new Promise((ok, no) => { const r = indexedDB.open("scriptdesk", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const boxDo = async (mode, fn) => { const d = await box(); try { return await new Promise((ok, no) => { const t = d.transaction("kv", mode), q = fn(t.objectStore("kv")); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
const localLoad = async () => { try { const v = await boxDo("readonly", s => s.get("projects")); if (v) return v; } catch (e) { console.error(e); } return LS.get("scriptdesk") || []; };
const localSave = () => write(() => boxDo("readwrite", s => s.put(clone(all), "projects")));

async function create(o) {
  const id = "p" + uid(), d = newProject(o); d.fields = fieldsOf(d, LS.get("scriptdesk-fields") || BASE);
  raw.set(id, clone(d)); all.unshift({ id, ...d });
  open(id);
  if (db) write(() => db.doc("projects/" + id).set(d)); else localSave();
  return id;
}
function write(fn) {
  $("stat").textContent = "儲存中…";
  chain = chain.then(fn).then(() => { if (!Object.keys(dirty).length) $("stat").textContent = "已儲存"; },
    e => { console.error(e); $("stat").textContent = "沒有存到"; toast(db ? "這次修改沒有存到雲端。請確認網路，或你是否有編輯權限。" : "這次修改沒有存到。可能是無痕視窗或空間滿了，請先匯出備份。"); });
  return chain;
}
function touch(...keys) {
  keys.forEach(k => dirty[k] = 1);
  p.updatedAt = Date.now();
  $("stat").textContent = "儲存中…";
  clearTimeout(timer); timer = setTimeout(flush, 600);
}
function flush() {
  clearTimeout(timer);
  const ks = Object.keys(dirty);
  if (!p || !ks.length) return chain;
  dirty = {};
  if (db) {
    const id = p.id, patch = delta(p, baseOf(id));
    if (!Object.keys(patch).length) return write(async () => {});
    patch.updatedAt = p.updatedAt; const f = { id, patch }; fly.push(f);
    return write(() => db.doc("projects/" + id).update(patch).then(() => landed(f), e => { fly = fly.filter(x => x !== f); throw e; }));
  }
  return localSave();
}
addEventListener("visibilitychange", () => document.hidden && flush());
addEventListener("pagehide", flush);

/* ---------- 兩個人一起改：每一格各自存 ----------
   文件裡的陣列是底稿，m 只記改過的格子：m.cuts[id][欄位]。雲端更新時會逐層合併，所以兩個人改不同格不會互蓋。
   _o 是排序，_x 是已刪除。raw 是雲端最新內容，fly 是送出但還沒在雲端看到的修改。 */
const raw = new Map(), seenAt = new Map(); let fly = [];
const LISTS = ["cuts", "parts", "crew", "flow", "gear", "asks", "cast"], SETS = ["got", "fields"];
const isO = v => !!v && typeof v === "object" && !Array.isArray(v);
const canon = v => JSON.stringify(v ?? "", (k, x) => isO(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x), eq = (a, b) => canon(a) === canon(b);
const deep = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isO(b[k]) && isO(o[k]) ? deep(o[k], b[k]) : b[k]; return o; };
const inside = (a, b) => Object.keys(b).every(k => k === "updatedAt" || (isO(b[k]) ? isO(a?.[k]) && inside(a[k], b[k]) : eq(a?.[k], b[k])));
const baseOf = id => fly.reduce((a, f) => f.id === id ? deep(a, f.patch) : a, raw.get(id) || {});
const byOrd = (a, b) => a.o - b.o || (a.it.id < b.it.id ? -1 : a.it.id > b.it.id ? 1 : 0);
function items(d, k) {
  const m = { ...d.m?.[k] }, out = [], add = (x, o) => { const { _o, _x, ...it } = x; if (!_x) out.push({ o: _o ?? o, it }); };
  (Array.isArray(d[k]) ? d[k] : []).forEach((x, i) => { const id = x.id || "i" + i; add({ ...x, id, ...m[id] }, i); delete m[id]; });
  Object.values(m).forEach(x => x.id && add(x, 1e6));
  return out.sort(byOrd);
}
function decode(d) {
  const { m, ...r } = d, x = fill(r);
  LISTS.forEach(k => x[k] = items(d, k).map(a => a.it));
  SETS.forEach(k => { if (Array.isArray(x[k]) && m?.[k]) x[k] = [...new Set([...x[k], ...Object.keys(m[k])])].filter(q => m[k][q] !== false); });
  return clone(x);
}
/* 排序：盡量不動原本的順序值，只給新的或搬動過的插一個中間值 */
function orders(ids, has) {
  const known = ids.map((id, i) => ({ i, a: has.get(id) })).filter(x => x.a), best = known.map(() => 1), prev = known.map(() => -1);
  known.forEach((x, n) => { for (let j = 0; j < n; j++) if (byOrd(known[j].a, x.a) < 0 && best[j] + 1 > best[n]) { best[n] = best[j] + 1; prev[n] = j; } });
  const res = ids.map(() => null); for (let n = best.indexOf(Math.max(...best)); n >= 0 && known.length; n = prev[n]) res[known[n].i] = known[n].a.o;
  const kept = res.slice();
  for (let i = 0; i < res.length; i++) if (res[i] === null) {
    let e = i; while (e < res.length && res[e] === null) e++;
    const lo = i ? res[i - 1] : null, hi = e < res.length ? res[e] : null, n = e - i;
    if (lo !== null && hi !== null && hi - lo < 1e-7) return ids.map((_, q) => q);
    for (let q = 0; q < n; q++) res[i + q] = lo === null ? (hi === null ? q : hi - n + q) : hi === null ? lo + 1 + q : lo + (hi - lo) * (q + 1) / (n + 1);
    i = e;
  }
  return res.map((o, i) => kept[i] === null ? o : has.get(ids[i]).o);
}
/* x 和雲端內容 d 差在哪，只列出不同的格子 */
function delta(x, d) {
  const was = decode(d), out = {}, m = {};
  for (const k in x) if (!["id", "m", "updatedAt", "createdAt", ...LISTS, ...SETS].includes(k) && !eq(x[k], was[k])) out[k] = x[k] ?? "";
  SETS.forEach(k => { const a = x[k], b = was[k]; if (!Array.isArray(a)) return; if (!Array.isArray(b)) return out[k] = a;
    const c = {}; a.forEach(q => b.includes(q) || (c[q] = true)); b.forEach(q => a.includes(q) || (c[q] = false)); if (Object.keys(c).length) m[k] = c; });
  LISTS.forEach(k => {
    const has = new Map(items(d, k).map(a => [a.it.id, a])), ids = x[k].map(a => a.id), ord = orders(ids, has), c = {};
    has.forEach((_, id) => ids.includes(id) || (c[id] = { _x: true }));
    x[k].forEach((it, i) => { const a = has.get(it.id), e = a ? {} : { ...it, _x: false };
      if (a) for (const q of new Set([...Object.keys(it), ...Object.keys(a.it)])) if (!eq(it[q], a.it[q])) e[q] = it[q] ?? "";
      if (!a || a.o !== ord[i]) e._o = ord[i];
      if (Object.keys(e).length) c[it.id] = e; });
    if (Object.keys(c).length) m[k] = c;
  });
  if (Object.keys(m).length) out.m = m;
  return clone(out);
}
/* 雲端有新內容：把還沒存的修改疊上去，放回正在編輯的 p；回傳畫面需不需要更新 */
function absorb(id, n, keep) {
  const mine = delta(p, baseOf(id)), bare = () => canon({ ...p, updatedAt: 0 }), seen = bare();
  if (n) raw.set(id, n); fly = fly.filter(keep);
  const q = decode(deep(baseOf(id), mine));
  LISTS.forEach(k => { const old = new Map(p[k].map(x => [x.id, x])); q[k] = q[k].map(x => { const o = old.get(x.id); if (!o) return x; for (const f in o) if (!(f in x)) delete o[f]; return Object.assign(o, x); }); });
  for (const k in p) if (!(k in q) && k !== "id") delete p[k];
  Object.assign(p, q, { id });
  return bare() !== seen;
}
const fresh = (id, n) => f => f.id !== id || !(inside(n, f.patch) || (f.done && Date.now() - f.done > 2500));
/* 存好幾秒後，以雲端看到的為準（兩個人改同一格時，後存的贏） */
function landed(f) {
  f.done = Date.now();
  setTimeout(() => { if (!fly.includes(f) || !(seenAt.get(f.id) >= f.done)) return; const keep = a => a !== f; if (p?.id === f.id) { if (absorb(f.id, null, keep)) refresh(); } else fly = fly.filter(keep); }, 3000);
}
/* 復原：只退回自己剛才那一步，對方這段時間改的會留著。before 是動作前的整份，要在動作做完後呼叫 */
function undoer(before) {
  const after = clone(p), was = clone(before), pid = p.id; for (const k in after) if (!(k in was)) was[k] = "";
  return () => { if (p?.id !== pid) return; const q = decode(deep(clone(p), delta(was, after))); for (const k in q) if (k !== "id" && !eq(p[k], q[k])) { p[k] = q[k]; touch(k); } draw(); };
}
/* 更新畫面但不打斷打字：格子數沒變就原地換字，注音選字時先等一下 */
let composing = false, waiting = false;
addEventListener("compositionstart", () => composing = true, true);
addEventListener("compositionend", () => { composing = false; if (waiting) setTimeout(refresh, 0); }, true);
function refresh() {
  if (!p) return; if (composing) { waiting = true; return; } waiting = false;
  const el = document.activeElement, id = el?.id, at = el?.selectionStart, y = scrollY;
  if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && $("edit").contains(el) && inPlace(el)) return;
  draw(); if (scrollY !== y) scrollTo(0, y);
  if (id && $(id) && $(id) !== document.activeElement) { $(id).focus({ preventScroll: true }); try { $(id).setSelectionRange(at, at); } catch {} }
}
function inPlace(el) {
  const same = (sel, attr, ids) => [...document.querySelectorAll(sel)].map(e => e.dataset[attr]).join() === ids.join();
  if (tab === "read" || tab === "sum") return false;
  if (tab === "write") {
    if (!same("#cuts .cut", "id", groups(p).flatMap(g => g.idx.map(i => p.cuts[i].id))) || !same("#cuts .part", "part", p.parts.map(a => a.id))) return false;
    if (p.cuts.some(c => { const im = document.querySelector(`.cut[data-id="${c.id}"] .pic img`); return (im?.getAttribute("src") || "") !== (c.img ? src(c.img) : ""); })) return false;
  }
  if (tab === "plan" && !same("#s-cast .ed", "id", p.cast.map(x => x.id))) return false;
  const put = (e, v) => { if (e.value === v) return; if (e === el && e.tagName !== "SELECT") { const at = Math.min(e.selectionStart ?? 0, v.length); e.value = v; try { e.setSelectionRange(at, at); } catch {} return; } if (e.tagName === "SELECT" && e.dataset.c) { const k = e.dataset.c; e.outerHTML = ddHTML(p.cuts.find(c => c.id === e.closest(".cut").dataset.id), k, k === "size" ? "景別" : "運鏡", k === "size" ? SIZE : MOVE); } else { e.value = v; if (e.tagName === "TEXTAREA" && !CSS.supports("field-sizing", "content")) fit(e); } };
  document.querySelectorAll("[data-k]").forEach(e => put(e, p[e.dataset.k] || ""));
  if (tab === "write") {
    document.querySelectorAll("#cuts [data-c]").forEach(e => put(e, p.cuts.find(c => c.id === e.closest(".cut").dataset.id)[e.dataset.c] || ""));
    document.querySelectorAll("#cuts [data-pf]").forEach(e => put(e, p.parts.find(a => a.id === e.closest(".part").dataset.part)[e.dataset.pf] || ""));
    drawTime();
  } else {
    const on = fieldsOf(p); KEYS.forEach(k => $("pick-" + k).checked = on.includes(k));
    document.querySelectorAll("#plan [data-f]").forEach(e => e.hidden = !on.includes(e.dataset.f)); document.querySelectorAll("#plan [data-g]").forEach(e => e.hidden = !e.querySelector("[data-f]:not([hidden])"));
    $("castsec").hidden = !on.includes("cast"); $("pickn").textContent = `已選 ${on.length} 項`;
    document.querySelectorAll("#s-cast [data-l]").forEach(e => put(e, p.cast.find(x => x.id === e.closest(".ed").dataset.id)[e.dataset.f] || ""));
  }
  return true;
}

/* ---------- 時間 ---------- */
const guess = c => { const t = String(c.line || "").replace(/^[^\s：:]{1,6}[：:]/gm, "").replace(/[（(][^）)]*[）)]/g, ""); const zh = (t.match(/[\u3400-\u9fff]/g) || []).length, en = (t.match(/[A-Za-z0-9.]+/g) || []).length; return zh || en ? Math.max(1, Math.round(zh / 4.5 + en / 2.5)) : 0; };
const secOf = c => { const n = parseFloat(c.sec); return n > 0 ? n : guess(c); };
const mmss = s => { s = Math.round(s); return s < 60 ? s + " 秒" : Math.floor(s / 60) + " 分 " + String(s % 60).padStart(2, "0") + " 秒"; };

/* ---------- 企劃欄位：畫面、閱讀、PDF 共用 ---------- */
const PLAN = [
  ["plan", "內容", [["brief", "企劃目的", "為什麼拍這支片，希望觀眾看完做什麼"], ["outline", "大綱", "用幾句話說完整支片"], ["msg", "核心訊息", "觀眾只記得一句話，會是哪一句"], ["aud", "目標觀眾", "年齡、身分、在意什麼、在哪裡看到"], ["hook", "開頭三秒", "用什麼畫面或哪句話留住人"], ["body", "中段安排", "段落順序、轉折、重點放哪裡"], ["cta", "結尾", "最後的畫面，要觀眾留言、購買還是預約"]]],
  ["style", "風格", [["tone", "調性", "例如 溫暖、幽默、安靜"], ["look", "視覺", "色調、光線、構圖"], ["voice", "旁白口吻", "誰在說話、第幾人稱、語速"], ["music", "音樂、音效", "曲風、節奏、要保留的現場聲"], ["caption", "字幕、字卡", "字體、位置、哪些字要放大"], ["ref", "參考影片", "貼連結，寫下要參考哪個部分"]]],
  ["brand", "品牌要求", [["product", "產品、服務", "名稱、規格、這次主推哪一項"], ["must", "必講重點", "一定要說到的賣點，一行一個"], ["mshot", "必拍畫面", "Logo、包裝、門面、使用過程"], ["avoid", "不能說、不能拍", "禁用詞、競品、不能入鏡的地方"], ["promo", "優惠活動", "內容、期限、折扣碼"], ["legal", "警語、法規", "廣告字號、療效用語、合作揭露"], ["hash", "標記、Hashtag", "要標記的帳號和標籤"]]],
  ["deliver", "交付", [["contact", "客戶窗口", "姓名、聯絡方式"], ["spec", "交付內容", "支數、秒數版本、解析度、有無字幕版"], ["rough", "初剪日", "", "date"], ["rev", "修改次數", "例如 兩次"], ["pub", "上片日", "", "date"], ["lic", "授權範圍", "平台、期間、能不能投廣告、能不能二次剪輯"]]]];
const SIZE = { 景別: ["大遠景", "遠景", "全景", "中遠景", "中景", "中近景", "近景", "特寫", "大特寫", "微距"], 視角: ["主觀視角", "過肩", "雙人", "平視", "俯拍", "仰拍", "正上方俯拍", "低角度", "空景"] };
const MOVE = { 運鏡: ["固定", "手持", "推近", "拉遠", "左右搖", "上下搖", "橫移", "跟拍", "環繞", "升降", "變焦", "甩鏡"], 拍法: ["穩定器", "滑軌", "空拍", "慢動作", "縮時", "一鏡到底"] };
$("plan").innerHTML = PLAN.map(([, t, f]) => `<section data-g><h2>${t}</h2><div class="pf">${f.map(([k, n, ph, ty]) => `<label data-f="${k}"><span>${n}</span>${ty ? `<input id="${k}" data-k="${k}" type="${ty}">` : `<textarea id="${k}" data-k="${k}" rows="1" placeholder="${ph}"></textarea>`}</label>`).join("")}</div></section>`).join("");
$("plan").firstElementChild.after($("castsec"));
/* 要填哪些由每支腳本自己勾；沒勾的不出現在企劃、閱讀和 PDF，內容會留著 */
const PICK = PLAN.map(([, t, f]) => [t, f.map(x => [x[0], x[1]])]); PICK.splice(1, 0, ["演員", [["cast", "演員表"]]]);
const KEYS = PICK.flatMap(x => x[1].map(f => f[0])), BASE = ["brief", "outline", "aud", "cast", "tone", "ref", "must"];
const filled = (x, k) => k === "cast" ? (x.cast || []).length > 0 : !!String(x[k] || "").trim();
const fieldsOf = (x, base = BASE) => x.fields || KEYS.filter(k => base.includes(k) || filled(x, k));
const planOf = x => { const on = fieldsOf(x); return PLAN.map(([k, t, f]) => [k, t, f.filter(a => on.includes(a[0]))]); };
$("picks").innerHTML = PICK.map(([t, f]) => `<div class="pk"><span>${t}</span><div>${f.map(([k, n]) => `<label><input type="checkbox" id="pick-${k}" data-pick="${k}">${n}</label>`).join("")}</div></div>`).join("");
$("pickbox").open = LS.get("scriptdesk-pick") !== false; $("pickbox").ontoggle = () => LS.set("scriptdesk-pick", $("pickbox").open);
function drawPlan() {
  const on = fieldsOf(p);
  KEYS.forEach(k => $("pick-" + k).checked = on.includes(k));
  document.querySelectorAll("#plan [data-f]").forEach(e => e.hidden = !on.includes(e.dataset.f));
  document.querySelectorAll("#plan [data-g]").forEach(e => e.hidden = !e.querySelector("[data-f]:not([hidden])"));
  $("castsec").hidden = !on.includes("cast"); $("nopick").hidden = !!on.length; $("pickn").textContent = `已選 ${on.length} 項`;
  drawRows("cast"); drawTgt(); grow();
}
function setPick(a) { p.fields = KEYS.filter(k => a.includes(k)); LS.set("scriptdesk-fields", p.fields); touch("fields"); drawPlan(); }
$("pickall").onclick = () => setPick(KEYS); $("picknone").onclick = () => setPick([]);
const dday = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v.replace(/-/g, "/") : v;

/* ---------- 一份企劃可以有好幾支影片 ---------- */
const CN = "一二三四五六七八九十", nth = i => "第" + (CN[i] || i + 1) + "支";
const groups = x => { if (!x.parts.length) return [{ part: null, idx: x.cuts.map((_, i) => i) }]; const ids = x.parts.map(a => a.id); return x.parts.map((part, n) => ({ part, idx: x.cuts.map((c, i) => i).filter(i => x.cuts[i].part === part.id || (!n && !ids.includes(x.cuts[i].part))) })); };
const labels = x => { const L = []; groups(x).forEach((g, n) => g.idx.forEach((i, k) => L[i] = x.parts.length > 1 ? `${n + 1}-${k + 1}` : String(k + 1))); return L; };
const goalOf = t => Math.max(0, ...(String(t || "").match(/\d+(?:\.\d+)?/g) || []).map(Number));

/* ---------- 首頁 ---------- */
function drawHome() {
  const q = $("find").value.trim().toLowerCase();
  const rows = [...all].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).filter(x => !q || ((x.title || "") + (x.client || "")).toLowerCase().includes(q)), over = x => daysTo(x.date) < 0 && daysTo(x.date) !== null, soon = x => { const n = daysTo(x.date); return n === 0 ? "今天拍" : n === 1 ? "明天拍" : n > 1 && n <= 14 ? `${n} 天後拍` : ""; };
  $("load").hidden = ready; $("empty").hidden = !ready || !!all.length; $("find").hidden = all.length < 5;
  $("new").hidden = $("fromfile").hidden = !all.length;
  $("tools").hidden = !ready;
  const item = x => { const t = x.cuts.reduce((s, c) => s + secOf(c), 0);
    return `<li${over(x) ? ' class="done"' : ""}><a href="#" data-open="${esc(x.id)}"><b>${esc(x.title || "未命名腳本")}</b><span>${esc(x.client || "")}</span><span>${x.date ? esc(x.date.replace(/-/g, "/")) + (soon(x) ? `<b class="soon">${soon(x)}</b>` : "") : "日期未定"}</span><span>${x.parts.length > 1 ? x.parts.length + " 支，" : ""}${x.cuts.length} 顆${t ? "，約 " + mmss(t) : ""}</span></a></li>`; }, now = rows.filter(x => !over(x)), fin = rows.filter(over).sort((a, b) => b.date.localeCompare(a.date));
  $("list").innerHTML = now.map(item).join("") + (fin.length ? `<li class="hd"><h2>拍完了</h2></li>` + fin.map(item).join("") : "");
}
$("list").onclick = e => { const a = e.target.closest("[data-open]"); if (a) { e.preventDefault(); open(a.dataset.open); } };
$("find").oninput = drawHome;
$("new").onclick = $("new2").onclick = () => create().then(() => $("title").focus());
$("demo").onclick = () => create(clone(DEMO));
function open(id, t) {
  flush();
  p = all.find(x => x.id === id) || null;
  $("help").hidden = true; $("home").hidden = !!p; $("edit").hidden = !p;
  if (p) { $("stat").textContent = ""; show(t || LS.get("scriptdesk-tab") || "plan"); } else drawHome();
  scrollTo(0, 0);
}
$("back").onclick = () => open(null);

/* ---------- 使用說明（同一頁切換，網址加 #help 可以直接打開） ---------- */
document.querySelectorAll("[data-only]").forEach(e => e.hidden = e.dataset.only !== (window.claude ? "cloud" : "local") || (e.dataset.sync && (e.dataset.sync === "on") !== !!window.DeskSync?.on));
let helpY = 0;
function help(on) {
  if (on === !$("help").hidden) return;
  flush(); if (on) helpY = scrollY;
  $("help").hidden = !on; $("home").hidden = on || !!p; $("edit").hidden = on || !p;
  scrollTo(0, on ? 0 : helpY);
}
const goHelp = on => { help(on); try { if ((location.hash === "#help") !== on) on ? location.hash = "help" : history.replaceState(null, "", location.pathname + location.search); } catch {} };
$("manual").onclick = () => goHelp(true); $("helpback").onclick = () => goHelp(false);
$("help").addEventListener("click", e => { const b = e.target.closest("[data-h]"); if (b) $(b.dataset.h).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); });
addEventListener("hashchange", () => help(location.hash === "#help"));

/* ---------- 備份 ---------- */
const stamp = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`; };
async function saveFile(name, blob) {
  if (dl) return dl.save({ filename: name, data: blob });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const asData = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
async function upPics(x) { for (const c of x.cuts) if (/^data:image\//.test(c.img)) c.img = assets ? (await assets.upload(await new Promise(async r => (await shrink(unData(c.img), 1400)).toBlob(r, "image/jpeg", .85)))).id : ""; }
/* 第一次連上共同編輯：把這台原本的腳本放上去（這台的也留著） */
async function moveUp() {
  const have = new Set(all.map(x => x.id)), list = clone(await localLoad()).filter(x => x.id && !have.has(x.id)); let n = 0;
  try { for (const x of list) { const { id, ...d } = fill(x); toast(`正在把這台的腳本放上去，${n + 1}／${list.length}`); await upPics(d); await db.doc("projects/" + id).set(d); n++; }
    DS.moved(); toast(n ? `連上了，${n} 支腳本已經放上去` : "連上了，可以複製邀請連結給對方"); }
  catch (e) { console.error(e); toast("腳本還沒全部放上去，重新整理頁面會再試一次"); }
}
$("bkout").onclick = async () => {
  if (!all.length) return toast("還沒有腳本可以備份");
  try {
    let miss = 0; const list = clone(all);
    for (const x of list) for (const c of x.cuts) if (c.img && !c.img.startsWith("data:")) try { c.img = await asData(await grab(c.img)); } catch { c.img = ""; miss++; }
    await saveFile(`腳本備份_${stamp()}.json`, new Blob([JSON.stringify({ app: "scriptdesk", v: 1, projects: list })], { type: "application/json" }));
    toast(`備份了 ${list.length} 支腳本${miss ? `，有 ${miss} 張圖片讀不到` : ""}`);
  } catch (e) { console.error(e); toast(e?.code === "declined" ? "已取消下載" : "備份沒有成功，再試一次"); }
};
$("bkin").onclick = () => { $("bkfile").value = ""; $("bkfile").click(); };
$("bkfile").onchange = async () => {
  const f = $("bkfile").files[0]; if (!f) return;
  let d; try { d = JSON.parse(await f.text()); } catch {}
  if (d?.app !== "scriptdesk" || !Array.isArray(d.projects)) return toast("這不是腳本備份檔");
  let n = 0, same = 0;
  try {
    for (const raw of d.projects) {
      const x = fill(raw), was = all.find(a => a.id === raw.id);
      if (was && was.updatedAt === raw.updatedAt) { same++; continue; }
      const id = was || !/^[\w-]{1,60}$/.test(raw.id || "") ? "p" + uid() : raw.id;
      delete x.id; if (was) x.title = (x.title || "未命名腳本") + "（匯入）";
      x.cuts = x.cuts.map(c => newCut(c));
      if (db) { await upPics(x); await db.doc("projects/" + id).set(x); }
      if (!all.some(a => a.id === id)) all.push({ id, ...x }); n++;
    }
    if (!db && n) await localSave();
    drawHome(); toast(n ? `匯入 ${n} 支腳本${same ? `，${same} 支已經有了` : ""}` : "這些腳本都已經有了");
  } catch (e) { console.error(e); drawHome(); toast(`匯入到一半停住了，已完成 ${n} 支`); }
};
const unData = u => { const [h, b] = u.split(","), s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type: h.slice(5).split(";")[0] }); };

/* ---------- 編輯 ---------- */
function show(t) {
  if (!["plan", "write", "read", "sum"].includes(t)) t = "plan";
  tab = t; LS.set("scriptdesk-tab", t); $("hd").hidden = t !== "plan" && t !== "write";
  for (const k of ["plan", "write", "read", "sum"]) { $("p-" + k).hidden = k !== t; $("t-" + k).setAttribute("aria-selected", k === t); }
  draw();
}
$("t-plan").onclick = () => { show("plan"); scrollTo(0, 0); }; $("t-write").onclick = () => show("write"); $("t-sum").onclick = () => show("sum"); $("t-read").onclick = () => { flush(); show("read"); scrollTo(0, 0); };
function draw() {
  document.querySelectorAll("[data-k]").forEach(e => { if (e !== document.activeElement) e.value = p[e.dataset.k] || ""; });
  if (tab === "write") { drawCuts(); drawTime(); } else if (tab === "plan") drawPlan(); else if (tab === "read") drawRead(); else drawSum();
  grow();
}
const grow = () => { if (!CSS.supports("field-sizing", "content")) document.querySelectorAll("#edit textarea").forEach(fit); };
const fit = t => { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; };
const DS = window.DeskSync?.on ? window.DeskSync : null;
const src = id => /^(data|blob):/.test(id) ? id : DS ? DS.url(id) : "/_blob/" + encodeURIComponent(id);
const grab = async id => { if (id.startsWith("data:")) return unData(id); if (DS) return DS.blob(id); const r = await fetch(src(id)); if (!r.ok) throw 0; return r.blob(); };
if (DS) { let q; addEventListener("desk-img", () => { clearTimeout(q); q = setTimeout(refresh, 80); }); addEventListener("beforeunload", e => { flush(); if (fly.length) e.preventDefault(); }); }
const num = i => String(i + 1).padStart(2, "0");
function ddHTML(c, k, n, L) {
  const v = c[k] || "", all = Object.values(L).flat();
  return `<select class="dd" title="${esc(v)}" id="${k}-${c.id}" data-c="${k}" aria-label="${n}"><option value="">${n}</option>${v && !all.includes(v) ? `<option selected value="${esc(v)}">${esc(v)}</option>` : ""}${Object.entries(L).map(([g, a]) => `<optgroup label="${g}">${a.map(x => `<option${x === v ? " selected" : ""}>${x}</option>`).join("")}</optgroup>`).join("")}<option value="__c">自己填…</option></select>`;
}
function cutHTML(c, i, k) {
  const ta = (k, n, ph) => `<label><span class="lb">${n}</span><textarea id="${k}-${c.id}" data-c="${k}" rows="1" aria-label="${n}" placeholder="${ph}">${esc(c[k])}</textarea></label>`;
  const inp = (k, n, x = "") => `<label><span class="lb">${n}</span><input id="${k}-${c.id}" data-c="${k}" value="${esc(c[k])}" aria-label="${n}" placeholder="${n}" ${x}></label>`;
  const dd = (k, n, L) => `<label><span class="lb">${n}</span>${ddHTML(c, k, n, L)}</label>`;
  return `<article class="cut" data-id="${esc(c.id)}">
<div class="n"><div class="no" draggable="true" title="拖曳換順序">${num(k)}</div><label class="sec"><input id="sec-${c.id}" data-c="sec" value="${esc(c.sec)}" placeholder="${guess(c) || "0"}" inputmode="decimal" aria-label="秒數">秒</label></div>
<div class="pic${c.img ? " on" : ""}"><span class="lb">參考圖</span>${c.img ? `<button class="has" data-a="pic" aria-label="更換參考圖"><img src="${esc(src(c.img))}" alt="第 ${i + 1} 顆的參考圖"></button><button class="bare" data-a="unpic" style="padding:0">移除圖片</button>` : `<button data-a="pic" title="也可以直接貼上截圖">放圖片</button>`}</div>
<div class="cam">${dd("size", "景別", SIZE)}${dd("move", "運鏡", MOVE)}</div>
<div class="c-shot">${ta("shot", "畫面", "拍什麼、怎麼拍")}</div><div class="c-line">${ta("line", "台詞、字幕", "誰：說什麼")}</div>
<div class="tags">${inp("scene", "場景", 'list="scenes"')}${ta("who", "人物", "人物")}${ta("prop", "道具、服裝", "道具、服裝")}</div>
<div class="side">${ta("snd", "收音", "收音")}${ta("broll", "B-roll", "B-roll，一行一個")}${ta("note", "備註", "備註、字卡")}</div>
<div class="mn"><select data-menu aria-label="第 ${k + 1} 顆的動作"><option value="">更多</option><option value="up"${i ? "" : " disabled"}>上移</option><option value="down"${i < p.cuts.length - 1 ? "" : " disabled"}>下移</option><option value="ins">在下面插入</option><option value="copy">複製</option><option value="del">刪除</option></select></div>
</article>`;
}
/* 閱讀：只留內容，和 PDF 同一套網格 */
function drawRead() {
  const total = p.cuts.reduce((s, c) => s + secOf(c), 0), fx = a => a.filter(x => x[1]).map(([k, v]) => `<div><small>${k}</small>${esc(v)}</div>`).join("");
  $("rt").textContent = p.title || "未命名腳本";
  const cast = p.cast.filter(x => fieldsOf(p).includes("cast") && (x.role || x.name)).map(x => [x.role || "演員", [x.name, x.look, x.desc].filter(Boolean).join("，")]), blocks = planOf(p).map(([, t, f]) => [t, f.map(([k, n]) => [n, dday(String(p[k] || "").trim())]).filter(x => x[1])]);
  blocks.splice(1, 0, ["演員", cast]);
  $("rplan").innerHTML = blocks.filter(x => x[1].length).map(([t, a]) => `<section class="ps"><h2>${t}</h2><dl>${a.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></section>`).join("");
  $("rf").innerHTML = fx([["客戶", p.client], ["影片類型", p.kind], ["平台", p.platform], ["比例", p.ratio], ["片長", total && !p.parts.length ? "約 " + mmss(total) : ""], ["版本", p.ver]]);
  const v = x => esc((x || "").trim());
  $("rcuts").innerHTML = groups(p).map((g, n) => { let t = 0; const any = k => g.idx.some(i => (p.cuts[i][k] || "").trim()), W = { pic: any("img"), size: any("size"), move: any("move"), scene: any("scene"), side: any("snd") || any("broll") || any("note") }, a = g.part, th = (x, c = "") => `<th class="${c}" scope="col">${x}</th>`;
    return (a ? `<div class="ph"><h2>${nth(n)}</h2><div><p class="ht">${esc(a.head || a.name)}</p><div class="fx">${fx([["主角", a.who], ["長度", a.len], ["賣點", a.point], ["封面大字", a.cover], ["文案第一行", a.copy], ["置頂留言", a.pin]])}</div></div></div>` : "") +
    `<table class="rt"><thead><tr>${th("Cut") + th("時間", "wid") + (W.pic ? th("參考圖", "wid") : "") + (W.scene ? th("場景", "wid") : "") + (W.size ? th("景別", "wid") : "") + (W.move ? th("運鏡", "wid") : "") + th("畫面") + th("台詞、字幕") + (W.side ? th([any("snd") && "收音", any("broll") && "B-roll", any("note") && "備註"].filter(Boolean).join("、"), "wid") : "")}</tr></thead><tbody>${g.idx.map((i, k) => {
      const c = p.cuts[i], s0 = t; t += secOf(c); const tm = t > s0 ? `${+s0.toFixed(1)}–${+t.toFixed(1)} 秒` : "", im = c.img ? `<img src="${esc(src(c.img))}" alt="第 ${k + 1} 顆的參考圖">` : "", tag = [c.who, c.prop].map(x => (x || "").trim()).filter(Boolean).join("　"), sm = (l, x) => (x || "").trim() ? `<small class="nar">${l}：${v(x)}</small>` : "";
      return `<tr><td><div class="no">${num(k)}</div><small class="nar">${tm}</small></td><td class="tm wid">${tm}</td>${W.pic ? `<td class="wid">${im}</td>` : ""}${W.scene ? `<td class="sm wid">${v(c.scene)}</td>` : ""}${W.size ? `<td class="sm wid">${v(c.size)}</td>` : ""}${W.move ? `<td class="sm wid">${v(c.move)}</td>` : ""}<td>${im ? im.replace("<img", '<img class="nar"') : ""}${v(c.shot)}${tag ? `<small>${esc(tag)}</small>` : ""}${sm("鏡頭", [c.size, c.move].filter(Boolean).join("、"))}${sm("場景", c.scene)}</td><td class="ln">${v(c.line)}${sm("收音", c.snd)}${sm("B-roll", c.broll)}${sm("備註", c.note)}</td>${W.side ? `<td class="sm wid sd">${[["收音", c.snd], ["B-roll", c.broll], ["備註", c.note]].filter(x => (x[1] || "").trim()).map(([l, x]) => `<small>${l}</small>${v(x)}`).join("")}</td>` : ""}</tr>`; }).join("")}</tbody></table>`; }).join("");
}
const COLS = ["Cut", "參考圖", "景別、運鏡", "畫面", "台詞、字幕", "場景、人物、道具", "收音、B-roll、備註", ""].map(x => `<span>${x}</span>`).join("");
const PF = [["name", "名稱"], ["who", "主角"], ["len", "長度"], ["point", "賣點"], ["cover", "封面大字"], ["copy", "文案第一行"], ["pin", "置頂留言"]];
function drawCuts() {
  $("time").hidden = $("film").hidden = !!p.parts.length; $("add").hidden = !!p.parts.length;
  const tb = h => `<div class="tbl"><div class="cols" aria-hidden="true">${COLS}</div>${h}</div>`;
  $("cuts").innerHTML = groups(p).map((g, n) => { const h = g.idx.map((i, k) => cutHTML(p.cuts[i], i, k)).join(""), a = g.part; return !a ? tb(h) : `<section class="part" data-part="${esc(a.id)}">
<div class="ph"><h2>${nth(n)}</h2><div><textarea id="head-${esc(a.id)}" class="ht" rows="1" data-pf="head" placeholder="影片標題" aria-label="影片標題">${esc(a.head)}</textarea>
<div class="meta">${PF.map(([k, l]) => `<label class="f">${l}<textarea id="${k}-${esc(a.id)}" rows="1" data-pf="${k}" placeholder="未填">${esc(a[k])}</textarea></label>`).join("")}</div>
<div class="time"><b data-tot></b><span class="sub" data-note></span></div><div class="film" data-film></div></div></div>${tb(h)}
<div class="pa"><button data-p="add">在${nth(n)}新增 cut</button><button class="bare" data-p="del">刪除這支影片</button></div></section>`; }).join("");
  $("scenes").innerHTML = [...new Set(p.cuts.map(c => c.scene).filter(Boolean))].map(s => `<option value="${esc(s)}">`).join("");
  $("casts").innerHTML = [...new Set([...p.cast.map(x => x.role || x.name), ...p.parts.flatMap(a => split(a.who))].filter(Boolean))].map(s => `<option value="${esc(s)}">`).join("");
}
const drawTgt = () => $("tgt").hidden = !!p.parts.length;
function drawTime() {
  groups(p).forEach(g => {
    const el = g.part ? document.querySelector(`[data-part="${g.part.id}"]`) : null, at = (s, id) => el ? el.querySelector(s) : $(id), cs = g.idx.map(i => p.cuts[i]);
    const t = cs.reduce((s, c) => s + secOf(c), 0), goal = goalOf(g.part ? g.part.len : p.target), est = cs.some(c => !(parseFloat(c.sec) > 0) && guess(c)), n = [];
    at("[data-tot]", "total").textContent = t ? (est ? "約 " : "") + mmss(t) : "0 秒";
    if (goal && t) n.push(t > goal ? `比目標多 ${Math.round(t - goal)} 秒` : t < goal ? `離目標還有 ${Math.round(goal - t)} 秒` : "剛好在目標長度");
    if (est) n.push("未填的秒數由台詞字數估算");
    at("[data-note]", "totalnote").textContent = n.join("。");
    at("[data-film]", "film").innerHTML = cs.map((c, k) => `<button data-go="${esc(c.id)}" style="--f:${secOf(c) || .5}" aria-label="到第 ${k + 1} 顆">${k + 1}</button>`).join("");
  });
}
$("edit").addEventListener("input", e => {
  const t = e.target; if (!p) return;
  if (t.dataset.pick) { const k = t.dataset.pick, on = fieldsOf(p); setPick(t.checked ? [...on, k] : on.filter(x => x !== k)); if (!t.checked && filled(p, k)) toast("先收起來了，寫過的內容還在，勾回來就會出現"); return; }
  if (t.tagName === "TEXTAREA" && !CSS.supports("field-sizing", "content")) fit(t);
  if (t.dataset.k) { p[t.dataset.k] = t.value; touch(t.dataset.k); if (t.dataset.k === "target") drawTime(); return; }
  if (t.dataset.c) {
    const c = p.cuts.find(x => x.id === t.closest(".cut").dataset.id); if (!c) return;
    if (t.value === "__c" && t.tagName === "SELECT") {
      const k = t.dataset.c, f = document.createElement("input"); f.id = t.id; f.dataset.c = k; f.value = Object.values(k === "size" ? SIZE : MOVE).flat().includes(c[k]) ? "" : c[k] || ""; f.placeholder = k === "size" ? "填景別" : "填運鏡"; f.setAttribute("aria-label", t.getAttribute("aria-label"));
      t.replaceWith(f); f.focus();
      f.onkeydown = e => { if (e.key === "Enter" && !e.isComposing && !e.ctrlKey && !e.metaKey) f.blur(); };
      f.onblur = () => { if (f.isConnected) f.outerHTML = ddHTML(c, k, k === "size" ? "景別" : "運鏡", k === "size" ? SIZE : MOVE); };
      return;
    }
    c[t.dataset.c] = t.value; touch("cuts");
    if (t.dataset.c === "line") { const s = $("sec-" + c.id); if (s) s.placeholder = guess(c) || "0"; }
    if (/sec|line/.test(t.dataset.c)) drawTime();
    return;
  }
  if (t.dataset.pf) { const a = p.parts.find(x => x.id === t.closest(".part").dataset.part); a[t.dataset.pf] = t.value; touch("parts"); if (t.dataset.pf === "len") drawTime(); return; }
  if (t.dataset.l) { const r = p[t.dataset.l].find(x => x.id === t.closest(".ed").dataset.id); if (r) { r[t.dataset.f] = t.type === "checkbox" ? t.checked : t.value; touch(t.dataset.l); } return; }
  if (t.dataset.got !== undefined) { const k = t.dataset.got; p.got = t.checked ? [...p.got, k] : p.got.filter(x => x !== k); t.closest(".ck").classList.toggle("ok", t.checked); touch("got"); }
});
const focusCut = (id, k = "shot") => { const e = $(k + "-" + id); if (e) { e.focus({ preventScroll: true }); e.closest(".cut").scrollIntoView({ block: "center" }); } };
function addCut(at, part) { const prev = p.cuts[at - 1], same = prev && (!part || prev.part === part), c = newCut({ ...(same ? { scene: prev.scene, who: prev.who } : {}), part: part || prev?.part || "" }); p.cuts.splice(at, 0, c); touch("cuts"); draw(); focusCut(c.id); }
$("add").onclick = () => addCut(p.cuts.length);
$("p-write").addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) focusCut(b.dataset.go); });
let picFor = null;
$("addpart").onclick = () => {
  if (!p.parts.length) { const a = newPart({ len: p.target ? p.target + " 秒" : "" }); p.parts.push(a); p.cuts.forEach(c => c.part = a.id); }
  const a = newPart(); p.parts.push(a); p.cuts.push(newCut({ part: a.id })); touch("parts", "cuts"); draw(); $("head-" + a.id).focus();
};
$("cuts").onclick = e => {
  const q = e.target.closest("[data-p]");
  if (q) {
    const id = q.closest(".part").dataset.part, g = groups(p).find(x => x.part.id === id);
    if (q.dataset.p === "add") return addCut(g.idx.length ? g.idx.at(-1) + 1 : p.cuts.length, id);
    const old = clone(p);
    p.cuts = p.cuts.filter((_, i) => !g.idx.includes(i)); p.parts = p.parts.filter(x => x.id !== id); touch("parts", "cuts"); draw();
    return toast("刪掉這支影片了", undoer(old));
  }
  const b = e.target.closest("[data-a]"); if (b) act(b.dataset.a, b.closest(".cut").dataset.id);
};
$("cuts").addEventListener("change", e => { const m = e.target.closest("[data-menu]"); if (m && m.value) { const v = m.value; m.value = ""; act(v, m.closest(".cut").dataset.id); } });
function act(a, id) {
  const i = p.cuts.findIndex(c => c.id === id), c = p.cuts[i];
  if (a === "pic") { picFor = id; $("file").value = ""; $("file").click(); return; }
  if (a === "ins") return addCut(i + 1);
  if (a === "del" || a === "unpic") {
    const old = clone(p);
    if (a === "del") p.cuts.splice(i, 1); else c.img = "";
    touch("cuts"); draw();
    return toast(a === "del" ? `刪掉第 ${i + 1} 顆了` : "圖片移除了", undoer(old));
  }
  if (a === "copy") p.cuts.splice(i + 1, 0, { ...clone(c), id: uid() });
  if ((a === "up" || a === "down") && p.cuts[i + (a === "up" ? -1 : 1)]?.part !== c.part) c.part = p.cuts[i + (a === "up" ? -1 : 1)].part;
  else if (a === "up" || a === "down") { p.cuts.splice(i, 1); p.cuts.splice(i + (a === "up" ? -1 : 1), 0, c); }
  touch("cuts"); draw();
  if (a !== "copy") document.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: "center" });
}
$("cuts").addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addCut(p.cuts.findIndex(c => c.id === e.target.closest(".cut").dataset.id) + 1); } });
let drag = null; const undrop = () => document.querySelectorAll(".drop").forEach(x => x.classList.remove("drop"));
$("cuts").addEventListener("dragstart", e => { if (!e.target.classList?.contains("no")) return; drag = e.target.closest(".cut").dataset.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", ""); });
$("cuts").addEventListener("dragover", e => { if (!drag && !e.dataTransfer.types.includes("Files")) return; e.preventDefault(); undrop(); if (drag) e.target.closest(".cut")?.classList.add("drop"); });
$("cuts").addEventListener("dragend", () => { drag = null; undrop(); });
$("cuts").addEventListener("drop", e => {
  const t = e.target.closest(".cut"); undrop(); if (!t) return;
  const f = [...e.dataTransfer.files].find(x => x.type.startsWith("image/"));
  if (f) { e.preventDefault(); return setPic(t.dataset.id, f); }
  if (!drag) return; e.preventDefault();
  if (drag !== t.dataset.id) { const c = p.cuts.splice(p.cuts.findIndex(x => x.id === drag), 1)[0]; c.part = p.cuts.find(x => x.id === t.dataset.id).part; p.cuts.splice(p.cuts.findIndex(x => x.id === t.dataset.id), 0, c); touch("cuts"); draw(); }
  drag = null;
});

/* ---------- 圖片 ---------- */
$("file").onchange = () => { const f = $("file").files[0]; if (f && picFor) setPic(picFor, f); };
$("cuts").addEventListener("paste", e => { const f = [...e.clipboardData.files].find(x => x.type.startsWith("image/")); if (f && !e.clipboardData.getData("text/plain")) { e.preventDefault(); setPic(e.target.closest(".cut").dataset.id, f); } });
async function shrink(blob, max) {
  const u = URL.createObjectURL(blob);
  try {
    const im = new Image(); im.src = u; await im.decode();
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(u); }
}
async function setPic(id, f) {
  const pr = p; toast("圖片上傳中…");
  try {
    const c = await shrink(f, 1400);
    let ref;
    if (assets) ref = (await assets.upload(await new Promise(r => c.toBlob(r, "image/jpeg", .85)))).id;
    else if (!db) ref = c.toDataURL("image/jpeg", .7);
    else throw 0;
    const cut = pr.cuts.find(x => x.id === id);
    if (cut && p === pr) { cut.img = ref; touch("cuts"); draw(); }
    toast("圖片放好了");
  } catch (e) { console.error(e); toast(db && !assets ? "只有能編輯這個頁面的人可以上傳圖片" : "這張圖片沒有放成功，換 JPG 或 PNG 再試一次"); }
}
async function picData(id) {
  try { const b = await grab(id); const c = await shrink(b, 700); return { data: c.toDataURL("image/jpeg", .85), w: c.width, h: c.height }; }
  catch (e) { console.error(e); return null; }
}

/* ---------- 統整 ---------- */
function gather(x) {
  const add = (m, k, i) => { if (!m.has(k)) m.set(k, []); if (!m.get(k).includes(i)) m.get(k).push(i); };
  const scene = new Map(), prop = new Map(), who = new Map(), broll = [];
  x.cuts.forEach((c, i) => {
    add(scene, (c.scene || "").trim() || "未填場景", i);
    split(c.prop).forEach(k => add(prop, k, i)); split(c.who).forEach(k => add(who, k, i));
    lines(c.broll).forEach(t => broll.push({ t, i, key: "b:" + c.id + ":" + t }));
  });
  if (scene.has("未填場景")) { const v = scene.get("未填場景"); scene.delete("未填場景"); scene.set("未填場景", v); }
  /* 整支都出現的主角，掛在影片上 */
  x.parts.forEach((a, n) => split(a.who).filter(k => !groups(x)[n].idx.some(i => split(x.cuts[i].who).includes(k.replace(/[（(].*$/, "")))).map(k => k.replace(/[（(][^）)]*[，,][^）)]*[）)]/, "")).forEach(k => { if (!who.has(k)) who.set(k, []); groups(x)[n].idx.forEach(i => add(who, k, i)); }));
  const L = labels(x), whole = (k, a) => { const gs = groups(x); return x.parts.length > 1 ? gs.map((g, n) => g.idx.length && g.idx.every(i => a.includes(i)) ? nth(n) : g.idx.filter(i => a.includes(i)).map(i => L[i]).join("、")).filter(Boolean).join("、") : a.map(i => L[i]).join("、"); };
  return { L, whole, scene: [...scene], prop: [...prop], who: [...who], broll };
}
function drawSum() {
  const g = gather(p), cuts = a => a.map(i => g.L[i]).join("、"), none = t => `<p class="sub">${t}</p>`;
  const ck = (key, t, r) => `<label class="ck${p.got.includes(key) ? " ok" : ""}"><input type="checkbox" data-got="${esc(key)}"${p.got.includes(key) ? " checked" : ""}><span>${esc(t)}</span><span class="sub">${r}</span></label>`;
  $("s-scene").innerHTML = g.scene.map(([s, a]) => { const w = [...new Set(a.flatMap(i => split(p.cuts[i].who)))];
    return `<div class="sc"><b>${esc(s)}</b><div class="chips">${a.map(i => `<button data-go="${esc(p.cuts[i].id)}" aria-label="到 ${g.L[i]}">${g.L[i]}</button>`).join("")}</div><span class="sub">${a.length} 顆${w.length ? "，" + esc(w.join("、")) : ""}</span></div>`; }).join("") || none("腳本還沒有 cut。");
  $("s-broll").innerHTML = g.broll.map(b => ck(b.key, b.t, "cut " + g.L[b.i])).join("") || none("在腳本的 B-roll 欄位寫，一行一個，會列在這裡。");
  $("s-prop").innerHTML = g.prop.map(([k, a]) => ck("p:" + k, k, "cut " + cuts(a))).join("") || none("在腳本的「道具、服裝」欄位填，重複的會合併。");
  $("s-who").innerHTML = g.who.map(([k, a]) => `<div class="ck w"><span>${esc(k)}</span><span class="sub">${p.parts.length > 1 ? "" : "cut "}${esc(g.whole(k, a))}</span></div>`).join("") || none("在腳本的「人物」欄位填，會列出每個人要拍哪幾顆。");
  for (const k of ["crew", "flow", "gear", "asks"]) drawRows(k);
  wxNote(); clearTimeout(wxT); wxT = setTimeout(weather, 400);
}
const COL = { cast: [["role", "角色"], ["name", "姓名"], ["look", "造型、服裝", "area"], ["desc", "個性、表演提醒", "area"]], crew: [["role", "職務"], ["name", "姓名"], ["phone", "電話", "tel"], ["time", "到場時間", "time"]], flow: [["time", "時間"], ["what", "做什麼", "area"]], gear: [["t", "器材名稱"]], asks: [["t", "要跟誰確認什麼", "area"]] };
function drawRows(k) {
  if (k === "flow") return drawFlow();
  $("s-" + k).innerHTML = p[k].map(r => `<div class="ed ${k === "asks" ? "gear" : k}" data-id="${esc(r.id)}">${k === "gear" || k === "asks" ? `<input type="checkbox" aria-label="${k === "gear" ? "已準備" : "已確認"}" data-l="${k}" data-f="ok"${r.ok ? " checked" : ""}>` : ""}${COL[k].map(([f, n, ty]) => ty === "area" ? `<textarea id="${k}-${f}-${esc(r.id)}" rows="1" data-l="${k}" data-f="${f}" placeholder="${n}" aria-label="${n}">${esc(r[f])}</textarea>` : `<input id="${k}-${f}-${esc(r.id)}" data-l="${k}" data-f="${f}" type="${ty || "text"}" placeholder="${n}" aria-label="${n}" value="${esc(r[f])}">`).join("")}<button class="bare" data-rm="${k}" aria-label="刪除這列">刪除</button></div>`).join("");
}
function addRow(k, after) { if (k === "flow") return insFlow("", after); const r = { id: uid() }; p[k].push(r); touch(k); drawRows(k); $(`${k}-${COL[k][0][0]}-${r.id}`).focus(); }
$("p-plan").onclick = $("p-sum").onclick = e => {
  const g = e.target.closest("[data-go]"), a = e.target.closest("[data-add]"), r = e.target.closest("[data-rm]");
  if (g) { show("write"); focusCut(g.dataset.go); }
  if (a) addRow(a.dataset.add);
  if (r) { const k = r.dataset.rm, old = clone(p); p[k] = p[k].filter(x => x.id !== r.closest(".ed").dataset.id); touch(k); drawRows(k); toast("刪掉這列了", undoer(old)); }
};
for (const q of ["p-sum", "p-plan"]) $(q).addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.target.dataset.l && e.target.type !== "checkbox") { e.preventDefault(); addRow(e.target.dataset.l, e.target.closest(".ed")?.dataset.id); } });
$("gearset").onclick = () => {
  const o = [...all].filter(x => x.id !== p.id && x.gear.length).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
  if (!o) return toast("其他腳本還沒有器材清單");
  const have = new Set(p.gear.map(x => x.t)); p.gear.push(...o.gear.filter(x => x.t && !have.has(x.t)).map(x => ({ id: uid(), t: x.t })));
  touch("gear"); drawRows("gear"); toast(`帶入「${o.title || "未命名腳本"}」的器材`);
};

/* ---------- 流程：只填分鐘，時間自己算 ----------
   存的還是每列的 time（例如 09:00–09:30），所以輸出、匯入和舊資料都照舊；r.cuts 是這段要拍的 cut */
const hm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const span = t => { const m = /(\d{1,2})[:：](\d{2})(?:\s*[–—\-~～至到]\s*(\d{1,2})[:：](\d{2}))?/.exec(t || ""); return m ? { s: +m[1] * 60 + +m[2], e: m[3] ? +m[3] * 60 + +m[4] : null } : null; };
function flowPlan() { /* 每列目前的開始、分鐘、和下一段之間的空檔 */
  const S = p.flow.map(r => span(r.time)); return p.flow.map((r, i) => { const a = S[i], b = S[i + 1]; if (!a) return { id: r.id, s: null, min: null, gap: 0 }; const min = a.e !== null ? (a.e - a.s + 1440) % 1440 : b && b.s > a.s ? b.s - a.s : null; return { id: r.id, s: a.s, min, gap: a.e !== null && b && b.s > a.e ? b.s - a.e : 0 }; });
}
const flowEnd = () => { const a = flowPlan().at(-1); return a && a.s !== null && a.min ? hm(a.s + a.min) : ""; };
const MEAL = /^(早餐|午餐|晚餐)$/, meal = s => s < 630 ? "早餐" : s < 960 ? "午餐" : "晚餐";
/* 照 P（flowPlan 的結果，可改過）重算整張表的時間 */
function reflow(P, start) {
  if (p.flow.some(r => (r.time || "").trim() && !span(r.time))) return touch("flow"); /* 有「下午」這種寫法就不動 */
  const M = new Map(P.map(a => [a.id, a])), was = flowEnd0; let t = start ?? P.find(a => a.s !== null)?.s ?? span(p.call)?.s ?? 540;
  p.flow.forEach(r => { const a = M.get(r.id) || { min: 30, gap: 0 }, n = a.min ?? 30; r.time = hm(t) + "–" + hm(t + n); if (MEAL.test((r.what || "").trim())) r.what = meal(t % 1440); t += n + (a.gap || 0); });
  const end = flowEnd(); if (end && (!p.wrapt || p.wrapt === was)) { p.wrapt = end; touch("wrapt"); $("wrapt").value = end; } flowEnd0 = end; touch("flow");
}
let flowEnd0 = "";
const KIND = { meal: ["用餐", 60], move: ["轉場", 60], light: ["換景、打燈", 30], still: ["拍平面", 30], voice: ["單收音", 20], rest: ["休息", 15], "": ["空白時段", 30] };
const per = () => Math.max(1, parseInt(p.per) || 20), cutLabel = r => { const L = labels(p), a = p.cuts.map((c, i) => (r.cuts || []).includes(c.id) ? L[i] : "").filter(Boolean); return a.length ? "Cut " + a.join("、") : ""; };
const unset = x => { if (!x.flow.some(r => r.cuts?.length)) return []; const on = new Set(x.flow.flatMap(r => r.cuts || [])), L = labels(x); return x.cuts.map((c, i) => on.has(c.id) || !(c.shot || c.line || c.img) ? "" : L[i]).filter(Boolean); };
function insFlow(kind, after) {
  const P = flowPlan(), i = after ? p.flow.findIndex(r => r.id === after) + 1 : p.flow.length, r = { id: uid(), what: kind === "meal" ? "午餐" : kind ? KIND[kind][0] : "" }, start = P[0]?.s ?? undefined;
  p.flow.splice(i, 0, r); P.splice(i, 0, { id: r.id, s: null, min: KIND[kind][1], gap: 0 }); reflow(P, start); drawRows("flow"); if (!kind) $("flow-what-" + r.id)?.focus(); return r;
}
function moveFlow(id, to) { /* 搬到第 to 列 */
  const P = flowPlan(), from = p.flow.findIndex(r => r.id === id); if (from < 0 || to < 0 || to >= p.flow.length || to === from) return;
  const old = clone(p), [r] = p.flow.splice(from, 1); p.flow.splice(to, 0, r); P.forEach(a => a.gap = 0);
  if (P.every(a => a.s !== null)) reflow(P, P[0].s); else touch("flow"); drawRows("flow"); toast("順序換好了", undoer(old));
}
function drawFlow() {
  const P = flowPlan(), ins = Object.entries(KIND).map(([k, v]) => `<option value="ins:${k}">${v[0]}</option>`).join(""); flowEnd0 = flowEnd();
  $("s-flow").innerHTML = p.flow.map((r, i) => `<div class="ed flow${r.cuts?.length || !Object.values(KIND).some(k => k[0] === r.what) && !MEAL.test(r.what || "") ? "" : " brk"}" data-id="${esc(r.id)}"><div class="grip" title="拖曳換順序" aria-hidden="true">${i + 1}</div>
<input id="flow-time-${esc(r.id)}" data-ft placeholder="時間" aria-label="時間" value="${esc(r.time)}"><label class="fm"><input id="flow-min-${esc(r.id)}" data-min inputmode="numeric" aria-label="分鐘" value="${P[i].min ?? ""}" placeholder="–">分</label>
<div><textarea id="flow-what-${esc(r.id)}" rows="1" data-l="flow" data-f="what" placeholder="做什麼" aria-label="做什麼">${esc(r.what)}</textarea><button class="bare fc" data-fc>${esc(cutLabel(r)) || "選 cut"}</button></div>
<select data-fm aria-label="第 ${i + 1} 段的動作"><option value="">更多</option><optgroup label="在下面插入">${ins}</optgroup><optgroup label="這一段"><option value="up"${i ? "" : " disabled"}>上移</option><option value="down"${i < p.flow.length - 1 ? "" : " disabled"}>下移</option><option value="del">刪除</option></optgroup></select></div>`).join("");
  $("per").value = p.per || ""; noteFlow(); grow();
}
function noteFlow() { const u = unset(p), e = flowEnd(), a = span(e), w = span(p.wrapt), o = a && w && a.s > w.s ? a.s - w.s : 0; $("fnote").textContent = [e && `${e} 結束${o ? `，比預計收工晚 ${o >= 60 ? Math.floor(o / 60) + " 小時" : ""}${o % 60 ? (o >= 60 ? " " : "") + (o % 60) + " 分" : ""}` : ""}`, u.length && `還沒排進流程：Cut ${u.join("、")}`].filter(Boolean).join("　"); }
$("s-flow").addEventListener("input", e => {
  const t = e.target; if (t.dataset.min === undefined) return; const n = parseInt(t.value), id = t.closest(".ed").dataset.id; if (!(n > 0 && n < 1440)) return;
  const P = flowPlan(); P.find(a => a.id === id).min = n; reflow(P, P[0].s ?? undefined);
  p.flow.forEach(r => { $("flow-time-" + r.id).value = r.time; const w = $("flow-what-" + r.id); if (w.value !== (r.what || "")) w.value = r.what || ""; }); flowPlan().forEach(a => { const m = $("flow-min-" + a.id); if (m !== t) m.value = a.min ?? ""; }); noteFlow();
});
$("s-flow").addEventListener("change", e => {
  const t = e.target, ed = t.closest(".ed"); if (!ed) return; const id = ed.dataset.id, i = p.flow.findIndex(r => r.id === id);
  if (t.dataset.ft !== undefined) { /* 改開始時間：第一段整張往後推，其他段是把上一段拉長或縮短 */
    const v = span(t.value), P = flowPlan(); if (!v || !P.every(a => a.s !== null || a.id === id)) { p.flow[i].time = t.value.trim(); touch("flow"); return drawRows("flow"); }
    if (v.e !== null) P[i].min = (v.e - v.s + 1440) % 1440 || P[i].min;
    if (i) { const d = v.s - P[i - 1].s; if (d <= 0) { toast("要比上一段晚"); return drawRows("flow"); } P[i - 1].min = d; P[i - 1].gap = 0; }
    reflow(P, i ? P[0].s : v.s); drawRows("flow");
  } else if (t.dataset.fm !== undefined && t.value) { const v = t.value; t.value = "";
    if (v.startsWith("ins:")) insFlow(v.slice(4), id); else if (v === "up") moveFlow(id, i - 1); else if (v === "down") moveFlow(id, i + 1);
    else { const old = clone(p), P = flowPlan(), s = P[0].s; p.flow.splice(i, 1); P.splice(i, 1); if (P.length && P.every(a => a.s !== null)) reflow(P, s); else touch("flow"); drawRows("flow"); toast("刪掉這段了", undoer(old)); } }
});
/* 拖曳：滑鼠和手機都可以 */
$("s-flow").addEventListener("pointerdown", e => {
  const g = e.target.closest(".grip"); if (!g || e.button) return; e.preventDefault(); const row = g.closest(".ed"), rows = [...$("s-flow").children], from = rows.indexOf(row), box = rows.map(r => r.getBoundingClientRect()), y0 = e.clientY + scrollY; let to = from; document.activeElement?.blur?.();
  if (!row.isConnected) return; g.setPointerCapture(e.pointerId); row.classList.add("drag");
  const mv = ev => { const d = ev.clientY + scrollY - y0, mid = box[from].top + box[from].height / 2 + d; to = from; rows.forEach((r, i) => { if (i === from) return; const c = box[i].top + box[i].height / 2, up = i < from && mid < c, dn = i > from && mid > c; if (up) to = Math.min(to, i); if (dn) to = Math.max(to, i); r.style.transform = up ? `translateY(${box[from].height + 6}px)` : dn ? `translateY(${-box[from].height - 6}px)` : ""; }); row.style.transform = `translateY(${d}px)`; if (ev.clientY > innerHeight - 60) scrollBy(0, 12); else if (ev.clientY < 90) scrollBy(0, -12); };
  const end = ev => { g.removeEventListener("pointermove", mv); g.removeEventListener("pointerup", end); g.removeEventListener("pointercancel", end); const id = row.dataset.id; drawRows("flow"); if (ev.type === "pointerup" && to !== from) moveFlow(id, to); };
  g.addEventListener("pointermove", mv); g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
});
/* 選這段要拍哪幾顆 */
let fcFor = "";
$("s-flow").addEventListener("click", e => { const b = e.target.closest("[data-fc]"); if (!b) return; fcFor = b.closest(".ed").dataset.id; const r = p.flow.find(x => x.id === fcFor), L = labels(p), used = new Set(p.flow.filter(x => x !== r).flatMap(x => x.cuts || []));
  $("fclist").innerHTML = p.cuts.map((c, i) => `<label class="ck"><input type="checkbox" value="${esc(c.id)}"${(r.cuts || []).includes(c.id) ? " checked" : ""}><span>${L[i]}　${esc((c.shot || c.line || "未填").split("\n")[0].slice(0, 40))}</span><span class="sub">${esc([c.scene, used.has(c.id) && "已排在別段"].filter(Boolean).join("，"))}</span></label>`).join(""); $("d-fc").returnValue = ""; $("d-fc").showModal(); });
$("d-fc").onclose = () => {
  if ($("d-fc").returnValue !== "ok") return; const r = p.flow.find(x => x.id === fcFor); if (!r) return; const ids = [...$("fclist").querySelectorAll(":checked")].map(x => x.value), P = flowPlan(), a = P.find(x => x.id === fcFor), n0 = (r.cuts || []).length;
  r.cuts = ids; if (!(r.what || "").trim() && ids.length) r.what = [...new Set(p.cuts.filter(c => ids.includes(c.id)).map(c => (c.scene || "").trim()).filter(Boolean))].join("、") || "拍攝";
  if (ids.length && (a.min === null || a.min === n0 * per() || (!n0 && a.min === 30))) { a.min = ids.length * per(); if (P.every(x => x.s !== null)) reflow(P, P[0].s); } touch("flow"); drawRows("flow");
};
$("flowall").onclick = () => { /* 沒排的 cut 依場景排進來 */
  const on = new Set(p.flow.flatMap(r => r.cuts || [])), g = gather(p).scene.map(([s, a]) => [s, a.map(i => p.cuts[i]).filter(c => !on.has(c.id) && (c.shot || c.line || c.img))]).filter(x => x[1].length); if (!g.length) return toast(p.flow.some(r => r.cuts?.length) ? "cut 都排進流程了" : "腳本還沒有 cut");
  const old = clone(p), P = flowPlan(), s = P[0]?.s ?? undefined; g.forEach(([n, a]) => { const r = { id: uid(), what: n === "未填場景" ? "拍攝" : n, cuts: a.map(c => c.id) }; p.flow.push(r); P.push({ id: r.id, s: null, min: a.length * per(), gap: 0 }); }); reflow(P, s); drawRows("flow"); toast(`排好 ${g.length} 段，可以拖曳換順序`, undoer(old));
};
$("per").onchange = () => { const was = per(), P = flowPlan(); p.per = $("per").value.replace(/\D/g, ""); touch("per"); let ch = false; p.flow.forEach((r, i) => { const n = (r.cuts || []).length; if (n && P[i].min === n * was) { P[i].min = n * per(); ch = true; } }); if (ch && P.every(a => a.s !== null)) { reflow(P, P[0].s); drawRows("flow"); } };
document.querySelector(".fins").onclick = e => { const b = e.target.closest("[data-ins]"); if (b) insFlow(b.dataset.ins); };
/* 改集合時間：流程如果從集合開始，就一起往後推 */
let call0 = ""; $("call").addEventListener("focus", () => call0 = p?.call || ""); $("call").addEventListener("change", () => { const a = span(p.call), b = span(call0), P = flowPlan(); if (a && b && P.length && P[0].s === b.s && P.every(x => x.s !== null)) { reflow(P, a.s); drawRows("flow"); toast("流程跟著集合時間調整了"); } call0 = p.call || ""; });

/* ---------- 天氣、日出日落 ----------
   地址只在這裡對照到鄉鎮市區，送出去的只有那一區的座標。預報：MET Norway（CC BY 4.0） */
const townOf = x => { const t = [x.addr, x.place].filter(Boolean).join(" ").replace(/臺/g, "台"); if (!t || !window.TOWN) return null; for (const [c, T] of Object.entries(TOWN)) if (t.includes(c) || t.includes(c.slice(0, 2)) && !/^(新竹|嘉義)/.test(c)) { const k = Object.keys(T).filter(n => t.includes(n)).sort((a, b) => b.length - a.length)[0]; if (k) return { name: c + k, at: T[k] }; if (t.includes(c)) { const v = Object.values(T); return { name: c, at: [0, 1].map(i => +(v.reduce((s, q) => s + q[i], 0) / v.length).toFixed(3)) }; } }
  const hit = []; for (const [c, T] of Object.entries(TOWN)) for (const n in T) if (n.length > 2 && t.includes(n)) hit.push({ name: c + n, at: T[n] }); return hit.length === 1 ? hit[0] : null; };
const daysTo = d => { const m = /^(\d+)-(\d+)-(\d+)$/.exec(d || ""); if (!m) return null; const n = new Date(); return Math.round((new Date(+m[1], m[2] - 1, +m[3]) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); };
function sunOf(x) { /* 台灣時間的日出日落 */
  const w = townOf(x), m = /^(\d+)-(\d+)-(\d+)$/.exec(x.date || ""); if (!w || !m) return ""; const [lat, lng] = w.at, r = Math.PI / 180, J = Date.UTC(+m[1], m[2] - 1, +m[3], 4) / 864e5 + 2440587.5, n = Math.round(J - 2451545 + .0008 + lng / 360), s = n - lng / 360, M = (357.5291 + .98560028 * s) % 360, C = 1.9148 * Math.sin(M * r) + .02 * Math.sin(2 * M * r) + .0003 * Math.sin(3 * M * r), l = (M + C + 282.9372) % 360, tr = 2451545 + s + .0053 * Math.sin(M * r) - .0069 * Math.sin(2 * l * r), d = Math.asin(Math.sin(l * r) * Math.sin(23.44 * r)), h = Math.acos((Math.sin(-.833 * r) - Math.sin(lat * r) * Math.sin(d)) / (Math.cos(lat * r) * Math.cos(d))) / r, f = j => hm(((j - 2440587.5) * 1440 + 480) % 1440);
  return `日出 ${f(tr - h / 360)}　日落 ${f(tr + h / 360)}`; }
function wxText(J, x) {
  const s = span(x.call)?.s ?? 480, e0 = span(x.wrapt)?.s ?? 1080, e = e0 > s ? e0 : 1440, day = Date.parse(x.date + "T00:00:00+08:00"), T = [], sky = {}, rain = []; let mm = 0, thunder = false, till = 0;
  for (const q of J.properties.timeseries) { const t = (Date.parse(q.time) - day) / 6e4, a = q.data.next_1_hours, b = q.data.next_6_hours, len = a ? 60 : 360, k = a || b; if (t >= s - 30 && t <= e + 30) T.push(q.data.instant.details.air_temperature);
    if (!k || t + len <= s || t >= e || t < till) continue; till = t + len; const c = k.summary.symbol_code.replace(/_(day|night|polartwilight)$/, ""), n = k.details?.precipitation_amount || 0; mm += n; if (/thunder/.test(c)) thunder = true; if (n >= .1) rain.push([t, len]); const w = /clearsky/.test(c) ? "晴" : /^fair/.test(c) ? "晴時多雲" : /partlycloudy|showers/.test(c) ? "多雲" : /fog/.test(c) ? "有霧" : "陰"; sky[w] = (sky[w] || 0) + len; }
  if (!T.length || !Object.keys(sky).length) return ""; const lo = Math.round(Math.min(...T)), hi = Math.round(Math.max(...T)), w = Object.entries(sky).sort((a, b) => b[1] - a[1])[0][0];
  return [w, lo === hi ? `${lo}°C` : `${lo}–${hi}°C`, mm >= .2 ? `${rain[0]?.[1] === 60 && rain[0][0] > s ? hm(rain[0][0]) + " 起" : ""}可能下雨，約 ${mm < 1 ? "1 mm 以下" : Math.round(mm) + " mm"}` : "預報沒有雨", thunder && "可能打雷"].filter(Boolean).join("，"); }
const wxAuto = () => !p.wx || p.wx === p.wxauto; let wxT = 0, wxBusy = null;
async function weather(force) {
  if (window.claude || !p) return; const x = p, n = daysTo(x.date), w = townOf(x), key = [x.date, w?.name, x.call, x.wrapt].join("|"); if (!wxAuto()) return;
  const put = (a, k) => { if (p !== x) return; x.wx = x.wxauto = a; x.wxkey = k; x.wxat = a ? Date.now() : 0; touch("wx", "wxauto", "wxkey", "wxat"); if (document.activeElement !== $("wx")) $("wx").value = a; wxNote(); };
  if (n === null || n < 0 || n > 9 || !w) { if (x.wx && x.wxkey !== key && !(n < 0)) put("", key); return; }
  if (x.wx && x.wxkey === key && Date.now() - (x.wxat || 0) < (force ? 3.6e6 : 1.08e7)) return;
  if (wxBusy) return wxBusy; return wxBusy = (async () => { try { const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${w.at[0]}&lon=${w.at[1]}`, { signal: AbortSignal.timeout(6000) }); if (!r.ok) throw 0; const t = wxText(await r.json(), x); if (wxAuto()) put(t, key); wxErr = false; } catch (e) { wxErr = true; console.warn("weather", e); wxNote(); } wxBusy = null; })();
}
let wxErr = false;
function wxNote() {
  if (!p) return; const n = daysTo(p.date), w = townOf(p), d = new Date(p.wxat || 0); $("sun").textContent = sunOf(p);
  $("wxnote").textContent = window.claude ? "天氣要自己填，自動帶入只有網站版有。" : !p.date || n < 0 ? "" : !w ? "地址寫到縣市和區，例如「臺北市大安區」，會自動帶入天氣。" : !wxAuto() ? "天氣是自己填的，清空就會改回自動帶入。" : n > 9 ? "拍攝日前 9 天內會自動帶入預報。" : p.wx ? `${w.name}，${d.getMonth() + 1}/${d.getDate()} ${hm(d.getHours() * 60 + d.getMinutes())} 的預報，來自 ` : wxErr ? "暫時讀不到預報，等一下會再試。" : "";
  $("wxby").hidden = !(p.wx && wxAuto() && w && n >= 0 && n <= 9 && !window.claude);
}
for (const k of ["date", "addr", "place", "call", "wrapt", "wx"]) $(k).addEventListener("change", () => { wxNote(); clearTimeout(wxT); wxT = setTimeout(weather, 400); });
/* 輸出時才加上去的內容：流程裡的 cut 編號、日出日落、預報來源 */
function forOut(x) { x.flow = x.flow.map(r => { const n = p.flow.find(q => q.id === r.id), c = n ? cutLabel(n) : ""; return { ...r, what: [r.what, c].filter(Boolean).join("\n") }; }); x.sun = sunOf(x); if (x.wx && x.wx === x.wxauto) { const d = new Date(x.wxat); x.wx += `（MET Norway ${d.getMonth() + 1}/${d.getDate()} 預報）`; } return x; }

/* ---------- 貼上現有腳本 ---------- */
const role = h => { h = h.toLowerCase().replace(/\s/g, ""); if (!h || h.length > 14) return "";
  for (const [k, r] of [["broll", /b-?roll|空景|補拍/], ["size", /景別|鏡位|景框|shotsize|shottype|framing/], ["move", /運鏡|鏡頭運動|攝影機|camera|movement/], ["sec", /^時間|秒|時長|timecode|^tc$|^time$|duration|^length$/], ["snd", /收音|音效|現場音|^sfx$|sound/], ["no", /^鏡$|^cut|^no\.?$|^#$|編號|鏡號|序號|鏡次|^分鏡$|順序|^shot(#|no\.?)?$|^scene#$/], ["scene", /場景|地點|場次|location|^scene$|setting/], ["who", /人物|演員|角色|出鏡|talent|^cast$|character/], ["prop", /道具|服裝|^props?$|wardrobe/], ["line", /台詞|臺詞|旁白|口白|對白|字幕|^vo|聲音|文案|口播|dialogue|script|audio|narration|voice|subtitle/], ["note", /備註|附註|note|注意|remark|comment/], ["img", /參考圖|分鏡圖|圖片|^image$|reference/], ["shot", /畫面|說明|內容|鏡頭|描述|動作|visual|video|description|action/]]) if (r.test(h)) return k; return ""; };
const secs = t => { const v = (String(t).match(/\d+(?::\d+)*(?:\.\d+)?/g) || []).map(x => x.split(":").reduce((s, n) => s * 60 + +n, 0)); return v.length > 1 ? (v[1] > v[0] ? +(v[1] - v[0]).toFixed(1) : "") : v[0] || ""; };
function tsv(t) { const R = [[]]; let c = "", q = false; for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += x; i++; } else q = false; } else c += x; } else if (x === '"' && !c) q = true; else if (x === "\t") { R.at(-1).push(c); c = ""; } else if (x === "\n") { R.at(-1).push(c); c = ""; R.push([]); } else if (x !== "\r") c += x; } R.at(-1).push(c); return R; }
function fromRows(R) {
  let map = null; const out = [];
  for (const r of R) {
    const m = r.map(role), hit = new Set(m.filter(Boolean));
    if (hit.size >= 2 && (hit.has("shot") || hit.has("line"))) { map = m; continue; }
    if (!map) continue;
    const c = {}; r.forEach((v, i) => { const k = map[i]; v = v.trim(); if (!k || k === "no" || k === "img" || !v) return; if (k === "sec") c.sec = String(secs(v)); else c[k] = c[k] ? c[k] + "\n" + v : v; });
    if (Object.keys(c).some(k => k !== "sec")) out.push(newCut(c));
  }
  return out;
}
/* 企劃文字：【段落】＋「0–3 秒」＋「畫面：」「字幕：」 */
let doc = null;
const TIME = /^(\d+(?:\.\d+)?)\s*[-–—~～至]\s*(\d+(?:\.\d+)?)\s*(?:秒|s|sec)\s*(?:[｜|：:]?\s*(.*))?$/i, CLOCK = /^(\d{1,2}:\d{2}(?:\s*[-–—~～至]\s*\d{1,2}:\d{2})?)\s*[｜|：:]?\s*(.*)$/;
/* 企劃裡「語氣：」「大綱：」這類短標題，放進對應欄位 */
const planKey = t => { t = t.trim(); const M = { brief: /^(企劃)?目的$/, outline: /^(故事|影片|內容)?大綱$|^劇情$/, msg: /^核心(訊息|概念)?$|^主題$/, aud: /^(目標)?(觀眾|受眾|客群|族群|TA)$/i, hook: /^(開頭|開場)(三秒|鉤子)?$|^hook$/i, body: /^中段(安排)?$/, cta: /^(結尾|行動呼籲|CTA)$/i, tone: /^(語氣|調性|氛圍|風格)$/, look: /^(視覺|色調|畫面風格|視覺風格)$/, music: /^(聲音|音樂|音效|配樂|BGM)$/i, caption: /^(字幕|字卡)$/, ref: /^參考(影片|資料|連結)?$/, product: /^(產品|商品|服務)$/, must: /^(必講|必講重點|必提|重點)$/, mshot: /^必拍(畫面)?$/, avoid: /^(禁忌|不能說|注意事項|避免)$/, promo: /^(優惠|活動|優惠活動)$/, legal: /^(警語|法規)$/, hash: /^(標籤|hashtags?|標記)$/i, spec: /^(交付|規格|交付內容|交付規格)$/, lic: /^授權(範圍)?$/ }; return Object.keys(M).find(k => M[k].test(t)); };
function fromDoc(text) {
  const rows = text.split(/\r?\n/).map(x => x.trim()).filter(x => x && !/^[━─—\-=＝_*]{3,}$/.test(x));
  if (rows.filter(x => TIME.test(x)).length < 2) return null;
  const secs = [{ t: "", b: [] }]; rows.forEach(x => { const m = /^【(.+)】$/.exec(x); m ? secs.push({ t: m[1], b: [] }) : secs.at(-1).b.push(x); });
  const d = { title: "", call: "", date: "", addr: "", brief: "", memo: "", parts: [], cuts: [], flow: [], asks: [], cast: [] }, brief = [], memo = [];
  const put = (k, v) => d[k] = d[k] ? d[k] + "\n" + v : v;
  secs.forEach(({ t, b }) => {
    if (b.some(x => TIME.test(x))) {
      const [a, ...n] = t.split(/[｜|]/), part = newPart({ name: (n.join("｜") || a).trim() }); let c = null, last = null;
      for (const x of b) {
        const m = TIME.exec(x), kv = /^([^：:]{1,8})[：:]\s*(.*)$/.exec(x);
        if (m) { c = newCut({ part: part.id, sec: String(+(m[2] - m[1]).toFixed(1)), scene: (m[3] || "").trim() }); d.cuts.push(c); last = null; continue; }
        const P = kv && [["cover", /^封面/], ["copy", /^文案/], ["pin", /置頂|留言/], ["head", /^標題/], ["who", /^主角|^人物|^演員/], ["len", /長度|片長|秒數/], ["point", /賣點|重點/]].find(r => r[1].test(kv[1]));
        const C = kv && role(kv[1]);
        if (c && C && !/^(cover|copy|pin)$/.test(P?.[0])) { c[C] = c[C] ? c[C] + "\n" + kv[2] : kv[2]; last = [c, C]; }
        else if (P) { part[P[0]] = kv[2]; last = [part, P[0]]; }
        else if (last) last[0][last[1]] += "\n" + x;
        else if (!c) part.point += (part.point ? "\n" : "") + x; else c.note += (c.note ? "\n" : "") + x;
      }
      d.parts.push(part);
    } else if (/流程|時間表|rundown/i.test(t)) {
      let side = false;
      for (const x of b) { const m = CLOCK.exec(x); if (m) { side = false; d.flow.push({ id: uid(), time: m[1].replace(/\s/g, ""), what: m[2].trim() }); } else if (/^[・•·\-]/.test(x) && !side && d.flow.length) d.flow.at(-1).what += "\n" + x; else { if (!/^[・•·\-]/.test(x)) { side = true; if (memo.length) memo.push(""); } memo.push(x); } }
    } else if (/確認|待辦|問題/.test(t)) b.forEach(x => d.asks.push({ id: uid(), t: x.replace(/^(?:\d+[.、)]|[・•·\-])\s*/, "") }));
    else if (!t) { d.title = (b[0] || "").split(/[｜|]/)[0].trim(); brief.push(...b.slice(1)); const h = b[0] || "", k = /(\d{1,2}):(\d{2})/.exec(h), w = /(?:週|周|星期|禮拜)([一二三四五六日天])/.exec(h);
      if (k) d.call = k[1].padStart(2, "0") + ":" + k[2];
      if (w) { const n = new Date(); n.setDate(n.getDate() + ("日一二三四五六".indexOf(w[1].replace("天", "日")) - n.getDay() + 7) % 7); d.date = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; } }
    else if (/演員|角色|人物表/.test(t)) b.forEach(x => { const m = /^(?:[・•·\-]\s*)?([^：:]{1,12})[：:]\s*(.*)$/.exec(x); d.cast.push({ id: uid(), role: m ? m[1] : "", name: m ? m[2] : x.replace(/^[・•·\-]\s*/, "") }); });
    else if (/設定|方向|概念|企劃/.test(t)) b.forEach(x => { const m = /^(?:[・•·\-]\s*)?([^：:]{1,8})[：:]\s*(.+)$/.exec(x), k = m && planKey(m[1]); if (k && k !== "brief") put(k, m[2]); else brief.push(k ? m[2] : x); });
    else if (planKey(t)) planKey(t) === "brief" ? brief.push(...b) : put(planKey(t), b.join("\n"));
    else { if (memo.length) memo.push(""); memo.push(t, ...b); }
  });
  d.brief = brief.join("\n"); d.memo = memo.join("\n");
  d.addr = (/[\u4e00-\u9fff]{2,}[路街](?:[一二三四五六七八九十]段)?\s*\d+(?:-\d+)?\s*號/.exec(text) || [""])[0];
  if (d.parts.length === 1) { const a = d.parts[0]; d.target = String(goalOf(a.len) || ""); d.title = a.head || d.title; d.brief = [d.brief, a.point].filter(Boolean).join("\n"); }
  return d;
}
function mergeDoc(d) {
  const old = clone(p), has = c => ["shot", "line", "broll", "snd", "note", "img"].some(k => c[k]), one = d.parts.length === 1 && !p.parts.length && !p.cuts.some(has);
  p.cuts = p.cuts.filter(has);
  if (!one && !p.parts.length && p.cuts.length) { const a = newPart({ head: p.title, len: p.target ? p.target + " 秒" : "" }); p.parts.push(a); p.cuts.forEach(c => c.part = a.id); }
  if (one) d.cuts.forEach(c => c.part = ""); else p.parts.push(...d.parts);
  p.cuts.push(...d.cuts); p.flow.push(...d.flow); p.asks.push(...d.asks); p.cast.push(...d.cast); p.crew.push(...(d.crew || [])); p.gear.push(...(d.gear || []));
  const ks = ["cuts", "parts", "flow", "asks", "cast", "crew", "gear"];
  for (const k of ["title", "client", "kind", "platform", "ratio", "due", "place", "call", "wrapt", "park", "wx", "ver", "date", "addr", "memo", "target", ...PLAN.flatMap(x => x[2].map(f => f[0]))]) if (d[k] && !p[k]) { p[k] = d[k]; ks.push(k); }
  touch(...ks); draw(); scrollTo(0, 0);
  if (!p.cuts.length) p.cuts.push(newCut());
  if (d.parts.length || !d.cuts.length) { p.fields = KEYS.filter(k => fieldsOf(old).includes(k) || filled(p, k)); ks.push("fields"); touch("fields"); draw(); }
  toast("企劃放進來了", undoer(old));
}
let pasted = [];
const pinfo = (n, how) => { $("pinfo").textContent = n ? `讀到 ${n} 顆 cut（${how}）` : ""; $("pgo").disabled = !n; };
function readText() {
  const t = $("pt").value; pasted = []; doc = fromDoc(t);
  if (doc) { const n = [doc.parts.length > 1 && doc.parts.length + " 支影片", doc.cuts.length + " 顆 cut", doc.flow.length && doc.flow.length + " 段流程", doc.asks.length && doc.asks.length + " 項待確認"].filter(Boolean); pasted = doc.cuts; $("pinfo").textContent = "讀到 " + n.join("、"); $("pgo").disabled = false; return; }
  if (t.includes("\t")) { pasted = fromRows(tsv(t)); if (pasted.length) return pinfo(pasted.length, "依表頭分欄"); }
  pasted = t.split(/\n+/).map(x => x.trim()).filter(Boolean).map(line => newCut({ line })); pinfo(pasted.length, "沒有讀到表頭，一行一顆，放在台詞");
}
$("pt").oninput = readText;
$("pt").onpaste = e => {
  const h = e.clipboardData.getData("text/html"); if (!/<table/i.test(h)) return;
  const d = new DOMParser().parseFromString(h, "text/html"); d.querySelectorAll("br").forEach(b => b.replaceWith("\n")); d.querySelectorAll("p,li,div").forEach(b => b.append("\n"));
  const R = [...d.querySelectorAll("tr")].map(tr => [...tr.cells].map(c => c.textContent.replace(/[ \t\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim())), got = fromRows(R);
  if (!got.length) return;
  e.preventDefault(); $("pt").value = R.map(r => r.join("｜").replace(/\n/g, " ")).join("\n"); doc = null; pasted = got; pinfo(got.length, "依表頭分欄");
};
$("paste").onclick = () => { $("pt").hidden = false; $("pt").value = ""; $("pfile").value = ""; doc = null; pasted = []; pinfo(0); $("d-paste").returnValue = ""; $("d-paste").showModal(); };
$("d-paste").onclose = () => { if ($("d-paste").returnValue !== "go" || (!doc && !pasted.length)) return; if (doc) return mergeDoc(doc); const empty = c => !["shot", "line", "broll", "snd", "note", "img"].some(k => c[k]); const old = clone(p); p.cuts = [...p.cuts.filter(c => !empty(c)), ...pasted.map(c => ({ ...c, part: p.parts.at(-1)?.id || "" }))]; touch("cuts"); draw(); toast(`加入 ${pasted.length} 顆 cut`, undoer(old)); };

/* ---------- 讀檔案：Word、Excel、Google 下載的檔案 ---------- */
const ymd = t => { let m = /(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/.exec(t); if (!m && (m = /(\d{1,2})\s*[\/\-月]\s*(\d{1,2})/.exec(t))) m = [0, new Date().getFullYear(), m[1], m[2]]; return m && m[2] <= 12 && m[3] <= 31 ? `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}` : ""; };
const infoKey = t => { t = t.replace(/[\s：:]/g, ""); const M = { title: /^(片名|影片名稱|影片標題|標題|專案名稱|案名|案件名稱|title)$/i, client: /^(客戶|品牌|客戶名稱|品牌名稱|業主|合作品牌)$/, kind: /^(影片)?類型$/, platform: /^(上線|上架|發布|發佈|投放)?平台$/, ratio: /^(影片|畫面)?(比例|尺寸)$/, target: /^(影片)?(片長|長度|秒數|目標秒數|總長|影片長度)$/, date: /^(拍攝)?日期$|^拍攝日$|^拍攝時間$/, due: /^(交片|交件|截稿)(日|日期)?$/, pub: /^(上片|上線|上架|發布|發佈)(日|日期|時間)$/, call: /^(集合|通告|到場)(時間)?$/, place: /^(拍攝)?(地點|場地)$/, addr: /^地址$/, contact: /^(客戶)?窗口$|^聯絡人$/, cast: /^(演員|人物|出演)(表)?$/ }; return Object.keys(M).find(k => M[k].test(t)) || planKey(t); };
/* 這裡輸出的 Word，改完再放回來：標題和表頭都認得，照原本的欄位一一放回去 */
function fromOurs(blocks) {
  const H = blocks.filter(b => b.head).map(b => b.p), known = /^(基本資訊|企劃內容|風格|品牌要求|交付|演員|通告|流程|聯絡人|場景整理|演出|B-roll 清單|道具服裝|器材|待確認|備忘|分鏡|第.{1,3}支(｜.*)?)$/s;
  if (!blocks[0]?.head || known.test(H[0]) || H.slice(1).filter(h => known.test(h)).length < Math.max(1, (H.length - 1) * .6)) return null;
  const shot = blocks.filter(b => b.rows && b.rows[0].length > 3 && /畫面|台詞|旁白|字幕/.test(b.rows[0].join())), mine = b => ["Cut", "時間", "畫面"].every(x => b.rows[0].some(c => c.trim() === x)) && b.rows[0].some(c => c.trim() === "台詞、字幕");
  if (shot.length ? !shot.every(mine) : !/^(基本資訊|企劃內容)$/.test(H[1])) return null;
  const d = { title: H[0], parts: [], cuts: [], flow: [], asks: [], cast: [], crew: [], gear: [], memo: "" }, txt = s => String(s || "").replace(/\u0001.*?\u0002|\u0003/g, "").trim(), memo = t => { if (t) d.memo = d.memo ? d.memo + "\n" + t : t; };
  const KV = { 客戶: "client", 影片類型: "kind", 平台: "platform", 比例: "ratio", 交片日: "due", 版本: "ver", 拍攝日: "date", 集合: "call", 預計收工: "wrapt", 地點: "place", 地址: "addr", "停車、進場": "park", 天氣: "wx" }, dates = ["due", "date"]; PLAN.forEach(x => x[2].forEach(a => { KV[a[1]] = a[0]; if (a[3] === "date") dates.push(a[0]); }));
  const PL = Object.fromEntries(PF.map(([k, n]) => [n, k])), LIST = { 演員: ["cast", { 角色: "role", 姓名: "name", 造型: "look", 說明: "desc" }], 流程: ["flow", { 時間: "time", 內容: "what" }], 聯絡人: ["crew", { 職務: "role", 姓名: "name", 電話: "phone", 時間: "time" }] }, CUT = { 場景: "scene", 景別: "size", 運鏡: "move", 畫面: "shot", "台詞、字幕": "line" }, LB = { 收音: "snd", "B-roll": "broll", 備註: "note", 人物: "who", 道具: "prop" };
  const putCell = (c, k, v, one) => { let at = k; v.split("\n").forEach(l => { const m = /^(收音|B-roll|備註|人物|道具)[：:]\s*(.*)$/.exec(l); if (m) { at = LB[m[1]]; l = m[2]; } else if (!at) at = one || "note"; if (l) c[at] = c[at] ? c[at] + "\n" + l : l; }); };
  let sec = "", part = null; const mk = () => { if (part && !d.parts.includes(part)) d.parts.push(part); };
  blocks.slice(1).forEach(b => {
    if (b.head) { sec = b.p; part = null; const m = /^第.{1,3}支(?:｜([\s\S]*))?$/.exec(sec); if (m) { part = newPart({ head: m[1] || "" }); mk(); } return; }
    if (/^(場景整理|演出|B-roll 清單|道具服裝)$/.test(sec)) return; /* 這幾項會自動整理 */
    if (b.p) { if (sec === "待確認") d.asks.push({ id: uid(), ok: /^☑/.test(b.p), t: b.p.replace(/^[☐☑]\s*/, "") }); else if (sec === "器材") d.gear.push({ id: uid(), ok: /^☑/.test(b.p), t: b.p.replace(/^[☐☑]\s*/, "") }); else memo(b.p); return; }
    const R = b.rows, h = R[0].map(txt);
    if (h.includes("Cut") && (h.includes("畫面") || h.includes("台詞、字幕"))) { R.slice(1).forEach(r => { const c = {}; if (part) c.part = part.id; r.forEach((raw, i) => { const im = /\u0001(.*?)\u0002/.exec(raw), v = txt(raw), k = h[i]; if (im) c.img ||= im[1]; if (!v || k === "Cut" || k === "參考圖") return; if (k === "時間") c.sec = String(secs(v)); else if (CUT[k]) putCell(c, CUT[k], v); else { const n = k.split("、"); if (n.every(x => LB[x])) putCell(c, "", v, LB[n[0]]); else putCell(c, "note", k ? k + "：" + v : v); } }); if (Object.keys(c).some(k => !["part", "sec"].includes(k))) d.cuts.push(newCut(c)); }); return; }
    if (LIST[sec]) { const [k, M] = LIST[sec], has = h.some(x => M[x]); R.slice(has ? 1 : 0).forEach(r => { const o = { id: uid() }; r.forEach((c, i) => { const f = has ? M[h[i]] : Object.values(M)[i]; if (f && txt(c)) o[f] = txt(c); }); if (Object.keys(o).length > 1) d[k].push(o); }); return; }
    if (sec === "待確認" || sec === "器材") return R.forEach(r => { const c = r.map(txt), ok = c[0] === "☑", t = c.filter(x => x && !/^[☐☑]$/.test(x)).join(" ").replace(/^[☐☑]\s*/, ""); if (t) d[sec === "器材" ? "gear" : "asks"].push({ id: uid(), ok, t }); });
    R.forEach(r => { const k = txt(r[0]), v = r.slice(1).map(txt).filter(Boolean).join("\n"); if (!v) return memo(k); if (part && PL[k]) return part[PL[k]] = v; if (k === "片長" || k === "日出、日落" || (k === "天氣" && /（MET Norway/.test(v))) return; const f = KV[k]; if (!f) return memo(k + "：" + v); d[f] = dates.includes(f) ? ymd(v) : ["call", "wrapt"].includes(f) ? (/(\d{1,2}):(\d{2})/.exec(v) || [""])[0].padStart(5, "0") : v; if (!d[f]) memo(k + "：" + v); });
  });
  /* 流程裡的「Cut 1、3」接回新的 cut */
  const L = labels(d); d.flow.forEach(r => { const m = /(?:^|\n)Cut ([\d\-、]+)$/.exec(r.what || ""); if (!m) return; const ids = m[1].split("、").map(n => d.cuts[L.indexOf(n)]?.id).filter(Boolean); if (ids.length) { r.cuts = ids; r.what = r.what.slice(0, m.index); } });
  return d;
}
function fromBlocks(blocks) {
  blocks = blocks.map(b => b.rows ? { ...b, rows: b.rows.map(r => r.map(c => c.replace(/\n{2,}/g, "\n"))) } : b);
  const d = { title: "", parts: [], cuts: [], flow: [], asks: [], cast: [], crew: [], gear: [], brief: "", memo: "" }, txt = s => String(s || "").replace(/\u0001.*?\u0002|\u0003/g, "").trim(), add = (k, v) => { if (v) d[k] = d[k] ? d[k] + "\n" + v : v; };
  const strip = x => x.replace(/^(?:\d+[.、)]|[・•·●\-*])\s*/, ""), bare = x => x.replace(/^[【\[（(]|[】\]）)：:]$/g, "").replace(/^(?:[一二三四五六七八九十]+|\d+)[、.．]\s*/, "").trim();
  const kv = (k, v, f = infoKey(k)) => { v = txt(v); if (!f || !v) return false;
    if (["date", "due", "pub"].includes(f)) { const t = /(\d{1,2}):(\d{2})/.exec(v), y = ymd(v); if (f === "date" && t && !d.call) d.call = t[1].padStart(2, "0") + ":" + t[2]; if (y) d[f] = y; else add("memo", k + "：" + v); }
    else if (f === "call") { const t = /(\d{1,2}):(\d{2})/.exec(v); t ? d.call = t[1].padStart(2, "0") + ":" + t[2] : add("memo", k + "：" + v); }
    else if (f === "ratio") d.ratio = /9\s*[:：]\s*16|直/.test(v) ? "9:16 直式" : /16\s*[:：]\s*9|橫/.test(v) ? "16:9 橫式" : /4\s*[:：]\s*5/.test(v) ? "4:5" : /1\s*[:：]\s*1/.test(v) ? "1:1" : "";
    else if (f === "target") { const m = /(\d+)\s*分(?:鐘)?\s*(\d+)?/.exec(v); d.target = String(m ? m[1] * 60 + +(m[2] || 0) : goalOf(v) || ""); }
    else if (f === "cast") v.split(/[、,，\n]/).filter(Boolean).forEach(n => d.cast.push({ id: uid(), role: "", name: n.trim() }));
    else if (f === "title") d.title ||= v; else add(f, v); return true; };
  let sec = "", name = "";
  const kindOf = t => /流程|時間表|rundown|通告/i.test(t) ? "flow" : /待確認|確認事項|待辦|要確認/.test(t) ? "asks" : /器材/.test(t) ? "gear" : /演員|角色|人物/.test(t) ? "cast" : /工作人員|聯絡|劇組/.test(t) ? "crew" : infoKey(t) || "";
  const line = x => { const m = /^([^：:\n]{1,10})[：:]\s*([\s\S]+)$/.exec(strip(x)), c = CLOCK.exec(x); if (sec === "flow" && c) return d.flow.push({ id: uid(), time: c[1].replace(/\s/g, ""), what: c[2].trim() });
    if (sec === "flow" && d.flow.length) return d.flow.at(-1).what += "\n" + x; if (sec === "asks") return d.asks.push({ id: uid(), t: strip(x) }); if (sec === "gear") return split(strip(x)).forEach(t => d.gear.push({ id: uid(), t }));
    if (sec === "cast") return d.cast.push({ id: uid(), role: m ? m[1] : "", name: m ? m[2] : strip(x) }); if (m && !(/^https?$/.test(m[1])) && kv(m[1], m[2])) return; if (sec && sec !== "title" && sec !== "crew") { if (!kv(name, x, sec)) add("memo", x); } else add("memo", x); };
  const listTable = (rows, k) => { /* 流程、演員、聯絡人這類表格 */
    const T = { flow: [["time", /時間|time/i], ["what", /內容|流程|事項|項目|做什麼|說明/]], cast: [["role", /角色|身分/], ["name", /姓名|演員|名字/], ["look", /造型|服裝/], ["desc", /個性|說明|備註|描述/]], crew: [["role", /職務|職稱|工作|角色/], ["name", /姓名|名字|人員/], ["phone", /電話|手機|聯絡/], ["time", /時間/]], gear: [["t", /器材|名稱|項目|品項/]], asks: [["t", /事項|內容|問題|項目/]] }[k];
    let map = rows[0].map(c => T.find(x => x[1].test(txt(c)))?.[0]); const headed = map.filter(Boolean).length >= Math.min(2, T.length) && !CLOCK.test(txt(rows[0][0])); if (!headed) map = rows[0].map((_, i) => T[i]?.[0]);
    rows.slice(headed ? 1 : 0).forEach(r => { const o = { id: uid() }, rest = []; r.forEach((c, i) => { c = txt(c); if (!c) return; if (map[i]) o[map[i]] = o[map[i]] ? o[map[i]] + "\n" + c : c; else if (k === "flow") rest.push(c); }); if (rest.length) o.what = [o.what, ...rest].filter(Boolean).join("\n"); if (Object.keys(o).length > 1) d[k].push(o); }); };
  const isHead = r => { const m = r.map(c => role(txt(c))), h = new Set(m.filter(Boolean)); return h.size >= 2 && (h.has("shot") || h.has("line")) ? m : null; };
  const nice = t => t && !/^(分鏡|腳本|分鏡表|分鏡腳本|腳本表|拍攝腳本|影片腳本|工作表\d*|sheet\d*|shot ?list|storyboard)$/i.test(t) ? t : "";
  blocks.forEach(b => {
    if (b.p) { const one = !b.p.includes("\n") && b.p.length <= 30, t = bare(b.p), wrap = /^【.+】$/.test(b.p), k = one && !/[：:].+/.test(b.p) ? kindOf(t) : "";
      if (!d.title && (b.head || (one && !k)) && !d.cuts.length && !/[：:]/.test(b.p)) { d.title = t; sec = ""; return; }
      if (b.head || wrap || k || (one && /^第.{1,3}支/.test(t))) { sec = k && k !== "title" ? k : ""; name = k ? name : t; if (k && t.length > 12) line(b.p); return; }
      return b.p.split("\n").forEach(x => x.trim() && line(x.trim())); }
    const R = b.rows, k0 = b.name ? kindOf(b.name) : sec; let map = null, tops = [], part = null, last = [], pre = [];
    const clocks = R.filter(r => { const m = CLOCK.exec(txt(r[0])); return m && parseInt(m[1]) >= 5; }).length;
    const flush = () => { if (!pre.length) return; const l = ["flow", "cast", "crew", "gear", "asks"].includes(k0) ? k0 : clocks > pre.length / 2 ? "flow" : ""; if (l) listTable(pre, l); else pre.forEach(r => { const c = r.map(txt).filter(Boolean); if (!c.length) return; if (c.length === 1) { const m = /^([^：:\n]{1,10})[：:]\s*([\s\S]+)$/.exec(c[0]); if (!(m && kv(m[1], m[2]))) { if (!d.title) d.title = c[0].split("\n")[0]; else if (c[0].length <= 30) name = c[0]; else add("memo", c[0]); } }
        else for (let i = 0; i < c.length; i += 2) if (!(c[i + 1] && kv(c[i], c[i + 1]))) add("memo", c.slice(i, i + 2).join("：")); }); pre = []; };
    const shots = R.some(r => { const m = isHead(r); return m && (m.filter(Boolean).length > 2 || m.includes("line")); });
    if (!shots && (clocks > R.length / 2 || k0 === "flow")) { pre = R; return flush(); }
    R.forEach((r, n) => {
      const m = isHead(r); if (m) { flush(); if (!map || name) part = null; map = m; tops = r.map(txt); last = []; return; }
      if (!map) return pre.push(r);
      const full = r.map(txt).filter(Boolean); if (full.length === 1 && (R[n + 1] && isHead(R[n + 1]) || /^第.{1,3}支/.test(full[0]))) { name = full[0]; part = null; return; }
      const c = {}, extra = []; r.forEach((raw, i) => { const k = map[i]; if (raw === "\u0003") raw = ["scene", "who"].includes(k) ? last[i] || "" : ""; else last[i] = raw; const im = /\u0001(.*?)\u0002/.exec(raw); if (im && !c.img) c.img = im[1]; const v = txt(raw); if (k === "no" || k === "img" || !v) return; if (!k) { if (tops[i]) extra.push(tops[i] + "：" + v); return; } if (k === "sec") c.sec = String(secs(v)); else c[k] = c[k] ? c[k] + "\n" + v : v; });
      if (!Object.keys(c).some(k => !["sec", "scene", "who"].includes(k))) return; if (extra.length) c.note = [c.note, ...extra].filter(Boolean).join("\n");
      if (/^(合計|總計|總長|total)/i.test(full[0]) ) return;
      if (!part) { part = newPart({ head: (nice(name) || nice(b.name) || "").replace(/^第[一二三四五六七八九十\d]{1,3}支(影片)?\s*[｜|：:、\-—]?\s*/, "") }); d.parts.push(part); name = ""; }
      d.cuts.push(newCut({ ...c, part: part.id }));
    });
    flush(); if (!b.name) sec = "";
  });
  if (d.parts.length === 1) { d.title ||= d.parts[0].head; } return d;
}
async function readFile(f) {
  const r = await DeskRead(f); let d = null, n = 0;
  if (r.text !== undefined) { d = fromDoc(r.text); if (!d) { const R = r.csv ? csv(r.text) : r.text.includes("\t") ? tsv(r.text) : null; d = R ? fromBlocks([{ rows: R.filter(x => x.some(c => c.trim())), name: "" }]) : null; } if (!d?.cuts.length && !r.csv) return { text: r.text }; }
  else { const flat = r.blocks.every(b => b.p) && r.blocks.map(b => b.p).join("\n"); d = fromOurs(r.blocks) || flat && fromDoc(flat) || fromBlocks(r.blocks); if (flat && !d.cuts.length && !d.parts.length) return { text: flat, d }; }
  for (const c of d.cuts) if (c.img) try { c.img = (await shrink(await r.img(c.img), 1400)).toDataURL("image/jpeg", .85); n++; } catch { c.img = ""; }
  d.pics = n; if (!d.title) d.title = f.name.replace(/\.[^.]+$/, ""); return { d };
}
const csv = t => { const R = [[]]; let c = "", q = false; for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += x; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === ",") { R.at(-1).push(c); c = ""; } else if (x === "\n") { R.at(-1).push(c); c = ""; R.push([]); } else if (x !== "\r") c += x; } R.at(-1).push(c); return R; };
const count = d => [d.parts.length > 1 && d.parts.length + " 支影片", d.cuts.length && d.cuts.length + " 顆 cut", d.pics && d.pics + " 張參考圖", d.flow.length && d.flow.length + " 段流程", d.cast.length && d.cast.length + " 位演員", d.asks.length && d.asks.length + " 項待確認"].filter(Boolean).join("、") || "企劃內容";
const upIn = async d => { if (db && assets) await upPics(d); };
/* 編輯中：放進視窗裡先看讀到什麼，再加入 */
async function takeFile(f) {
  if (!$("d-paste").open) $("paste").onclick();
  doc = null; pasted = []; $("pgo").disabled = true; $("pt").hidden = false; $("pinfo").textContent = "讀取中…";
  try { const { d, text } = await readFile(f); if (text !== undefined && !(d && d.cuts.length)) { $("pt").value = text; readText(); return; }
    $("pinfo").textContent = d.pics ? "圖片整理中…" : ""; await upIn(d); doc = d; $("pt").hidden = true; $("pinfo").textContent = `${f.name}：讀到 ${count(d)}`; $("pgo").disabled = false; }
  catch (e) { console.error(e); $("pinfo").textContent = e.say || "這個檔案讀不到，請重新存一次再試。"; }
}
/* 首頁：一個檔案變成一支新腳本 */
async function newFrom(f) {
  toast(`正在讀「${f.name}」…`);
  try { let { d, text } = await readFile(f); if (!d?.cuts.length && text !== undefined) d = { title: f.name.replace(/\.[^.]+$/, ""), parts: [], flow: [], asks: [], cast: [], cuts: text.split(/\n+/).map(x => x.trim()).filter(Boolean).map(line => newCut({ line })) };
    await upIn(d); await create(); mergeDoc(d); show(d.cuts.length ? "write" : "plan"); toast(`讀好了：${count(d)}`); }
  catch (e) { console.error(e); toast(e.say || "這個檔案讀不到，請重新存一次再試。"); }
}
$("pfile").onchange = () => { const f = $("pfile").files[0]; $("pfile").value = ""; if (f) takeFile(f); };
$("fromfile").onclick = $("fromfile2").onclick = () => $("newfile").click();
$("newfile").onchange = async () => { const a = [...$("newfile").files]; $("newfile").value = ""; for (const f of a) await newFrom(f); };
const files = e => e.dataTransfer?.types.includes("Files");
addEventListener("dragover", e => { if (files(e)) e.preventDefault(); });
addEventListener("drop", async e => { if (!files(e) || e.defaultPrevented) return; e.preventDefault(); const a = [...e.dataTransfer.files].filter(f => !/^image\//.test(f.type)); if (!a.length || !$("help").hidden || document.querySelector("dialog[open]:not(#d-paste)")) return; if (p) takeFile(a[0]); else for (const f of a) await newFrom(f); });

/* ---------- 更多 ---------- */
$("more").onclick = () => { $("d-more").returnValue = ""; $("d-more").showModal(); };
$("d-more").onclose = async () => {
  const v = $("d-more").returnValue;
  if (v === "help") goHelp(true);
  if (v === "dup") { const d = clone(p); delete d.id; create({ ...d, title: (p.title || "未命名腳本") + "（複製）", got: [], createdAt: Date.now(), updatedAt: Date.now() }); toast("複製好了，現在在新的這支"); }
  if (v === "del") { $("delname").textContent = p.title || "未命名腳本"; $("d-del").returnValue = ""; $("d-del").showModal(); }
  if (v === "copy") {
    const H = ["cut", "時間", "畫面", "台詞", "B-roll", "備註"], L = labels(p); let t = 0, last;
    const R = p.cuts.map((c, i) => { if (c.part !== last) { t = 0; last = c.part; } const s = secOf(c), a = t; t += s; return [L[i], s ? `${a}-${t}s` : "", [[c.size, c.move].filter(Boolean).join("、"), c.shot].filter(Boolean).join("\n"), c.line, lines(c.broll).join("；"), [c.snd && "收音：" + c.snd, c.note, c.prop && "道具：" + c.prop].filter(Boolean).join("\n")]; });
    const html = `<table>${[H, ...R].map(r => `<tr>${r.map(x => `<td>${esc(x).replace(/\n/g, "<br>")}</td>`).join("")}</tr>`).join("")}</table>`, plain = [H, ...R].map(r => r.map(x => String(x ?? "").replace(/\s*\n\s*/g, " ")).join("\t")).join("\n");
    try { try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) })]); } catch { await navigator.clipboard.writeText(plain); } toast("分鏡表複製好了，到拍攝清單選「直接貼上」"); }
    catch { toast("瀏覽器不讓這個頁面複製，請改用輸出的 PDF 導入"); }
  }
};
$("d-del").onclose = () => { if ($("d-del").returnValue !== "go") return; const id = p.id; dirty = {}; clearTimeout(timer); all = all.filter(x => x.id !== id); p = null; open(null); if (db) write(() => db.doc("projects/" + id).delete()); else localSave(); };

/* ---------- 輸出 PDF、Word、PPT ---------- */
const SEC = { info: "基本資訊", plan: "企劃內容", cast: "演員", style: "風格", brand: "品牌要求", deliver: "交付", script: "分鏡", cam: "景別、運鏡", pic: "參考圖", note: "收音、B-roll、備註", tags: "場景、人物、道具", call: "通告", flow: "流程", scene: "場景整理", broll: "B-roll 清單", prop: "道具服裝", who: "演出", gear: "器材", crew: "聯絡人", asks: "待確認", memo: "備忘" };
const CLIENT = ["info", "plan", "cast", "style", "brand", "deliver", "script", "cam", "pic"];
let opt = { sec: Object.keys(SEC), dir: "landscape", foot: "霂影像 MOVE Film Production", ...(LS.get("scriptdesk-pdf") || {}) };
if (!opt.seen) opt.sec = [...new Set([...opt.sec, "plan", "cast", "style", "brand", "deliver", "cam"])];
$("opts").innerHTML = Object.entries(SEC).map(([k, n]) => `<label><input type="checkbox" id="o-${k}" value="${k}">${n}</label>`).join("");
const putOpt = () => { for (const k in SEC) $("o-" + k).checked = opt.sec.includes(k); $("o-dir").value = opt.dir; $("o-foot").value = opt.foot; };
const readOpt = () => { opt = { sec: Object.keys(SEC).filter(k => $("o-" + k).checked), dir: $("o-dir").value, foot: $("o-foot").value, seen: 2 }; LS.set("scriptdesk-pdf", opt); };
$("pdfset").onclick = () => { putOpt(); $("d-pdf").returnValue = ""; $("d-pdf").showModal(); };
$("d-pdf").addEventListener("change", readOpt); $("d-pdf").addEventListener("input", readOpt);
$("d-pdf").onclick = e => { const b = e.target.closest("[data-pre]"); if (b) { opt.sec = b.dataset.pre === "client" ? CLIENT : Object.keys(SEC); putOpt(); readOpt(); } };
$("d-pdf").onclose = () => { const v = $("d-pdf").returnValue; if (v) output(v); };
const OUT = { pdf: "PDF", docx: "Word", pptx: "PPT" }, outs = Object.keys(OUT);
outs.forEach(k => $(k).onclick = () => output(k));
let missFor = ""; $("d-miss").onclose = () => { const v = $("d-miss").returnValue; if (v === "go") output(missFor, true); else if (v === "back") { show("sum"); $("s-flow").closest("section").scrollIntoView({ block: "center" }); } };
async function output(kind, sure) {
  if (!opt.sec.length) return toast("輸出內容一項都沒選");
  const u = opt.sec.includes("flow") ? unset(p) : []; if (u.length && !sure) { missFor = kind; $("misst").textContent = "Cut " + u.join("、"); $("d-miss").returnValue = ""; return $("d-miss").showModal(); }
  const b = $(kind), was = b.textContent, N = OUT[kind], lock = v => outs.forEach(k => $(k).disabled = v); if (b.disabled) return; lock(true);
  if (opt.sec.includes("call")) await weather(true);
  const x = forOut(clone(p)); if (!fieldsOf(x).includes("cast")) x.cast = []; flush();
  try {
    const pics = {}; let miss = 0;
    if (opt.sec.includes("script") && opt.sec.includes("pic")) await Promise.all(x.cuts.filter(c => c.img).map(async c => { const r = await picData(c.img); if (r) pics[c.id] = r; else miss++; }));
    const o = { ...opt, sec: new Set(opt.sec), pics, PLAN: planOf(x), gather: gather(x), groups: groups(x), nth, secOf, split };
    if (kind !== "pdf") b.textContent = "製作中…";
    const blob = kind === "pdf" ? await ScriptPDF.make(x, o, m => b.textContent = m) : await ScriptOffice[kind](x, o);
    const d = new Date(), name = `${(x.title || "腳本").replace(/[\\/:*?"<>|#%&]+/g, " ").trim()}${x.ver ? "_" + x.ver.replace(/[^\w.\u3400-\u9fff-]/g, "") : ""}_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.${kind}`;
    await saveFile(name, blob);
    toast(miss ? `${N} 好了，但有 ${miss} 張參考圖讀不到` : `${N} 輸出好了`);
  } catch (e) { console.error(e); toast(e?.code === "declined" ? "已取消下載" : e?.code === "rate_limited" ? "剛剛的下載還沒確認完，等一下再按" : `${N} 沒有輸出成功，請重新整理再試一次`); }
  lock(false); b.textContent = was;
}

/* ---------- 提示 ---------- */
let tt = 0;
function toast(m, undo) { const t = $("toast"), b = t.lastElementChild; t.firstElementChild.textContent = m; b.hidden = !undo; b.onclick = () => { t.hidden = true; undo(); }; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, undo ? 8000 : 4000); }

/* ---------- 範例 ---------- */
const DEMO = { title: "範例：週末早晨手沖咖啡", client: "虛構咖啡品牌", platform: "Instagram Reels", ratio: "9:16 直式", target: "30", ver: "v1", kind: "產品介紹", brief: "用一個安靜的早晨帶出濾掛包很省事。", outline: "放假的早上，女生睡醒後沖一杯濾掛咖啡，窩在沙發慢慢喝。", aud: "25–40 歲，平日忙、假日想放鬆的人", tone: "安靜、溫暖", look: "自然晨光，低飽和", music: "輕鋼琴，保留注水聲", must: "不用磨豆\n不用洗器具", mshot: "產品包裝清楚入鏡一次", cast: [{ id: uid(), role: "女生", name: "", look: "米白睡衣，淡妝", desc: "剛睡醒，動作慢" }], call: "09:00", wrapt: "12:00", place: "自家客廳",
  cuts: [
    { shot: "窗簾拉開，光灑進來，女生伸懶腰", size: "中景", move: "固定", line: "女：放假的早上，我只想做一件事。", scene: "客廳", who: "女生", prop: "睡衣", broll: "窗邊光影", note: "開頭不上字卡" },
    { shot: "拆開濾掛包，掛上杯子", size: "特寫", move: "固定", line: "女：不用磨豆，也不用洗一堆器具。", scene: "廚房中島", who: "女生", prop: "濾掛包、白色馬克杯", broll: "包裝正面\n撕開包裝的手", note: "" },
    { shot: "熱水注入，粉層慢慢膨脹", size: "微距", move: "慢動作", line: "", sec: "4", scene: "廚房中島", prop: "手沖壺、白色馬克杯", broll: "蒸氣特寫", note: "保留注水聲" },
    { shot: "窩在沙發喝第一口，看向窗外", size: "中近景", move: "推近", line: "女：就這樣，什麼都不趕。", scene: "客廳", who: "女生", prop: "毛毯、白色馬克杯", broll: "", note: "結尾上品牌字卡" }].map(newCut),
  gear: ["相機", "50mm 微距鏡頭", "腳架", "收音麥克風"].map(t => ({ id: uid(), t })), flow: [["09:00", "集合、布置廚房中島"], ["09:30", "拍廚房 cut 2、3"], ["10:45", "拍客廳 cut 1、4"], ["11:40", "補 B-roll"]].map(([time, what]) => ({ id: uid(), time, what })), crew: [{ id: uid(), role: "導演／攝影", name: "", time: "09:00" }] };

/* ---------- 啟動 ---------- */
function start(h) {
  hotState = h || {};
  window.claude?.hot?.snapshot?.(() => ({ id: p?.id, tab, y: scrollY }));
  drawHome(); if (location.hash === "#help") help(true);
  boot();
}
const loaded = () => { if (ready) return; ready = true; if ($("help").hidden && hotState.id && all.some(x => x.id === hotState.id)) { open(hotState.id, hotState.tab); scrollTo(0, hotState.y || 0); } else drawHome(); };
async function boot() {
  const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
  if (!DS) use("assets").then(a => assets = a); use("downloads").then(d => dl = d);
  const slow = setTimeout(() => $("load").textContent = "連線比較慢，還在載入…", 10000);
  db = DS ? DS.db : await use("db"); if (DS) assets = DS.assets; let move = DS?.move;
  if (!db) { clearTimeout(slow); all = (await localLoad()).map(fill); if (!window.claude) { $("local").hidden = false; return loaded(); } $("warn").hidden = false; $("warn").textContent = "現在沒有連上雲端，內容只會存在這台裝置的瀏覽器。請登入 Claude 再打開。"; return loaded(); }
  db.collection("projects").onSnapshot(s => {
    clearTimeout(slow);
    const now = new Map(s.docs.map(d => [d.id, clone(d.data())])), next = [...now].map(([id, d]) => ({ ...decode(d), id })); now.forEach((_, id) => seenAt.set(id, Date.now()));
    if (p) {
      const n = next.find(x => x.id === p.id), i = next.indexOf(n);
      if (!n) { if (!s.metadata?.fromCache && all.length && (p.createdAt || 0) < Date.now() - 15000) { const gone = p.title; all = next; p = null; dirty = {}; open(null); toast(`「${gone || "未命名腳本"}」已經被刪除`); return; } next.push(p); }
      else { next[i] = p; if (absorb(p.id, now.get(p.id), fresh(p.id, now.get(p.id)))) refresh(); }
    }
    now.forEach((d, id) => { if (id === p?.id) return; raw.set(id, d); fly = fly.filter(fresh(id, d)); if (fly.some(f => f.id === id)) next[next.findIndex(x => x.id === id)] = { ...decode(baseOf(id)), id }; });
    all = next; if (s.docs.length || !s.metadata?.fromCache) loaded(); if (!p) drawHome(); if (move) { move = false; moveUp(); }
  }, e => { console.error(e); clearTimeout(slow); $("load").textContent = "讀不到腳本，請重新整理頁面再試。"; });
}
addEventListener("claude:export", e => { if (p) e.detail.setRows("#cuts", p.cuts.map((c, i) => ({ cut: String(i + 1), 秒數: String(secOf(c) || ""), 景別: c.size || "", 運鏡: c.move || "", 畫面: c.shot, 台詞: c.line, 收音: c.snd || "", "B-roll": c.broll, 備註: c.note, 場景: c.scene, 人物: c.who, 道具: c.prop }))); });
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
