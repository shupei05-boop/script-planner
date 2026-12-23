/* 腳本統整台：共同編輯的後台
   部署成「網頁應用程式」：執行身分選「我」，誰可以存取選「所有人」。
   第一次連線時會在你的雲端硬碟建立一份試算表「腳本統整台資料」，腳本和參考圖都存在裡面。
   沒有連線金鑰（在邀請連結裡）就讀不到內容。請不要手動修改試算表。 */

var CHUNK = 45000; // 一格最多 50,000 字，長內容分成好幾格

function doGet() {
  return ContentService.createTextOutput("後台正常。請複製這個網址，貼回腳本統整台。");
}

function doPost(e) {
  var out;
  try { out = handle(JSON.parse(e.postData.contents)); }
  catch (err) { out = { err: "server", msg: String(err && err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle(q) {
  var props = PropertiesService.getScriptProperties();
  if (typeof q.k !== "string" || q.k.length < 20) return { err: "key" };
  if (q.op === "hello") return locked(function () {
    var first = !props.getProperty("KEY");
    if (first) props.setProperty("KEY", q.k);
    if (props.getProperty("KEY") !== q.k) return { err: "key" };
    return { ok: true, first: first, url: book().getUrl() };
  });
  if (props.getProperty("KEY") !== q.k) return { err: "key" };

  if (q.op === "pull") {
    var g = now();
    if (q.g === g) return { g: g };
    var rows = read("腳本"), docs = {}, ids = [];
    rows.forEach(function (r) { ids.push(r.id); if (r.rev > (q.g || 0)) docs[r.id] = { rev: r.rev, doc: JSON.parse(r.text) }; });
    return { g: g, ids: ids, docs: docs };
  }
  if (q.op === "img") { var im = find("圖片", q.id); return im ? { data: im.text } : { err: "gone" }; }
  if (q.op === "put") return locked(function () {
    if (!/^data:image\/jpeg;base64,/.test(q.data)) return { err: "bad" };
    save("圖片", q.id, 0, "", q.data); return { ok: true };
  });
  if (q.op === "rekey") return locked(function () {
    if (typeof q.next !== "string" || q.next.length < 20) return { err: "bad" };
    props.setProperty("KEY", q.next); return { ok: true };
  });
  if (q.op === "set" || q.op === "update" || q.op === "delete") return locked(function () {
    var old = q.op === "set" ? null : find("腳本", q.id), doc;
    if (q.op === "update" && !old) return { err: "gone" };
    if (q.op === "delete") { if (old) sheet("腳本").deleteRow(old.row); }
    else { doc = q.op === "set" ? q.data : deep(JSON.parse(old.text), q.data); }
    var g = now() + 1;
    if (doc) save("腳本", q.id, g, doc.title || "", JSON.stringify(doc));
    SpreadsheetApp.flush();
    props.setProperty("G", String(g));
    return { g: g, id: q.id, doc: doc || null };
  });
  return { err: "bad" };
}

function locked(fn) {
  var lock = LockService.getScriptLock(); lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function now() { return Number(PropertiesService.getScriptProperties().getProperty("G") || 0); }

/* 逐層合併：兩個人改不同格，兩邊都會留下 */
function deep(a, b) {
  Object.keys(b).forEach(function (k) { a[k] = isObj(a[k]) && isObj(b[k]) ? deep(a[k], b[k]) : b[k]; });
  return a;
}
function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

function book() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty("BOOK");
  if (id) return SpreadsheetApp.openById(id);
  var b = SpreadsheetApp.create("腳本統整台資料"), s = b.getSheets()[0];
  s.setName("腳本"); s.appendRow(["編號", "版本", "片名", "內容（請勿手動修改）"]);
  b.insertSheet("圖片").appendRow(["編號", "版本", "", "內容（請勿手動修改）"]);
  props.setProperty("BOOK", b.getId());
  return b;
}
function sheet(name) { return book().getSheetByName(name); }
function toRow(v, row) {
  return { row: row, id: String(v[0]), rev: Number(v[1]) || 0, text: v.slice(3).map(function (c) { return String(c).slice(1); }).join("") };
}
function read(name) {
  var s = sheet(name), n = s.getLastRow(); if (n < 2) return [];
  return s.getRange(2, 1, n - 1, s.getLastColumn()).getValues().map(function (v, i) { return toRow(v, i + 2); }).filter(function (r) { return r.id; });
}
function find(name, id) {
  var s = sheet(name), n = s.getLastRow(); if (n < 2) return null;
  var ids = s.getRange(2, 1, n - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return toRow(s.getRange(i + 2, 1, 1, s.getLastColumn()).getValues()[0], i + 2);
  return null;
}
function save(name, id, rev, title, text) {
  if (!/^[\w-]{1,80}$/.test(id)) throw new Error("bad id");
  var s = sheet(name), old = find(name, id), row = old ? old.row : s.getLastRow() + 1, v = [id, rev, "~" + title];
  for (var i = 0; i < text.length; i += CHUNK) v.push("~" + text.slice(i, i + CHUNK)); // 前面加 ~，避免被當成公式或數字
  if (s.getMaxColumns() < v.length) s.insertColumnsAfter(s.getMaxColumns(), v.length - s.getMaxColumns());
  if (s.getMaxRows() < row) s.insertRowsAfter(s.getMaxRows(), row - s.getMaxRows());
  while (v.length < s.getLastColumn()) v.push("");
  s.getRange(row, 1, 1, v.length).setValues([v]);
}
