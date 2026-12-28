/* 讀 Word（.docx）、Excel（.xlsx）、CSV 和文字檔，全部在瀏覽器裡處理，檔案不會上傳。
   回傳 { blocks: [{ p, head } | { rows, name }], img: 路徑 => Blob }；表格裡的圖片用 \u0001路徑\u0002 標記，合併儲存格的延續格是 \u0003。 */
window.DeskRead = (() => {
const fail = m => { throw Object.assign(new Error(m), { say: m }); };
async function unzip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf); let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) fail("這個檔案打不開，可能壞掉或有密碼。");
  const F = new Map(); let o = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) { const nl = v.getUint16(o + 28, true); F.set(new TextDecoder().decode(u.subarray(o + 46, o + 46 + nl)), { m: v.getUint16(o + 10, true), c: v.getUint32(o + 20, true), at: v.getUint32(o + 42, true) }); o += 46 + nl + v.getUint16(o + 30, true) + v.getUint16(o + 32, true); }
  const blob = async p => { const f = F.get(p); if (!f) return null; const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), b = new Blob([u.subarray(s, s + f.c)]); return f.m ? new Response(b.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob() : b; };
  return { has: p => F.has(p), blob, xml: async p => { const b = await blob(p); return b && new DOMParser().parseFromString(await b.text(), "application/xml"); } };
}
const kids = (n, k) => [...(n?.children || [])].filter(x => x.localName === k), all = (n, k) => n ? [...n.getElementsByTagNameNS("*", k)] : [], att = (n, k) => { for (const a of n?.attributes || []) if (a.localName === k) return a.value; return ""; };
const join = (base, t) => { if (t[0] === "/") return t.slice(1); const a = base.split("/").slice(0, -1); t.split("/").forEach(x => x === ".." ? a.pop() : x !== "." && a.push(x)); return a.join("/"); };
async function rels(z, p) { const d = await z.xml(p.replace(/([^/]+)$/, "_rels/$1.rels")), m = {}; all(d, "Relationship").forEach(r => m[r.getAttribute("Id")] = join(p, r.getAttribute("Target"))); return m; }

async function docx(z) {
  const P = "word/document.xml", d = await z.xml(P), R = await rels(z, P), st = await z.xml("word/styles.xml"), heads = new Set();
  all(st, "style").forEach(s => { if (/heading|title|標題/i.test(att(kids(s, "name")[0], "val"))) heads.add(att(s, "styleId")); });
  const text = n => { let s = ""; const go = x => { for (const c of x.children) switch (c.localName) {
      case "t": s += c.textContent; break; case "tab": s += "\t"; break; case "br": case "cr": s += "\n"; break; case "noBreakHyphen": s += "-"; break;
      case "blip": { const r = R[att(c, "embed")]; if (/\.(png|jpe?g|gif|webp|bmp)$/i.test(r || "")) s += `\u0001${r}\u0002`; break; }
      case "del": case "Fallback": case "pPr": case "rPr": case "instrText": break; case "p": go(c); s += "\n"; break; default: go(c); } }; go(n); return s; };
  const blocks = [];
  const table = t => { const rows = []; all(t, "tr").filter(r => { let q = r.parentNode; while (q !== t && q.localName !== "tbl") q = q.parentNode; return q === t; }).forEach(r => { const row = [], cells = []; const pick = n => [...n.children].forEach(c => c.localName === "tc" ? cells.push(c) : /^(sdt|sdtContent|ins)$/.test(c.localName) && pick(c)); pick(r);
      cells.forEach(c => { const pr = kids(c, "tcPr")[0], vm = kids(pr, "vMerge")[0], span = +att(kids(pr, "gridSpan")[0], "val") || 1; row.push(vm && att(vm, "val") !== "restart" ? "\u0003" : text(c).replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim()); for (let i = 1; i < span; i++) row.push(""); }); rows.push(row); });
    blocks.push({ rows }); };
  const walk = n => { for (const c of n.children) if (c.localName === "tbl") table(c); else if (c.localName === "p") { const s = text(c).replace(/\u0001.*?\u0002/g, "").replace(/\u00a0/g, " ").trim(); if (s) blocks.push({ p: s, head: heads.has(att(kids(kids(c, "pPr")[0], "pStyle")[0], "val")) }); } else if (/^(sdt|sdtContent|ins|customXml)$/.test(c.localName)) walk(c); };
  walk(all(d, "body")[0]); return blocks;
}

async function xlsx(z) {
  const W = "xl/workbook.xml", w = await z.xml(W), R = await rels(z, W), blocks = [], two = n => String(n).padStart(2, "0");
  const rich = n => all(n, "t").filter(t => t.parentNode.localName !== "rPh").map(t => t.textContent).join(""), S = all(await z.xml("xl/sharedStrings.xml"), "si").map(rich);
  const st = await z.xml("xl/styles.xml"), fm = {}; all(st, "numFmt").forEach(f => fm[att(f, "numFmtId")] = att(f, "formatCode"));
  const xf = kids(all(st, "cellXfs")[0], "xf").map(x => { const i = +att(x, "numFmtId"); return { 14: "yyyy/m/d", 15: "yyyy/m/d", 16: "m/d", 17: "yyyy/m", 18: "h:mm", 19: "h:mm:ss", 20: "h:mm", 21: "h:mm:ss", 22: "yyyy/m/d h:mm", 45: "mm:ss", 46: "h:mm:ss", 47: "mm:ss" }[i] || (fm[i] || "").replace(/"[^"]*"|\[\$[^\]]*\]|\\./g, "").toLowerCase(); });
  const d1904 = /1|true/.test(att(all(w, "workbookPr")[0], "date1904"));
  const val = (v, f) => { if (v === "" || isNaN(v)) return v; const n = +v; if (!f || !/[ymdhs]/.test(f) || /general|#|0\.0|%/.test(f)) return String(+n.toPrecision(12));
    const sec = Math.round((n % 1) * 86400), hm = /[hs]/.test(f) ? (/h/.test(f) ? `${Math.floor(sec / 3600) + (/\[h/.test(f) ? Math.floor(n) * 24 : 0)}:${two(Math.floor(sec / 60) % 60)}${/s/.test(f) && (sec % 60 || sec < 3600) ? ":" + two(sec % 60) : ""}` : `${Math.floor(sec / 60)}:${two(sec % 60)}`) : "";
    if (!/[yd]/.test(f)) return hm; const D = new Date(Math.round((Math.floor(n) + (d1904 ? 1462 : 0) - 25569) * 864e5)), md = [D.getUTCMonth() + 1, D.getUTCDate()];
    return (/y/.test(f) ? `${D.getUTCFullYear()}/${md[0]}/${md[1]}` : md.join("-")) + (hm ? " " + hm : ""); };
  const at = r => { const m = /^([A-Z]+)(\d+)/.exec(r); return [[...m[1]].reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0) - 1, +m[2] - 1]; };
  for (const s of all(w, "sheet")) { if (/idden/.test(att(s, "state"))) continue; const p = R[att(s, "id")], d = p && await z.xml(p); if (!d) continue; const rows = []; let y = -1;
    for (const r of all(d, "row")) { y = r.getAttribute("r") ? +r.getAttribute("r") - 1 : y + 1; if (att(r, "hidden") === "1" || y > 5000) continue; const row = rows[y] = []; let x = -1;
      for (const c of kids(r, "c")) { x = c.getAttribute("r") ? at(c.getAttribute("r"))[0] : x + 1; if (x > 100) break; const t = c.getAttribute("t"), v = kids(c, "v")[0]?.textContent ?? ""; row[x] = (t === "s" ? S[+v] ?? "" : t === "inlineStr" ? rich(c) : t === "str" ? v : t === "e" ? "" : t === "b" ? (v === "1" ? "是" : "") : val(v, xf[+c.getAttribute("s") || 0])).replace(/\r/g, "").trim(); } }
    all(d, "mergeCell").forEach(m => { const [a, b] = m.getAttribute("ref").split(":").map(at); if (b) for (let q = a[1] + 1; q <= b[1] && rows[q]; q++) rows[q][a[0]] = "\u0003"; });
    const out = rows.filter(Boolean).map(r => Array.from(r, c => c ?? "")).filter(r => r.some(c => c && c !== "\u0003")); if (out.length) blocks.push({ rows: out, name: att(s, "name") }); }
  return blocks;
}
async function plain(f) { const b = await f.arrayBuffer(), u = new Uint8Array(b); if (u[0] === 255 && u[1] === 254) return new TextDecoder("utf-16le").decode(b); try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("big5").decode(b); } }

return async f => {
  const ext = (/\.([^.]+)$/.exec(f.name) || [])[1]?.toLowerCase() || "";
  if (/^g(doc|sheet|slides)$/.test(ext)) fail("這是 Google 雲端硬碟的捷徑，裡面沒有內容。請在 Google 文件或試算表按「檔案」→「下載」，選 Word 或 Excel。");
  if (ext === "doc" || ext === "xls") fail(`舊版的 .${ext} 讀不到，請打開後另存成 .${ext}x 再放進來。`);
  if (ext === "pdf") fail("PDF 讀不準，請放原本的 Word、Excel，或 Google 文件下載的檔案。");
  if (f.size > 60e6) fail("檔案超過 60 MB，請先把裡面的圖片壓小。");
  if (/^(docx|docm|xlsx|xlsm)$/.test(ext)) { const z = await unzip(await f.arrayBuffer()); if (z.has("word/document.xml")) return { blocks: await docx(z), img: z.blob }; if (z.has("xl/workbook.xml")) return { blocks: await xlsx(z), img: z.blob }; fail("這個檔案打不開，請重新存一次再試。"); }
  if (/^(csv|tsv|txt|md)$/.test(ext) || /^text\//.test(f.type)) return { text: (await plain(f)).replace(/^\ufeff/, ""), csv: ext === "csv" };
  fail("讀得懂 Word（.docx）、Excel（.xlsx）、CSV 和文字檔，其他格式還不行。");
};
})();
