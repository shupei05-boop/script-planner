/* 把一支腳本排成 Word 或 PPT。文字和表格都是真的，打開就能改；內容和 PDF 用同一份設定。 */
const ScriptOffice = (() => {
  const INK = "232323", SUB = "707070", SOFT = "F4F4F4", LINE = "D9D9D9", FONT = "Microsoft JhengHei";
  const T = s => String(s ?? "").replace(/[\u{1F000}-\u{1FAFF}\uFE0F\u200D]/gu, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/\r/g, "").trim();
  const wd = d => { const m = /^(\d+)-(\d+)-(\d+)$/.exec(d || ""); return m ? `${m[1]}/${m[2]}/${m[3]}（${"日一二三四五六"[new Date(+m[1], m[2] - 1, +m[3]).getDay()]}）` : ""; };
  const got = {}, load = f => got[f] ||= new Promise((ok, no) => { const s = document.createElement("script"); s.src = `vendor/${f}.js?v=1`; s.onload = ok; s.onerror = () => { delete got[f]; s.remove(); no(new Error("load " + f)); }; document.head.append(s); });

  /* 先整理成 Word、PPT 共用的段落：{ t 標題, w 欄寬比例, head 表頭, rows, kv 第一欄是欄位名 } 和 { part, cuts } */
  function model(p, o) {
    const S = o.sec, g = o.gather, B = [], nos = a => a.map(i => g.L[i]).join("、"), box = x => x ? "☑" : "☐";
    const kv = (t, a) => { a = a.map(x => [x[0], T(x[1])]).filter(x => x[1]); if (a.length) B.push({ t, w: [20, 80], rows: a, kv: true }); };
    const tb = (t, w, head, rows) => { rows = rows.map(r => r.map(T)).filter(r => r.some((x, i) => x && !/^[☐☑]$/.test(x))); if (!rows.length) return; const on = w.map((_, i) => rows.some(r => r[i])); const f = r => r.filter((_, i) => on[i]); B.push({ t, w: f(w), head: head && f(head), rows: rows.map(f) }); };
    const total = p.cuts.reduce((s, c) => s + o.secOf(c), 0), est = p.cuts.some(c => !(parseFloat(c.sec) > 0));
    if (S.has("info")) kv("基本資訊", [["客戶", p.client], ["影片類型", p.kind], ["平台", p.platform], ["比例", p.ratio], ["片長", total && !p.parts.length ? (est ? "約 " : "") + Math.round(total) + " 秒" : ""], ["交片日", wd(p.due)], ["版本", p.ver]]);
    o.PLAN.forEach(([k, t, f]) => { if (S.has(k)) kv(k === "plan" ? "企劃內容" : t, f.map(([a, n]) => [n, wd(p[a]) || p[a]])); if (k === "plan" && S.has("cast")) tb("演員", [18, 18, 28, 36], ["角色", "姓名", "造型", "說明"], p.cast.map(x => [x.role, x.name, x.look, x.desc])); });
    if (S.has("call")) kv("通告", [["拍攝日", wd(p.date)], ["集合", p.call], ["預計收工", p.wrapt], ["地點", p.place], ["地址", p.addr], ["停車、進場", p.park], ["天氣", p.wx], ["日出、日落", p.sun]]);
    if (S.has("flow")) tb("流程", [20, 80], ["時間", "內容"], p.flow.map(x => [x.time, x.what]));
    if (S.has("crew")) tb("聯絡人", [25, 25, 32, 18], ["職務", "姓名", "電話", "時間"], p.crew.map(x => [x.role, x.name, x.phone, x.time]));
    if (S.has("script") && p.cuts.length) o.groups.forEach((G, gi) => {
      if (!G.idx.length) return; const q = G.part, has = k => G.idx.some(i => T(p.cuts[i][k])); let t = 0;
      B.push({ part: q ? o.nth(gi) + (T(q.head) || T(q.name) ? "｜" + (T(q.head) || T(q.name)) : "") : "分鏡", facts: q ? [["名稱", T(q.head) ? q.name : ""], ["主角", q.who], ["長度", q.len], ["賣點", q.point], ["封面大字", q.cover], ["文案第一行", q.copy], ["置頂留言", q.pin]].map(x => [x[0], T(x[1])]).filter(x => x[1]) : [],
        pic: S.has("pic") && G.idx.some(i => o.pics[p.cuts[i].id]), scene: S.has("tags") && has("scene"), size: S.has("cam") && has("size"), move: S.has("cam") && has("move"), side: S.has("note") ? [["snd", "收音"], ["broll", "B-roll"], ["note", "備註"]].filter(x => has(x[0])) : [],
        cuts: G.idx.map((ci, i) => { const c = p.cuts[ci], s = o.secOf(c), a = t; t += s; const e = S.has("note") ? [["收音", c.snd], ["B-roll", c.broll], ["備註", c.note]] : [], tag = S.has("tags") ? [["人物", c.who], ["道具", c.prop]] : [], L = x => x.map(([k, v]) => [k, T(v).replace(/\n+/g, /^(備註|B-roll)$/.test(k) ? "\n" : "、")]).filter(y => y[1]);
          return { no: String(i + 1).padStart(2, "0"), time: s ? `${+a.toFixed(1)}–${+t.toFixed(1)} 秒` : "", img: o.pics[c.id], scene: T(c.scene), size: T(c.size), move: T(c.move), shot: T(c.shot), line: T(c.line), tag: L(tag), side: L(e) }; }) });
    });
    if (S.has("scene") && g.scene.some(x => x[0] !== "未填場景")) tb("場景整理", [30, 35, 35], ["場景", "Cut", "人物"], g.scene.map(([s, a]) => [s, nos(a), [...new Set(a.flatMap(i => o.split(p.cuts[i].who)))].join("、")]));
    if (S.has("who")) tb("演出", [30, 70], ["人物", "Cut"], g.who.map(([k, a]) => [k, g.whole(k, a)]));
    if (S.has("broll")) tb("B-roll 清單", [6, 64, 30], ["", "內容", "Cut"], g.broll.map(b => [box(p.got.includes(b.key)), b.t, g.L[b.i]]));
    if (S.has("prop")) tb("道具服裝", [6, 64, 30], ["", "名稱", "Cut"], g.prop.map(([k, a]) => [box(p.got.includes("p:" + k)), k, nos(a)]));
    if (S.has("gear")) tb("器材", [6, 94], null, p.gear.filter(x => T(x.t)).map(x => [box(x.ok), x.t]));
    if (S.has("asks")) tb("待確認", [6, 94], null, p.asks.filter(x => T(x.t)).map(x => [box(x.ok), x.t]));
    if (S.has("memo") && T(p.memo)) B.push({ t: "備忘", text: T(p.memo) });
    return B;
  }
  /* 分鏡表的欄位，Word 和沒有圖的 PPT 共用 */
  const cols = b => [["Cut", 5, c => c.no], ["時間", 9, c => c.time], b.pic && ["參考圖", 14, c => c.img || ""], b.scene && ["場景", 10, c => c.scene], b.size && ["景別", 8, c => c.size], b.move && ["運鏡", 8, c => c.move], ["畫面", 24, c => c.shot, c => c.tag], ["台詞、字幕", 22, c => c.line], b.side.length && [b.side.map(x => x[1]).join("、"), 19, c => b.side.length === 1 ? c.side.map(x => x[1]).join("\n") : "", c => b.side.length === 1 ? [] : c.side]].filter(Boolean);

  /* ---------- Word ---------- */
  async function word(p, o) {
    await load("docx"); const D = docx, wide = o.dir === "landscape", W = (wide ? 16838 : 11906) - 2000, none = { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" }, thin = { style: D.BorderStyle.SINGLE, size: 4, color: LINE };
    const edge = b => ({ top: b, bottom: b, left: b, right: b }), run = (t, x = {}) => new D.TextRun({ text: t, ...x }), para = (t, x = {}, y = {}) => T(t).split("\n").map(s => new D.Paragraph({ spacing: { after: 0 }, ...y, children: [run(s, x)] }));
    const table = (w, rows, line) => { const s = w.reduce((a, x) => a + x, 0), cw = w.map(x => Math.floor(W * x / s)); return new D.Table({ width: { size: cw.reduce((a, x) => a + x, 0), type: D.WidthType.DXA }, columnWidths: cw, layout: D.TableLayoutType.FIXED, borders: { ...edge(line ? thin : none), insideHorizontal: line ? thin : none, insideVertical: line ? thin : none },
      rows: rows.map(r => new D.TableRow({ cantSplit: true, tableHeader: !!r.head, children: r.c.map((c, i) => new D.TableCell({ width: { size: cw[i], type: D.WidthType.DXA }, borders: edge(line ? thin : none), ...(r.head ? { shading: { type: D.ShadingType.CLEAR, color: "auto", fill: SOFT } } : {}), margins: { top: line ? 80 : 60, bottom: line ? 80 : 60, left: line ? 100 : 0, right: 100 }, children: c(cw[i]) })) })) }); };
    const gap = () => new D.Paragraph({ spacing: { after: 0, line: 200, lineRule: "auto" }, children: [] }), H = (t, brk) => new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, pageBreakBefore: !!brk, children: [run(t)] });
    const pic = im => w => { if (!im) return [new D.Paragraph({ children: [] })]; const k = Math.min((w - 220) / 15 / im.w, (wide ? 150 : 120) / im.h); return [new D.Paragraph({ spacing: { after: 0, line: 240, lineRule: "auto" }, children: [new D.ImageRun({ type: "jpg", data: Uint8Array.from(atob(im.data.split(",")[1]), c => c.charCodeAt(0)), transformation: { width: Math.round(im.w * k), height: Math.round(im.h * k) } })] })]; };
    const out = [new D.Paragraph({ heading: D.HeadingLevel.TITLE, children: [run(T(p.title) || "未命名腳本")] })]; let n = 0;
    for (const b of model(p, o)) {
      if (b.part) {
        out.push(H(b.part, n)); if (b.facts.length) out.push(table([20, 80], b.facts.map(r => ({ c: [() => para(r[0], { color: SUB }), () => para(r[1])] }))), gap());
        const C = cols(b), small = { size: 17 };
        out.push(table(C.map(c => c[1]), [{ head: true, c: C.map(c => () => para(c[0], small)) }, ...b.cuts.map(x => ({ c: C.map(([h, , f, more]) => { const v = f(x); if (h === "參考圖") return pic(v); return () => { const ex = more ? more(x) : [], a = v || !ex.length ? para(v, h === "台詞、字幕" ? { bold: true } : /^(畫面|Cut)$/.test(h) ? {} : { size: 18, ...(h === "時間" ? { color: SUB } : {}) }) : []; return [...a, ...ex.flatMap(([k, t]) => t.split("\n").map((s, i) => new D.Paragraph({ spacing: { before: i ? 0 : 40, after: 0 }, children: [...(i ? [] : [run(k + "：", { size: 16, color: SUB })]), run(s, { size: 17 })] })))]; }; }) }))], true), gap());
      } else { out.push(H(b.t));
        if (b.text) out.push(...para(b.text)); else out.push(table(b.w, [...(b.head ? [{ head: true, c: b.head.map(x => () => para(x, { size: 17 })) }] : []), ...b.rows.map(r => ({ c: r.map((x, i) => () => para(x, b.kv && !i ? { color: SUB } : {})) }))], !!b.head)); }
      n++;
    }
    const font = { ascii: FONT, hAnsi: FONT, eastAsia: FONT, cs: FONT }, S = (size, before, after, x = {}) => ({ run: { font, size, color: INK, bold: true, characterSpacing: 10 }, paragraph: { spacing: { before, after, line: 312, lineRule: "auto" }, keepNext: true, ...x } });
    const f = T(o.foot), doc = new D.Document({ title: T(p.title) || "腳本", creator: f || "腳本統整台", styles: { default: { document: { run: { font, size: 21, color: INK, characterSpacing: 6 }, paragraph: { spacing: { line: 312, lineRule: "auto" } } }, title: S(44, 0, 320), heading1: S(26, 400, 140) } },
      sections: [{ properties: { page: { size: { width: 11906, height: 16838, orientation: wide ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT }, margin: { top: 1000, bottom: 900, left: 1000, right: 1000, header: 500, footer: 450 } } },
        footers: { default: new D.Footer({ children: [new D.Paragraph({ tabStops: [{ type: D.TabStopType.RIGHT, position: W }], children: [run(f, { size: 16, color: SUB }), new D.TextRun({ size: 16, color: SUB, children: ["\t", D.PageNumber.CURRENT, " / ", D.PageNumber.TOTAL_PAGES] })] })] }) }, children: out }] });
    return D.Packer.toBlob(doc);
  }

  /* ---------- PPT ---------- */
  async function ppt(p, o) {
    await load("pptx"); const X = new PptxGenJS(), L = .6, CW = 12.13, TOP = 1.3, BOT = 6.85, H = BOT - TOP; X.layout = "LAYOUT_WIDE"; X.title = T(p.title) || "腳本"; X.theme = { headFontFace: FONT, bodyFontFace: FONT };
    const F = { fontFace: FONT, color: INK, charSpacing: .3 };
    X.defineSlideMaster({ title: "S", background: { color: "FFFFFF" }, objects: T(o.foot) ? [{ text: { text: T(o.foot), options: { x: L, y: 7.02, w: 8, h: .28, margin: 0, fontFace: FONT, fontSize: 9, color: SUB } } }] : [], slideNumber: { x: 11.93, y: 7.02, w: .8, h: .28, align: "right", margin: 0, fontFace: FONT, fontSize: 9, color: SUB } });
    const slide = t => { const s = X.addSlide({ masterName: "S" }); s.addText(t, { ...F, x: L, y: .5, w: CW, h: .5, margin: 0, fontSize: 20, bold: true, valign: "top", fit: "shrink" }); return s; };
    /* 估算一段字在這個寬度會占幾行 */
    const wide = c => c.charCodeAt(0) > 0x2E7F ? 1 : /[A-Z@%&WMmw–]/.test(c) ? .78 : .58, linesOf = (t, w, fs) => T(t).split("\n").reduce((n, s) => n + Math.max(1, Math.ceil([...s].reduce((a, c) => a + wide(c), 0) * (fs + .3) * 1.03 / (w * 72))), 0), hOf = (t, w, fs) => T(t) ? linesOf(t, w, fs) * fs * 1.45 / 72 : 0;
    const cut = (t, w, fs, h) => { const max = Math.max(1, Math.floor(h * 72 / fs / 1.45)), out = []; let cur = ""; for (const s of T(t).split("\n")) { let r = s; do { let k = r.length; const base = cur ? cur + "\n" : ""; while (k > 1 && linesOf(base + r.slice(0, k), w, fs) > max) { if (base && linesOf(base + r.slice(0, 1), w, fs) > max) { k = 0; break; } k = Math.floor(k * .9); } if (!k) { out.push(cur); cur = ""; continue; } cur = base + r.slice(0, k); r = r.slice(k); if (r) { out.push(cur); cur = ""; } } while (r); } if (cur) out.push(cur); return out; };
    /* 表格一頁放不下就接到下一頁 */
    const tables = (cur, w, head, rows, line, fs, label) => {
      const X0 = label ? L + 2 : L, CW = 12.73 - X0;
      const sum = w.reduce((a, x) => a + x, 0), cw = w.map(x => CW * x / sum), px = line ? .09 : 0, py = line ? .07 : .06, bd = { type: line ? "solid" : "none", pt: .5, color: LINE };
      const h = r => Math.max(...r.map((c, i) => (Array.isArray(c) ? c.reduce((s, x) => s + (x.block ? hOf(x.block, cw[i] - px * 2 - .06, x.fs) : 0), 0) : hOf(c.text, cw[i] - px * 2 - .06, c.fs || fs)))) + py * 2 + .02, hh = head ? .34 : 0;
      const cell = (c, i) => { const op = { margin: [py, px, py, line ? px : 0], valign: "top", border: [bd, bd, bd, bd] }; return Array.isArray(c) ? { text: c.map(x => ({ text: x.text, options: { fontSize: x.fs, color: x.color || INK, bold: !!x.bold, breakLine: !!x.br } })), options: op } : { text: c.text, options: { ...op, fontSize: c.fs || fs, color: c.color || INK, bold: !!c.bold } }; };
      const page = () => { cur.s = slide(cur.title); cur.y = TOP; }; if (!cur.s) page();
      let pack = [], ph = 0; const put = () => { if (!pack.length) return; const s = cur.s, y = cur.y; if (label) s.addText(label, { ...F, x: L, y: y + (line ? .02 : 0), w: 1.8, h: .32, margin: [py, 0, 0, 0], fontSize: 12, bold: true, valign: "top" }); s.addTable([...(head ? [head.map(t => ({ text: t, options: { fontSize: 9, fill: { color: SOFT }, margin: [.06, px, .06, px], border: [bd, bd, bd, bd], valign: "middle" } }))] : []), ...pack.map(x => x.r.map(cell))], { ...F, x: X0, y, w: CW, colW: cw, rowH: [...(head ? [hh] : []), ...pack.map(x => x.h)] }); cur.y = y + hh + ph + .3; pack = []; ph = 0; };
      rows.forEach(r => { const k = h(r); if (pack.length && ph + k + hh > BOT - cur.y) { put(); page(); } if (!pack.length && cur.y > TOP && k + hh > BOT - cur.y) page(); pack.push({ r, h: k }); ph += k; }); put();
    };
    const s0 = X.addSlide({ masterName: "S" }), sub = [T(p.client), T(p.platform), T(p.ratio)].filter(Boolean).join("　");
    s0.addText(T(p.title) || "未命名腳本", { ...F, x: L, y: 2.2, w: CW, h: 1.6, margin: 0, fontSize: 36, bold: true, valign: "bottom", fit: "shrink" });
    if (o.sec.has("info") && sub) s0.addText(sub, { ...F, x: L, y: 4.05, w: CW, h: .5, margin: 0, fontSize: 14, color: SUB, valign: "top" });
    /* 短的段落放在同一頁，標題在左、內容在右 */
    const GROUP = { 通告: "拍攝", 流程: "拍攝", 聯絡人: "拍攝", 場景整理: "清單", 演出: "清單", "B-roll 清單": "清單", 道具服裝: "清單", 器材: "清單", 待確認: "其他", 備忘: "其他" }; let cur = {};
    for (const b of model(p, o)) {
      if (!b.part) { const CW = 10.13, gt = GROUP[b.t] || "企劃"; if (cur.title !== gt) cur = { title: gt }; const sum = (b.w || []).reduce((a, x) => a + x, 0), fs = 12;
        if (b.text) { tables(cur, [100], null, cut(b.text, CW - .1, fs, H - .4).flatMap(t => t.split("\n")).map(t => [{ text: t }]), false, fs, b.t); continue; }
        const rows = b.rows.flatMap(r => { const parts = r.map((t, i) => cut(t, CW * b.w[i] / sum - .3, fs, H - .8)), n = Math.max(...parts.map(x => x.length)); return Array.from({ length: n }, (_, k) => parts.map((x, i) => ({ text: x[k] || "", ...(b.kv && !i ? { color: SUB } : {}) }))); });
        tables(cur, b.w, b.head, rows, !!b.head, fs, b.t); continue; }
      cur = {};
      let first = null;
      if (b.facts.length) { first = slide(b.part); const n = Math.min(4, b.facts.length), w = CW / n; let y = 1.25; for (let i = 0; i < b.facts.length; i += n) { const R = b.facts.slice(i, i + n), h = .26 + Math.max(...R.map(x => hOf(x[1], w - .3, 11))) + .12; R.forEach(([k, v], j) => s_text(first, k, v, L + j * w, y, w - .25, h)); y += h; } first._y = y + .1; if (y > 4.2) first = null; }
      if (b.pic) { /* 有參考圖：一頁三格，圖在上、文字在下 */
        const w = 3.85, gx = (CW - w * 3) / 2;
        for (let i = 0; i < b.cuts.length; i += 3) { const s = slide(b.part); b.cuts.slice(i, i + 3).forEach((c, j) => { const x = L + j * (w + gx), IH = 2.2; let y = TOP;
          s.addText([{ text: c.no, options: { fontSize: 14, bold: true } }, { text: "　" + [c.time, c.scene, c.size, c.move].filter(Boolean).join("　").replace(/\n/g, "、"), options: { fontSize: 9, color: SUB } }], { ...F, x, y, w, h: .34, margin: 0, valign: "middle", fit: "shrink" }); y += .42;
          if (c.img) { const k = Math.min(w / c.img.w, IH / c.img.h); s.addImage({ data: c.img.data, x, y, w: c.img.w * k, h: c.img.h * k, altText: `第 ${+c.no} 顆的參考圖` }); } else s.addShape("rect", { x, y, w, h: IH, fill: { color: SOFT }, line: { type: "none" } }); y += IH + .12;
          const more = [...c.tag, ...c.side], space = BOT - y; let fs = 11; const need = f => hOf(c.shot, w, f) + (c.line ? hOf(c.line, w, f) + .08 : 0) + more.reduce((a, [k, t]) => a + hOf(k + "：" + t, w, f - 2), 0) + .1; while (fs > 7 && need(fs) > space) fs -= .5;
          const R = []; if (c.shot) R.push({ text: c.shot, options: { fontSize: fs, breakLine: true } }); if (c.line) R.push({ text: c.line, options: { fontSize: fs, bold: true, breakLine: true, paraSpaceBefore: 4 } }); more.forEach(([k, t], n) => R.push({ text: `${k}：${t}`, options: { fontSize: fs - 2, color: SUB, breakLine: n < more.length - 1, paraSpaceBefore: n ? 0 : 4 } }));
          if (R.length) s.addText(R, { ...F, x, y, w, h: space, margin: 0, valign: "top", fit: "shrink" }); }); }
        continue; }
      const C = cols(b), sum = C.reduce((a, c) => a + c[1], 0), W = C.map(c => CW * c[1] / sum - .24), size = c => { for (let f = 10.5; ; f -= .5) { const h = Math.max(...C.map(([, , v, m], i) => hOf(v(c), W[i], f) + (m ? m(c).reduce((a, [k, t]) => a + hOf(k + "：" + t, W[i], f - 1.5), 0) : 0))); if (h < H - .6 || f <= 6) return f; } };
      tables(first ? { title: b.part, s: first, y: first._y } : { title: b.part }, C.map(c => c[1]), C.map(c => c[0]), b.cuts.map(c => { const f = size(c); return C.map(([h, , v, m]) => { const t = v(c), ex = m ? m(c) : []; if (!ex.length) return { text: t, fs: f, bold: h === "台詞、字幕", color: h === "時間" ? SUB : INK }; const a = []; if (t) a.push({ text: t, block: t, fs: f, br: true }); ex.forEach(([k, x], i) => { a.push({ text: `${k}：${x}`, block: `${k}：${x}`, fs: f - 1.5, color: SUB, br: i < ex.length - 1 }); }); return a; }); }), true, 10.5);
    }
    function s_text(s, k, v, x, y, w, h) { s.addText([{ text: k, options: { fontSize: 9, color: SUB, breakLine: true } }, { text: v, options: { fontSize: 11 } }], { ...F, x, y, w, h, margin: 0, valign: "top" }); }
    return X.write({ outputType: "blob" });
  }
  return { docx: word, pptx: ppt };
})();
