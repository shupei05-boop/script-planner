/* 把一支腳本排成 A4 PDF（文字可選取、可搜尋） */
const ScriptPDF = (() => {
  let ready = null;
  const b64 = async (url, tick) => {
    const r = await fetch(url); if (!r.ok) throw new Error("font " + r.status);
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); tick(n += value.length); }
    const u = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = "";
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
    return btoa(s);
  };
  const load = say => ready ||= (async () => {
    const got = [0, 0, 0], tick = i => n => { got[i] = n; say(`準備字型 ${Math.min(99, Math.round((got[0] + got[1] + got[2]) / 98648))}%`); };
    const [r, b, l] = await Promise.all([b64("fonts/regular.ttf?v=7", tick(0)), b64("fonts/bold.ttf?v=7", tick(1)), b64("fonts/light.ttf?v=7", tick(2)), new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.10/pdfmake.min.js"; s.onload = ok; s.onerror = no; document.head.append(s); })]);
    pdfMake.vfs = { "r.ttf": r, "b.ttf": b, "l.ttf": l };
    pdfMake.fonts = { TC: { normal: "r.ttf", bold: "b.ttf", italics: "r.ttf", bolditalics: "b.ttf" }, Num: { normal: "l.ttf", bold: "l.ttf" } };
  })().catch(e => { ready = null; throw e; });

  /* 黑白灰、沒有線條；左欄放標題或編號，右側內容共用同一條起始線 */
  const INK = "#232323", SUB = "#707070", GAP = 20;
  const T = s => String(s ?? "").replace(/[\u{1F000}-\u{1FAFF}\uFE0F\u200D]/gu, "").trim();
  const none = (y, x = GAP) => ({ hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: i => x, paddingTop: () => 0, paddingBottom: () => y });
  const small = (t, m = [0, 0, 0, 2]) => ({ text: t, fontSize: 8, color: SUB, margin: m });
  const box = done => ({ canvas: [{ type: "rect", x: 0, y: 3, w: 8, h: 8, lineWidth: .7, lineColor: SUB, ...(done ? { color: INK } : {}) }] });
  const grid = (widths, rows, y = 9) => ({ layout: none(y), table: { widths, dontBreakRows: true, body: rows } });
  const wd = d => { const m = /^(\d+)-(\d+)-(\d+)$/.exec(d || ""); return m ? `${m[1]}/${m[2]}/${m[3]}（${"日一二三四五六"[new Date(+m[1], m[2] - 1, +m[3]).getDay()]}）` : ""; };
  const num = i => String(i + 1).padStart(2, "0");

  function build(p, o) {
    const S = o.sec, g = o.gather, wide = o.dir === "landscape", M = wide ? 54 : 44, A = wide ? 84 : 62, out = [], nos = a => a.map(i => g.L[i]).join("、"), multi = p.parts.length > 1;
    const total = p.cuts.reduce((s, c) => s + o.secOf(c), 0), est = p.cuts.some(c => !(parseFloat(c.sec) > 0));
    const part = (title, body, n = 1) => out.push({ unbreakable: n <= 20, columnGap: 0, margin: [0, 0, 0, 22], columns: [{ width: A + GAP, text: title, bold: true, fontSize: 11, characterSpacing: .8 }, { width: "*", stack: [body] }] });
    const facts = (a, n = 3, W = Array(n).fill("*")) => { a = a.filter(x => T(x[1])); const rows = []; for (let i = 0; i < a.length; i += n) rows.push([...a.slice(i, i + n), ...Array(n).fill(["", ""])].slice(0, n).map(([k, v]) => k ? { stack: [small(k), { text: T(v), fontSize: 10 }] } : "")); return rows.length ? grid(W, rows, 9) : null; };

    out.push({ text: T(p.title) || "未命名腳本", bold: true, fontSize: 24, lineHeight: 1.3, characterSpacing: 1.6, margin: [0, 0, 0, 30] });
    if (S.has("info")) {
      const f = facts([["客戶", p.client], ["類型", p.kind], ["平台", p.platform], ["比例", p.ratio], ["片長", total && !p.parts.length ? (est ? "約 " : "") + Math.round(total) + " 秒" : ""], ["交片日", wd(p.due)], ["版本", p.ver]], wide ? 6 : 3);
      if (f) part("基本資訊", f);
    }
    /* 企劃：左欄名稱，右邊內容；沒填的不出現 */
    o.PLAN.forEach(([k, t, f]) => {
      if (S.has(k)) { const r = f.map(([a, n]) => [n, wd(p[a]) || T(p[a])]).filter(x => x[1]); if (r.length) part(t, grid([wide ? 86 : 70, "*"], r.map(([n, v]) => [{ text: n, color: SUB, fontSize: 9.5 }, v]), 7), r.reduce((s, x) => s + x[1].split("\n").length + Math.floor(x[1].length / (wide ? 48 : 30)), 0)); }
      if (k === "plan" && S.has("cast")) { const r = p.cast.filter(x => T(x.role) || T(x.name)); if (r.length) { const K = ["name", "look", "desc"].filter(a => r.some(x => T(x[a]))); part("演員", grid([wide ? 86 : 70, ...K.map(a => a === "name" ? (wide ? 90 : 60) : "*")], r.map(x => [{ text: T(x.role), color: SUB, fontSize: 9.5 }, ...K.map(a => T(x[a]))]), 7), r.length); } }
    });
    if (S.has("call")) { const f = facts([["拍攝日", wd(p.date)], ["集合", p.call], ["預計收工", p.wrapt], ["地點", p.place], ["地址", p.addr], ["停車、進場", p.park], ["天氣", p.wx], ["日出、日落", p.sun]]); if (f) part("通告", f); }
    if (S.has("flow")) { const r = p.flow.filter(x => T(x.what) || x.time); if (r.length) part("流程", grid([r.some(x => T(x.time).length > 6) ? 76 : 50, "*"], r.map(x => [T(x.time), T(x.what)])), T(r.map(x => x.what).join("\n")).split("\n").length); }
    if (S.has("crew")) { const r = p.crew.filter(x => T(x.role) || T(x.name)); if (r.length) part("聯絡人", grid(["*", "*", "*", 50], r.map(x => [{ text: T(x.role), color: SUB }, T(x.name), T(x.phone), T(x.time)])), r.length); }

    if (S.has("script") && p.cuts.length) {
      o.groups.forEach((G, gi) => {
      const q = G.part; if (!G.idx.length) return;
      if (q) {
        const f = facts([["主角", q.who], ["長度", q.len], ["賣點", q.point], ["封面大字", q.cover], ["文案第一行", q.copy], ["置頂留言", q.pin]], 3, wide ? [240, 182, "*"] : undefined);
        out.push({ ...(out.length > 1 ? { pageBreak: "before" } : {}), margin: [0, 0, 0, 4], columnGap: 0, columns: [{ width: A + GAP, text: o.nth(gi), bold: true, fontSize: 11, characterSpacing: .8, margin: [0, 5, 0, 0] }, { width: "*", stack: [{ text: T(q.head) || T(q.name), bold: true, fontSize: 16, characterSpacing: .9, margin: [0, 0, 0, 7] }, ...(f ? [f] : [])] }] });
      }
      const has = k => G.idx.some(i => T(p.cuts[i][k])), pic = S.has("pic") && G.idx.some(i => o.pics[p.cuts[i].id]), sc = S.has("tags") && has("scene"), br = S.has("note") && has("broll"), nt = S.has("note") && has("note"), sn = S.has("note") && has("snd"), side = br || nt || sn, cam = S.has("cam") && (has("size") || has("move")), pw = wide ? 84 : 60;
      const W = [wide ? 22 : 20, wide ? 44 : 40], H = ["Cut", "時間"];
      if (pic) W.push(pw), H.push("參考圖"); if (sc) W.push(wide ? 61 : 46), H.push("場景"); const cs = [["size", "景別"], ["move", "運鏡"]].filter(x => cam && has(x[0])); if (wide) cs.forEach(x => (W.push(44), H.push(x[1]))); else if (cam) W.push(48), H.push(cs.map(x => x[1]).join("、"));
      W.push("*", "*"); H.push("畫面", "台詞、字幕");
      if (side) W.push(wide ? 104 : 72), H.push([sn && "收音", br && "B-roll", nt && "備註"].filter(Boolean).join("、"));
      let t = 0;
      const rows = G.idx.map((ci, i) => {
        const c = p.cuts[ci];
        const s = o.secOf(c), a = t; t += s;
        const r = [{ text: num(i), font: "Num", fontSize: 14, lineHeight: 1, margin: [0, -1.5, 0, 0] }, { text: s ? `${+a.toFixed(1)}–${+t.toFixed(1)} 秒` : "", fontSize: 8.5, color: SUB, characterSpacing: 0, margin: [0, 1.5, 0, 0] }];
        if (pic) { const im = o.pics[c.id]; r.push(im ? { image: im.data, fit: [pw, wide ? 130 : 105], margin: [0, 2, 0, 0] } : ""); }
        if (sc) r.push({ text: T(c.scene), fontSize: 9, margin: [0, 1, 0, 0] });
        if (cam && wide) r.push(...cs.map(x => c[x[0]]).map(x => ({ text: T(x), fontSize: 9, characterSpacing: 0, margin: [0, 1, 0, 0] }))); else if (cam) r.push({ text: [T(c.size), T(c.move)].filter(Boolean).join("\n"), fontSize: 9, margin: [0, 1, 0, 0] });
        const tag = S.has("tags") ? [c.who, c.prop].map(x => T(x).replace(/\n/g, "、")).filter(Boolean).join("　") : "";
        r.push({ stack: [T(c.shot), ...(tag ? [small(tag, [0, 3, 0, 0])] : [])] }, { text: T(c.line), bold: true });
        if (side) { const a = [["收音", c.snd], ["B-roll", c.broll], ["備註", c.note]].filter(x => T(x[1])); r.push({ stack: a.length ? a.map(([l, x], n) => ({ text: [{ text: l + "　", fontSize: 8, color: SUB }, T(x)], fontSize: 9, margin: [0, n ? 3 : 1, 0, 0] })) : [""] }); }
        return r;
      });
      out.push({ layout: { hLineWidth: () => .5, vLineWidth: () => .5, hLineColor: () => "#d9d9d9", vLineColor: () => "#d9d9d9", paddingLeft: () => wide ? 7 : 6, paddingRight: () => wide ? 7 : 6, paddingTop: i => i ? 5.5 : 4, paddingBottom: i => i ? 4 : 3 }, table: { headerRows: 1, keepWithHeaderRows: 1, widths: W, dontBreakRows: true, body: [H.map(x => ({ text: x, fontSize: 8.5, fillColor: "#f4f4f4" })), ...rows] }, margin: [0, 2, GAP, 26] });
      });
    }
    if (S.has("scene") && g.scene.some(x => x[0] !== "未填場景")) part("場景", grid(["*", "*", "*"], g.scene.map(([s, a]) => [T(s), "Cut " + nos(a), { text: T([...new Set(a.flatMap(i => o.split(p.cuts[i].who)))].join("、")), color: SUB }])), g.scene.length);
    if (S.has("who") && g.who.length) part("演出", grid(["*", "*"], g.who.map(([k, a]) => [T(k), (multi ? "" : "Cut ") + g.whole(k, a)])), g.who.length);
    const tick = a => grid([8, "*", wide ? 200 : 110], a.map(([ok, t, c]) => [box(ok), T(t), { text: c, color: SUB }]));
    if (S.has("broll") && g.broll.length) part("B-roll", tick(g.broll.map(b => [p.got.includes(b.key), b.t, "Cut " + g.L[b.i]])), g.broll.length);
    if (S.has("prop") && g.prop.length) part("道具服裝", tick(g.prop.map(([k, a]) => [p.got.includes("p:" + k), k, "Cut " + nos(a)])), g.prop.length);
    if (S.has("gear")) { const r = p.gear.filter(x => T(x.t)); if (r.length) part("器材", tick(r.map(x => [x.ok, x.t, ""])), r.length); }
    if (S.has("asks")) { const r = p.asks.filter(x => T(x.t)); if (r.length) part("待確認", grid([8, "*"], r.map(x => [box(x.ok), T(x.t)])), r.length); }
    if (S.has("memo") && T(p.memo)) part("備忘", { text: T(p.memo) }, T(p.memo).split("\n").length);
    return {
      pageSize: "A4", pageOrientation: o.dir, pageMargins: [M, wide ? 48 : M, M - GAP, 44], content: out, info: { title: T(p.title) || "腳本" },
      defaultStyle: { font: "TC", fontSize: 10.5, lineHeight: 1.4, characterSpacing: .35, color: INK },
      footer: (n, all) => ({ columns: [{ text: T(o.foot) }, { text: `${n} / ${all}`, alignment: "right" }], fontSize: 8, color: SUB, margin: [M, 14, M, 0] })
    };
  }
  return { async make(p, o, say) {
    await load(say); say("排版中…"); await new Promise(r => setTimeout(r, 30));
    return new Promise((ok, no) => { try { pdfMake.createPdf(build(p, o)).getBlob(ok); } catch (e) { no(e); } });
  } };
})();
