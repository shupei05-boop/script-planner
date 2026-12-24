/* 共同編輯：連到自己部署的 Google Apps Script（backend/Code.gs），資料存在自己的 Google 試算表。
   沒有連線時這支程式什麼都不做，腳本照舊只存在這台瀏覽器。 */
(() => {
if (window.claude) return;
const K = "scriptdesk-sync", $ = id => document.getElementById(id);
const get = () => { try { return JSON.parse(localStorage.getItem(K)); } catch { return null; } };
const put = v => v ? localStorage.setItem(K, JSON.stringify(v)) : localStorage.removeItem(K);
const good = u => /^https:\/\/script\.google\.com\/(a\/)?macros\/([\w.-]+\/)?s\/[\w-]+\/exec$/.test(u) || (location.hostname === "localhost" && /^http:\/\/localhost:\d+\/exec$/.test(u));
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => (x % 36).toString(36)).join("");
let conf = get(), busy = 0;

async function call(body, c = conf, small) {
  busy++;
  try {
    const text = JSON.stringify({ ...body, k: c.k });
    const r = await fetch(c.u, { method: "POST", body: text, keepalive: !!small && text.length < 20000, signal: AbortSignal.timeout(60000) });
    let j; try { j = JSON.parse(await r.text()); } catch { throw Object.assign(new Error("not json"), { code: "setup" }); }
    if (j.err) throw Object.assign(new Error(j.msg || j.err), { code: j.err });
    return j;
  } finally { busy--; }
}
/* 網路不穩就再試；合併式的存檔重送一次結果也一樣 */
async function again(body) {
  for (let i = 0; ; i++) try { return await call(body, conf, true); } catch (e) { if (i > 2 || ["key", "gone", "bad", "setup"].includes(e.code)) throw e; await new Promise(r => setTimeout(r, 1500 * (i + 1) + Math.random() * 1000)); }
}
const say = e => e.code === "key" ? "邀請連結已經失效，請向對方要新的。" : e.code === "setup" ? "這個網址沒有正常回應。請確認部署時「誰可以存取」選的是「所有人」。" : "連不上，請確認網路後再試一次。";

/* ---------- 腳本 ---------- */
const docs = new Map(), rev = new Map(); let g = 0, cb = null, timer = 0, hot = 0, pulling = false;
const fire = () => cb && cb({ docs: [...docs].map(([id, d]) => ({ id, data: () => d })), metadata: { fromCache: false } });
const note = t => { const e = $("warn"); if (e) { e.hidden = !t; e.textContent = t || ""; } };
let first = true;
async function pull() {
  if (pulling) return; pulling = true; clearTimeout(timer); let wait = 0;
  try {
    const r = await call({ op: "pull", g: first ? -1 : g }); let ch = first;
    if (r.ids) {
      for (const [id, x] of Object.entries(r.docs)) if (x.rev > (rev.get(id) ?? -1)) { docs.set(id, x.doc); rev.set(id, x.rev); ch = true; }
      for (const id of [...docs.keys()]) if (!r.ids.includes(id) && rev.get(id) <= r.g) { docs.delete(id); ch = true; }
      g = Math.max(g, r.g);
    }
    first = false; note(""); if (ch) { hot = Date.now(); fire(); }
  } catch (e) { console.error(e); wait = e.code === "key" ? 60000 : 15000; note(say(e) + (first ? "" : "現在畫面上可能不是最新的內容。")); if (first && $("load")) $("load").textContent = "還沒讀到腳本。"; }
  pulling = false; if (!document.hidden) timer = setTimeout(pull, wait || (Date.now() - hot < 120000 ? 2500 : 8000));
}
document.addEventListener("visibilitychange", () => { if (conf && cb) document.hidden ? clearTimeout(timer) : pull(); });
async function send(op, id, data) {
  hot = Date.now(); const r = await again({ op, id, data });
  if (r.g > (rev.get(id) ?? -1)) { rev.set(id, r.g); r.doc ? docs.set(id, r.doc) : docs.delete(id); }
  if (r.g === g + 1) g = r.g;
  fire();
}
const db = { collection: () => ({ onSnapshot: f => { cb = f; pull(); } }), doc: p => { const id = p.split("/")[1]; return { set: d => send("set", id, d), update: d => send("update", id, d), delete: () => send("delete", id) }; } };

/* ---------- 參考圖：壓小後存進試算表，看過的留在這台裝置 ---------- */
const pics = new Map(), asking = new Map(), blank = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const store = async (mode, fn) => { const d = await new Promise((ok, no) => { const r = indexedDB.open("scriptdesk-img", 1); r.onupgradeneeded = () => r.result.createObjectStore("img"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); try { return await new Promise((ok, no) => { const t = d.transaction("img", mode), q = fn(t.objectStore("img")); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); }); } finally { d.close(); } };
function need(id) {
  if (pics.has(id)) return Promise.resolve(pics.get(id));
  if (!asking.has(id)) asking.set(id, (async () => {
    let d = await store("readonly", s => s.get(id)).catch(() => null);
    if (!d) { d = (await again({ op: "img", id })).data; store("readwrite", s => s.put(d, id)).catch(() => {}); }
    pics.set(id, d); asking.delete(id); dispatchEvent(new Event("desk-img")); return d;
  })().catch(e => { setTimeout(() => asking.delete(id), 10000); throw e; }));
  return asking.get(id);
}
const assets = { async upload(blob) {
  const b = await createImageBitmap(blob), k = Math.min(1, 1000 / Math.max(b.width, b.height)), c = document.createElement("canvas");
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
  const id = "g" + rnd(16), data = c.toDataURL("image/jpeg", .8);
  await again({ op: "put", id, data }); pics.set(id, data); store("readwrite", s => s.put(data, id)).catch(() => {}); return { id };
} };

/* ---------- 畫面 ---------- */
const link = () => location.origin + location.pathname + "#join=" + btoa(JSON.stringify({ u: conf.u, k: conf.k })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const state = t => $("sy-msg").textContent = t;
/* 有些瀏覽器（LINE、IG 內建的）不給複製，就把內容直接顯示出來讓人自己選取 */
const copy = async (t, ok) => {
  const b = $("sy-text"); let done = false;
  b.hidden = false; b.value = t; b.focus(); b.select(); b.setSelectionRange(0, t.length);
  try { done = document.execCommand("copy"); } catch {}
  if (!done) try { await Promise.race([navigator.clipboard.writeText(t), new Promise((_, no) => setTimeout(no, 1500))]); done = true; } catch {}
  if (done) { b.hidden = true; state(ok); } else { b.scrollIntoView({ block: "nearest" }); state("這個瀏覽器不給自動複製。請點一下上面的框，全選後複製。"); }
};
const code = window.DeskCode || "";
$("sy-text").onclick = () => $("sy-text").select();
$("share").onclick = () => {
  $("sy-off").hidden = !!conf; $("sy-on").hidden = !conf; $("sy-join").hidden = true; state(""); $("sy-text").hidden = true; $("d-sync").showModal();
};
$("sy-close").onclick = () => $("d-sync").close();
$("sy-code").onclick = () => code ? copy(code, "程式複製好了，貼到 Apps Script 裡。") : state("程式沒有載入，請重新整理頁面再試。");
$("sy-go").onclick = async () => {
  const u = $("sy-url").value.trim().replace(/[?#].*$/, "");
  if (/\/dev$/.test(u)) return state("這是測試用的網址。請複製「管理部署作業」裡 /exec 結尾的那一個。");
  if (!good(u)) return state("網址看起來不對，應該是 https://script.google.com/ 開頭、/exec 結尾。");
  const c = { u, k: rnd(32), owner: true }; $("sy-go").disabled = true; state("連線中，第一次會久一點…");
  try { const r = await call({ op: "hello" }, c); put({ ...c, sheet: r.url, move: true }); location.reload(); }
  catch (e) { state(e.code === "key" ? "這個後台已經連過了，請用當時的邀請連結打開。" : say(e)); $("sy-go").disabled = false; }
};
$("sy-link").onclick = () => copy(link(), "邀請連結複製好了，傳給對方就能一起編輯。");
$("sy-sheet").onclick = () => window.open(conf.sheet, "_blank", "noopener");
$("sy-re").onclick = async () => { const next = rnd(32); state("更換中…"); try { await call({ op: "rekey", next }); conf.k = next; put(conf); copy(link(), "換好了，舊連結不能用了。新的連結已經複製。"); } catch (e) { state(say(e)); } };
$("sy-leave").onclick = () => { if ($("sy-leave").dataset.sure) { put(null); location.reload(); } else { $("sy-leave").dataset.sure = 1; state(conf.owner ? "請先複製邀請連結留著，之後要靠它連回來。確定的話再按一次。" : "之後要再打開邀請連結才能連回來。確定的話再按一次。"); } };
if (conf) { $("share").textContent = "共同編輯中"; $("sy-sheet").hidden = $("sy-re").hidden = !conf.owner; }

/* 打開邀請連結 */
const m = /^#join=([\w-]+)$/.exec(location.hash);
if (m) {
  history.replaceState(null, "", location.pathname + location.search);
  let j; try { j = JSON.parse(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch {}
  if (!j || !good(j.u) || typeof j.k !== "string") setTimeout(() => { note("邀請連結不完整，請對方重新複製一次。"); });
  else if (!conf || conf.u !== j.u || conf.k !== j.k) {
    $("sy-off").hidden = $("sy-on").hidden = true; $("sy-join").hidden = false; $("d-sync").showModal();
    $("sy-yes").onclick = async () => { $("sy-yes").disabled = true; state("連線中…"); try { const r = await call({ op: "pull", g: -1 }, j); const same = conf?.u === j.u; put({ ...(same ? conf : {}), u: j.u, k: j.k }); location.reload(); } catch (e) { state(say(e)); $("sy-yes").disabled = false; } };
  }
}
addEventListener("hashchange", () => { if (location.hash.startsWith("#join=")) location.reload(); });

window.DeskSync = { on: !!conf, move: !!conf?.move, moved: () => { delete conf.move; put(conf); }, busy: () => busy > 0 && !pulling, db, assets,
  url: id => { if (pics.has(id)) return pics.get(id); need(id).catch(() => {}); return blank; }, blob: async id => (await fetch(await need(id))).blob() };
})();
