/* 說明書的步驟動畫：每一步有操作前（a）和操作後（b）兩張實際畫面，x、y 是游標位置（%） */
{
const TOURS = {
  start: [
    {"c": "按「寫第一支」", "a": "e5d9b7e3", "b": "8da32ebe", "x": 9.26, "y": 50.62},
    {"c": "打上片名", "a": "8da32ebe", "b": "cc0cc76a", "x": 9.68, "y": 21.71},
    {"c": "填客戶名稱，不知道的先空著", "a": "ff52404f", "b": "cfc3118e", "x": 23.68, "y": 42.67},
    {"c": "勾選這支片需要填的項目", "a": "27294e12", "b": "b0750896", "x": 41.38, "y": 50.02},
    {"c": "勾好的項目出現在下面，直接打字", "a": "65f539f3", "b": "14781e8b", "x": 37.96, "y": 50.05},
    {"c": "全部自動儲存，看到「已儲存」就可以離開", "a": "14781e8b", "b": "e9754b66", "x": 34.65, "y": 5.14}
  ],
  write: [
    {"c": "切到「撰寫」", "a": "96189974", "b": "15117c64", "x": 17.64, "y": 5.14},
    {"c": "寫這一顆要拍什麼", "a": "15117c64", "b": "fcc0eb2b", "x": 44.11, "y": 44.48},
    {"c": "寫台詞或字幕", "a": "fcc0eb2b", "b": "8bfa3e82", "x": 60.92, "y": 44.48},
    {"c": "打開「景別」選單", "a": "8bfa3e82", "b": "a50f5b52", "x": 28.7, "y": 44.2},
    {"c": "選一個景別", "a": "a50f5b52", "b": "0a346d73", "x": 28.43, "y": 69.16},
    {"c": "「運鏡」也是一樣", "a": "b85e29dd", "b": "319f0708", "x": 28.7, "y": 50.48},
    {"c": "選一個運鏡", "a": "319f0708", "b": "ce33da8c", "x": 28.43, "y": 49.66},
    {"c": "填場景、人物和道具，用「、」隔開", "a": "e0aa8436", "b": "e46af716", "x": 74.19, "y": 43.9},
    {"c": "點「放圖片」，選一張參考圖", "a": "e46af716", "b": "199dc62d", "x": 16.64, "y": 44.48},
    {"c": "按「新增 cut」，接著寫下一顆", "a": "199dc62d", "b": "63b72cc1", "x": 23.11, "y": 74.43}
  ],
  paste: [
    {"c": "按「貼上現有腳本」", "a": "ce4daff9", "b": "55999a17", "x": 35.04, "y": 71.17},
    {"c": "把整份企劃或分鏡表貼進來", "a": "55999a17", "b": "2c68c899", "x": 33.39, "y": 48.77},
    {"c": "下面會告訴你讀到幾顆 cut", "a": "2c68c899", "b": "2c68c899", "x": 33.39, "y": 76.28},
    {"c": "確認沒問題，按「加入腳本」", "a": "2c68c899", "b": "4377c8dd", "x": 68.1, "y": 84.8},
    {"c": "自動分成一顆一顆，時間也算好了", "a": "aca1c39c", "b": "aca1c39c", "x": 8.07, "y": 49.93}
  ],
  sum: [
    {"c": "切到「統整」", "a": "95976c08", "b": "0648d13a", "x": 27.87, "y": 5.14},
    {"c": "填拍攝日和集合時間", "a": "0648d13a", "b": "73d01d73", "x": 23.68, "y": 26.27},
    {"c": "同一個場景的 cut 會排在一起，點數字可以跳回去", "a": "ed299178", "b": "b732801b", "x": 40.66, "y": 50.05},
    {"c": "道具準備好了就打勾", "a": "625820dc", "b": "d41216aa", "x": 19.3, "y": 50.02},
    {"c": "補上器材，一項一列", "a": "522f45a7", "b": "d7ffc70d", "x": 23.25, "y": 49.99},
    {"c": "按 Enter，直接加下一列", "a": "d7ffc70d", "b": "190bd5a9", "x": 27.07, "y": 47.99}
  ],
  pdf: [
    {"c": "按「PDF 內容」", "a": "9bd631a9", "b": "2a552a26", "x": 81.74, "y": 5.14},
    {"c": "選「給客戶」或「給劇組」", "a": "2a552a26", "b": "e47d3d50", "x": 31.16, "y": 22.71},
    {"c": "不想印的項目，取消勾選", "a": "e47d3d50", "b": "c33d9e17", "x": 52.41, "y": 45.0},
    {"c": "按「輸出 PDF」就會下載", "a": "cb8ba935", "b": "43875505", "x": 67.97, "y": 90.84},
    {"c": "輸出的 PDF 長這樣，文字可以選取和搜尋", "a": "a775a894", "b": "a775a894", "x": -10, "y": 50}
  ],
  backup: [
    {"c": "按「返回」回到首頁", "a": "e0e6aabe", "b": "1d0b9d4c", "x": 6.43, "y": 5.14},
    {"c": "按「匯出備份」，檔案會下載到電腦", "a": "1d0b9d4c", "b": "6809557c", "x": 7.92, "y": 63.12},
    {"c": "換到另一台裝置打開網站，按「匯入備份」", "a": "e5d9b7e3", "b": "77e564e6", "x": 16.27, "y": 68.11},
    {"c": "選備份檔，腳本就回來了", "a": "77e564e6", "b": "77e564e6", "x": 8.96, "y": 44.19}
  ]
};
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches, src = k => `images/steps/${k}.webp`;
document.querySelectorAll("[data-tour]").forEach(el => {
  const S = TOURS[el.dataset.tour], n = S.length;
  el.innerHTML = `<div class="cap"><p></p><span></span></div>
<div class="stage"><div class="cam"><img alt="" width="1680" height="1050"><img alt="" width="1680" height="1050"><i class="cur"><svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 2.5v17l4.6-4.3 2.9 6.6 3-1.3-2.9-6.4h6.2z" fill="#232323" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg></i></div></div>
<div class="ctl"><button type="button" data-d="play">播放</button><button type="button" data-d="prev">上一步</button><button type="button" data-d="next">下一步</button><div class="seg">${S.map((s, i) => `<button type="button" data-i="${i}" aria-label="第 ${i + 1} 步：${s.c}"><b></b></button>`).join("")}</div></div>
<details><summary>看文字步驟</summary><ol>${S.map(s => `<li>${s.c}</li>`).join("")}</ol></details>`;
  const q = s => el.querySelector(s), cam = q(".cam"), im = el.querySelectorAll("img"), cur = q(".cur"), play = q("[data-d=play]"), segs = [...el.querySelectorAll("[data-i]")];
  let at = 0, top = 0, run = false, ended = false, touched = false, T = [], loaded = false;
  const later = (f, ms) => T.push(setTimeout(f, ms)), stop = () => { T.forEach(clearTimeout); T = []; };
  const pic = k => { if (im[top].dataset.k === k) return; const o = im[1 - top]; o.dataset.k = k; o.src = src(k); o.style.opacity = 1; im[top].style.opacity = 0; top = 1 - top; };
  const zoom = (s, z) => { const f = v => Math.max(100 - 100 * z, Math.min(0, 50 - v * z)); cam.style.transform = `translate(${f(s.x)}%,${f(s.y)}%) scale(${z})`; cur.style.transform = `scale(${1 / z})`; };
  const load = () => { if (loaded) return; loaded = true; S.forEach(s => [s.a, s.b].forEach(k => { new Image().src = src(k); })); };
  function label() {
    q(".cap p").textContent = S[at].c; q(".cap span").textContent = `${at + 1}／${n}`;
    segs.forEach((b, i) => { b.className = i < at ? "past" : i === at ? "now" : ""; b.firstChild.style.transition = "none"; b.firstChild.style.width = i < at ? "100%" : "0"; });
    q("[data-d=prev]").disabled = !at; q("[data-d=next]").disabled = at === n - 1; play.textContent = run ? "暫停" : ended ? "再看一次" : "播放";
  }
  function go(i, playing) {
    stop(); load(); at = i; run = playing; ended = false; label();
    const s = S[i], small = q(".stage").clientWidth < 620, hide = s.x < 0, near = hide ? 1 : small ? 2.1 : 1.35, far = hide || !small ? 1 : 1.4;
    cur.style.opacity = hide ? 0 : 1; cur.classList.remove("hit");
    const hold = 1700 + s.c.length * 70, bar = segs[i].firstChild;
    if (calm) { pic(s.b); cur.style.left = s.x + "%"; cur.style.top = s.y + "%"; zoom(s, small && !hide ? 1.4 : 1); }
    else {
      pic(s.a); zoom(s, near); if (!hide) { cur.style.left = s.x + "%"; cur.style.top = s.y + "%"; }
      later(() => cur.classList.add("hit"), 1050);
      later(() => pic(s.b), 1300);
      later(() => zoom(s, far), 1900);
    }
    bar.offsetWidth;
    if (playing) { bar.style.transition = calm ? "none" : `width ${1300 + hold}ms linear`; bar.style.width = "100%"; later(() => { if (i < n - 1) go(i + 1, true); else { run = false; ended = true; label(); segs[i].firstChild.style.width = "100%"; } }, 1300 + hold); }
    else bar.style.width = "100%";
  }
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; touched = true;
    if (b.dataset.i) return go(+b.dataset.i, false);
    if (b.dataset.d === "prev") return go(at - 1, false); if (b.dataset.d === "next") return go(at + 1, false);
    if (run) { stop(); run = false; label(); segs[at].firstChild.style.width = "100%"; } else go(ended ? 0 : at, true);
  });
  label(); im[0].dataset.k = S[0].a; im[0].style.opacity = 1; im[0].loading = "lazy"; im[0].src = src(S[0].a); cur.style.left = "50%"; cur.style.top = "60%";
  /* 捲到才播，捲走就停；自己按過之後就不再自動播 */
  let auto = false;
  new IntersectionObserver(([x]) => {
    if (x.isIntersecting) { load(); if (!calm && !touched && !ended && !run) { auto = true; go(at, true); } }
    else if (run) { stop(); run = false; label(); }
  }, { threshold: .55 }).observe(q(".stage"));
});
}
