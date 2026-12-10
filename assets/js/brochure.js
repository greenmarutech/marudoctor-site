/* 친절한마루닥터 — 전자브로셔 화면 동작 (StPageFlip 실물 책장 넘김)

   · PC(폭 780px 초과): 쪽마다 HTML 태그(loadFromHTML) + 2쪽 펼침.
     모서리를 끌면 종이처럼 말려 넘어가고, 앞·뒤표지는 하드커버처럼 두껍게 넘어간다.
   · 모바일(짧은 변 700px 이하 또는 폭 780px 이하): 캔버스 한 장(loadFromImages)에
     실제 3D 말림 메쉬를 그린다. DOM 조각을 다시 그리지 않아 끊김·조각 어긋남이 없다.
   · 두 방식 모두 size:'fixed' + showCover:true — 무대(#stage) 크기에서 쪽 크기를 직접 계산해
     CSS !important와 부딪히지 않는다.
   · 이전·다음·처음·마지막·쪽 번호 이동 / 확대(배율·드래그) / 전체화면 / 공유 / PDF 내려받기
*/
(function () {
  "use strict";

  var PAGE_COUNT = 8;
  var PAGE_W = 1350;
  var PAGE_H = 1910;
  /* 흰 점 1개(GIF) — 캔버스 모드는 이 빈 쪽으로 시작해, 미리 받아 둔 그림을 나중에 끼운다. */
  var BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";

  var SHARE_URL = "https://marudoctor.pages.dev/brochure/";
  var SHARE_TITLE = "구들 학교전용 카탈로그 | 친절한마루닥터";
  var SHARE_TEXT = "친절한마루닥터 구들 학교전용 전자브로셔 (8쪽). 링크를 열면 바로 넘겨 볼 수 있어요.";

  var $ = function (id) { return document.getElementById(id); };
  var root = document.body.getAttribute("data-root") || "./";
  var imgSrc = function (n) {
    return root + "assets/img/brochure/page-" + (n < 10 ? "0" : "") + n + ".webp";
  };

  var book = $("book");
  var stage = $("stage");
  var countEl = $("count");
  var progressEl = $("progress-bar");
  var liveEl = $("live");
  var loader = $("loader");
  var btnFirst = $("btn-first");
  var btnPrev = $("btn-prev");
  var btnNext = $("btn-next");
  var btnLast = $("btn-last");
  var jumpForm = $("jump-form");
  var jumpInput = $("jump-page");

  var pageEls = [];        // 쪽 DOM 8개 (HTML 방식에서 StPageFlip에 넘긴다)
  var preloaded = [];      // 미리 받아 해독한 그림 (캔버스 방식에서 쪽에 끼운다)
  var pageObjs = null;     // 캔버스 방식의 내부 쪽 객체 (flip.pages.pages)
  var flip = null;
  var hasFlip = false;
  var canvasMode = false;

  /* ── 방식 결정 ──────────────────────────────────────────────
     휴대폰(짧은 변 700px 이하)이나 좁은 창(폭 780px 이하)은 캔버스 방식.
     갤럭시 크롬에서 HTML 방식은 넘기는 장을 조각으로 다시 그리다 조각이 어긋나 깜빡인다. */
  function wantCanvas() {
    var shortSide = Math.min(window.screen ? screen.width : 9999, window.screen ? screen.height : 9999);
    return shortSide <= 700 || window.innerWidth <= 780;
  }

  /* ── 상태 계산 ─────────────────────────────────────────────── */
  function currentIndex() {
    if (!hasFlip || !flip) return 0;
    var i = flip.getCurrentPageIndex();
    return (typeof i === "number" && i >= 0) ? i : 0;
  }
  function isTwoUp() {
    try { return !!(hasFlip && flip.getOrientation() === "landscape"); } catch (err) { return false; }
  }
  /* 지금 화면에 보이는 쪽(0부터). 표지·뒷표지는 한 쪽, 속지는 두 쪽. */
  function spread() {
    var i = currentIndex();
    if (!isTwoUp() || i === 0 || i >= PAGE_COUNT - 1) return [i];
    return [i, i + 1];
  }
  function busy() {
    try {
      return !!(flip && flip.getFlipController && flip.getFlipController().getState() === "flipping");
    } catch (err) {
      return false;
    }
  }

  /* ── 화면 상태 그리기 ──────────────────────────────────────── */
  function sync() {
    var pages = spread();
    var first = pages[0] + 1;
    var last = pages[pages.length - 1] + 1;
    var atStart = pages[0] <= 0;
    var atEnd = pages[pages.length - 1] >= PAGE_COUNT - 1;

    if (pages.length > 1) {
      countEl.innerHTML = first + "-" + last + '<small> / ' + PAGE_COUNT + "</small>";
      liveEl.textContent = first + "쪽부터 " + last + "쪽, 전체 " + PAGE_COUNT + "쪽";
    } else {
      countEl.innerHTML = first + '<small> / ' + PAGE_COUNT + "</small>";
      liveEl.textContent = first + "쪽, 전체 " + PAGE_COUNT + "쪽";
    }
    progressEl.style.width = (last / PAGE_COUNT * 100) + "%";
    btnPrev.disabled = atStart;
    btnFirst.disabled = atStart;
    btnNext.disabled = atEnd;
    btnLast.disabled = atEnd;
    if (jumpInput && document.activeElement !== jumpInput) jumpInput.value = String(first);
  }

  /* ── 쪽 그림 미리 받기 ───────────────────────────────────────
     넘기는 순간에 그림을 받기 시작하면 흰 쪽이 깜빡이므로 미리 받아 해독까지 해 둔다.
     해독한 그림 객체를 계속 붙잡아 두어야 휴대폰이 메모리에서 버리지 않는다. */
  function preload() {
    for (var n = 1; n <= PAGE_COUNT; n++) {
      (function (n) {
        if (preloaded[n - 1]) return;
        var im = new Image();
        im.decoding = "async";
        im.src = imgSrc(n);
        preloaded[n - 1] = im;

        var ready = function () {
          attach(n - 1);
          if (n === 1) hideLoader();
        };
        if (im.decode) im.decode().then(ready).catch(ready);
        else { im.onload = ready; im.onerror = ready; }
      })(n);
    }
  }

  /* 캔버스 방식: 미리 받은 그림을 그 쪽에 끼운다 (라이브러리의 내부 쪽 객체에 직접 넣는다). */
  function attach(i) {
    var pg = pageObjs && pageObjs[i];
    var im = preloaded[i];
    if (pg && im && im.naturalWidth) { pg.image = im; pg.isLoad = true; }
  }
  function attachAll() {
    for (var i = 0; i < PAGE_COUNT; i++) attach(i);
  }
  function refreshPageObjs() {
    try { pageObjs = (flip && flip.pages && flip.pages.pages) || null; } catch (err) { pageObjs = null; }
  }

  /* ── StPageFlip 보정 ───────────────────────────────────────── */

  /* 캔버스를 화면의 실제 픽셀 수만큼 키워 고해상도 화면에서도 글자가 흐리지 않게 한다.
     (라이브러리 기본은 CSS 픽셀 그대로라 흐릿하다. resizeCanvas가 다시 불릴 때마다 적용) */
  function sharpCanvas(f) {
    var ui = f.getUI(), cv = ui && ui.getCanvas ? ui.getCanvas() : null;
    if (!cv || !ui.resizeCanvas) return;
    var ctx = cv.getContext("2d");
    var orig = ui.resizeCanvas.bind(ui);
    ui.resizeCanvas = function () {
      orig();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);   // 2배면 충분히 선명하고 그리는 부담도 적다
      cv.width = Math.round(cv.width * dpr);
      cv.height = Math.round(cv.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingQuality = "high";
    };
    ui.resizeCanvas();
  }

  /* 한 쪽 보기에서 '이전 쪽'이 안 넘어가는 라이브러리 버그 보정.
     라이브러리는 화면 왼쪽 끝(x=10)을 짚는데, 한 쪽 보기에서는 그 점이 쪽 모서리가 아니라 무시된다.
     책 기준 왼쪽 모서리를 짚게 바꾼다. 버튼·화살표 키·오른쪽으로 휘젓기가 모두 이 함수를 쓴다. */
  function fixFlipPrev(f) {
    var fc = f.getFlipController(), r = f.getRender();
    if (!fc || !r) return;
    fc.flipPrev = function (corner) {
      var b = r.getRect();
      fc.flip({ x: b.left + 10, y: corner === "top" ? 1 : b.height - 2 });
    };
  }

  /* ── 이전 쪽(왼쪽→오른쪽) 넘김 ────────────────────────────────
     라이브러리 2.0.7은 한 쪽 보기(portrait)에서 이전 쪽을 그릴 때 쪽 좌표를
     화면 밖(음수)으로 보내 버려, 종이가 말리지 않고 세로 커튼처럼 일자로
     밀려 들어온다. 캔버스(휴대폰) 모드에서는 접는 선을 왼쪽에서 오른쪽으로
     넘기며 종이를 말아 넘기는 장면을 직접 그린다.
       · 접는 선 왼쪽: 이전 쪽이 드러난다.
       · 접는 선 바로 옆 띠: 지금 쪽이 접혀 넘어가는 면(눌러 앉힌 형태)과 그림자.
       · 오른쪽: 아직 넘어가지 않은 지금 쪽.
     넘김은 버튼·오른쪽 휘젓기뿐 아니라, 왼쪽 45% 안에서 손가락으로 끌어도
     손가락을 따라간다(놓을 때 3분의 1을 넘으면 넘어간다). */
  function installPrevFlip(f) {
    var fc = f.getFlipController();
    var r = f.getRender();
    var pc = f.getPageCollection();
    var ui = f.getUI ? f.getUI() : null;
    if (!fc || !r || !pc) return;

    var origFlipPrev = fc.flipPrev.bind(fc);
    var origFold = fc.fold.bind(fc);
    var origDo = fc.do.bind(fc);
    var origStopMove = fc.stopMove.bind(fc);
    var origDrawFrame = r.drawFrame.bind(r);

    var pv = null;   // {from, to, u, corner, drag, startX}

    function imageOf(i) {
      var pg = pc.pages && pc.pages[i];
      return pg && pg.image && pg.image.naturalWidth ? pg.image : null;
    }
    function canPrev() { return r.getOrientation() === "portrait" && pc.getCurrentPageIndex() > 0; }
    function painting() { return !!pv && pv.corner && pv.u >= 0; }

    function begin(corner, drag) {
      var from = pc.getCurrentPageIndex();
      if (from <= 0) return false;
      if (!imageOf(from) || !imageOf(from - 1)) return false;
      pv = { from: from, to: from - 1, u: 0, corner: corner === "top" ? "top" : "bottom", drag: !!drag, startX: 0 };
      fc.setState("flipping");
      return true;
    }

    function clear() {
      pv = null;
      try { r.setBottomPage(null); r.setFlippingPage(null); r.clearShadow(); } catch (err) { /* 무시 */ }
      fc.setState("read");
      fc.reset();
    }

    function finish() {
      if (!pv) return;
      var from = pv.from;
      clear();
      if (pc.getCurrentPageIndex() === from) pc.showPrev();
    }

    function animate(to, ms, done) {
      if (!pv) return;
      var u0 = pv.u, steps = Math.max(10, Math.round(ms / 16)), frames = [];
      for (var k = 1; k <= steps; k++) {
        (function (k) {
          frames.push(function () { if (pv) pv.u = u0 + (to - u0) * (k / steps); });
        })(k);
      }
      try { r.startAnimation(frames, ms, done); } catch (err) { done(); }
    }

    function play(corner) {
      if (pv || !canPrev()) return false;
      if (!begin(corner, false)) return false;
      animate(1, 620, finish);
      return true;
    }

    function beginDrag(t) {
      if (pv || !canPrev()) return false;
      var rect = r.getRect();
      if (!begin(t.y < rect.height / 2 ? "top" : "bottom", true)) return false;
      pv.startX = t.x;
      return true;
    }

    function moveDrag(t) {
      var span = Math.max(60, r.getRect().pageWidth * 0.72);
      pv.u = Math.max(0, Math.min(1, (t.x - pv.startX) / span));
    }

    function endDrag() {
      if (!pv) return;
      var done = pv.u >= 0.3;
      pv.drag = false;
      animate(done ? 1 : 0, done ? 240 : 200, done ? finish : clear);
    }

    /* 그리기 */
    function drawFrame() {
      var ctx = r.getContext(), cv = ctx.canvas, rect = r.getRect();
      var PW = rect.pageWidth, PH = rect.height;
      var ox = rect.left + rect.width / 2, oy = rect.top;
      var cur = imageOf(pv.from), prevImg = imageOf(pv.to);
      if (!cur || !prevImg) { return origDrawFrame(); }

      var p = pv.u * pv.u * (3 - 2 * pv.u);                     // 부드럽게
      var tilt = (pv.corner === "top" ? -1 : 1) * 0.19;         // 접는 선 기울기
      var ct = Math.cos(tilt), sn = Math.sin(tilt);
      var X = PW * (-0.15 + 1.30 * p);                          // 접는 선의 중심
      var Y = PH / 2;
      var W = PW * 0.13 * Math.pow(Math.sin(Math.PI * Math.max(0, Math.min(1, p))), 0.7) + 2;
      var L = 2 * (PW + PH);

      /* 접는 선을 따라 놓인 네 점 */
      function along(d, far) { return { x: X + d * ct - far * sn, y: Y + d * sn + far * ct }; }
      var z1 = along(0, -L), z2 = along(0, L);        // 접는 선 양 끝
      var e1 = along(-W, -L), e2 = along(-W, L);      // 접힌 면 바깥선
      var a1 = { x: z1.x - L * ct, y: z1.y - L * sn }; // 더 왼쪽(화면 밖)
      var a2 = { x: z2.x - L * ct, y: z2.y - L * sn };
      /* 선을 살짝 휘어 종이가 말린 느낌을 준다 */
      var bow = PW * 0.075 * Math.sin(Math.PI * p);
      var zc = along(-bow, 0), ec = along(-W - bow, 0);
      function edge(ctx2, from, to, ctrl) {
        ctx2.moveTo(ox + from.x, oy + from.y);
        ctx2.quadraticCurveTo(ox + ctrl.x, oy + ctrl.y, ox + to.x, oy + to.y);
      }

      ctx.save();
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, cv.width, cv.height);

      /* 1. 지금 쪽 */
      ctx.drawImage(cur, ox, oy, PW, PH);

      /* 2. 드러나는 이전 쪽 (접는 선 왼쪽) */
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ox + a1.x, oy + a1.y);
      ctx.lineTo(ox + z1.x, oy + z1.y);
      ctx.quadraticCurveTo(ox + zc.x, oy + zc.y, ox + z2.x, oy + z2.y);
      ctx.lineTo(ox + a2.x, oy + a2.y);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(prevImg, ox, oy, PW, PH);
      /* 넘어가는 종이가 드리우는 그림자 (접힌 면 바깥선에서 왼쪽으로) */
      var gx = ctx.createLinearGradient(ox + e1.x, oy + e1.y, ox + e1.x - 0.5 * PW * ct, oy + e1.y - 0.5 * PW * sn);
      gx.addColorStop(0, "rgba(0,0,0,0.34)");
      gx.addColorStop(0.18, "rgba(0,0,0,0.20)");
      gx.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gx;
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.restore();

      /* 3. 접혀 넘어가는 종이 면 */
      if (W > 3) {
        ctx.save();
        ctx.beginPath();
        edge(ctx, e1, e2, ec);
        ctx.lineTo(ox + z2.x, oy + z2.y);
        ctx.quadraticCurveTo(ox + zc.x, oy + zc.y, ox + z1.x, oy + z1.y);
        ctx.closePath();
        ctx.clip();
        /* 접는 선 쪽으로 눌러 앉힌 종이 면 */
        ctx.translate(ox + X, oy + Y);
        ctx.rotate(tilt);
        ctx.scale(0.46, 1);
        ctx.rotate(-tilt);
        ctx.translate(-X, -Y);
        ctx.drawImage(cur, ox, oy, PW, PH);
        ctx.restore();

        /* 면의 명암 — 바깥선은 밝게, 접는 선은 어둡게 */
        ctx.save();
        ctx.beginPath();
        edge(ctx, e1, e2, ec);
        ctx.lineTo(ox + z2.x, oy + z2.y);
        ctx.quadraticCurveTo(ox + zc.x, oy + zc.y, ox + z1.x, oy + z1.y);
        ctx.closePath();
        ctx.clip();
        var g2 = ctx.createLinearGradient(ox + e1.x, oy + e1.y, ox + z1.x, oy + z1.y);
        g2.addColorStop(0, "rgba(255,255,255,0.55)");
        g2.addColorStop(0.3, "rgba(0,0,0,0.02)");
        g2.addColorStop(0.75, "rgba(0,0,0,0.16)");
        g2.addColorStop(1, "rgba(0,0,0,0.40)");
        ctx.fillStyle = "rgba(255,255,255,0.78)";   /* 종이 뒷면처럼 내용을 덮어 준다 */
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.restore();

        /* 종이 바깥 모서리의 밝은 선 */
        ctx.save();
        ctx.beginPath();
        edge(ctx, e1, e2, ec);
        ctx.strokeStyle = "rgba(255,255,255,0.92)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    r.drawFrame = function () {
      if (!painting()) return origDrawFrame();
      try { drawFrame(); } catch (err) { origDrawFrame(); }
    };

    /* 버튼·오른쪽 휘젓기 → 이전 쪽 */
    fc.flipPrev = function (corner) {
      if (pv) return;
      if (!play(corner)) origFlipPrev(corner);
    };

    /* 왼쪽 45%에서 끌거나, 어디서든 오른쪽으로 끌기 → 손가락을 따라오는 이전 쪽 넘김 */
    fc.fold = function (t) {
      if (pv) { if (pv.drag) moveDrag(t); return; }
      if (r.getOrientation() === "portrait") {
        var rect = r.getRect();
        var dx = 0;
        if (touchX0 !== null) {
          var box = ui.getDistElement ? ui.getDistElement().getBoundingClientRect() : null;
          dx = (t.x + (box ? box.left : 0)) - touchX0;
        }
        if (t.x <= rect.pageWidth * 0.45 || dx > 6) {
          if (beginDrag(t)) return;
        }
      }
      origFold(t);
    };
    fc.do = function (t) {
      if (pv && pv.drag) { moveDrag(t); return; }
      origDo(t);
    };
    fc.stopMove = function () {
      if (pv && pv.drag) { endDrag(); return; }
      origStopMove();
    };
  }

  /* HTML 방식에서 손가락으로 넘길 때 위아래 흔들림을 무시하고 좌우 움직임만 쓴다 (대각선 깜빡임 완화). */
  var touchY = null;
  var touchX0 = null;
  window.addEventListener("touchstart", function (e) {
    if (e.touches.length === 1) { touchY = e.touches[0].clientY; touchX0 = e.touches[0].clientX; }
    else { touchY = null; touchX0 = null; }
  }, { capture: true, passive: true });
  window.addEventListener("touchend", function () { touchY = null; touchX0 = null; }, { passive: true });
  window.addEventListener("touchcancel", function () { touchY = null; touchX0 = null; }, { passive: true });

  function lockTouchY(f) {
    var ui = f.getUI();
    if (!ui || !ui.getMousePos) return;
    var orig = ui.getMousePos.bind(ui);
    ui.getMousePos = function (x, y) {
      return orig(x, touchY === null ? y : touchY);
    };
  }

  /* ── 책 만들기 ────────────────────────────────────────────── */

  function gatherPages() {
    if (!pageEls.length && book) {
      pageEls = Array.prototype.slice.call(book.querySelectorAll(".br-page"));
    }
    return pageEls;
  }

  /* 무대(#stage) 크기에서 한 쪽 크기를 직접 계산한다 (1350:1910 비율). */
  function computeSize() {
    var sw = Math.max(1, stage.clientWidth);
    var sh = Math.max(1, stage.clientHeight);
    var twoUp = sw / sh > 1.1;
    var ph = sh;
    var pw = Math.round(ph * PAGE_W / PAGE_H);
    var maxW = twoUp ? sw / 2 : sw;
    if (pw > maxW) { pw = Math.floor(maxW); ph = Math.round(pw * PAGE_H / PAGE_W); }
    if (ph > sh) { ph = Math.floor(sh); pw = Math.round(ph * PAGE_W / PAGE_H); }
    return { pw: pw, ph: ph, twoUp: twoUp };
  }

  function applyBox(sz, twoUp) {
    var w = twoUp ? sz.pw * 2 : sz.pw;
    var set = function (prop, v) { book.style[prop] = v + "px"; };
    set("width", w); set("maxWidth", w); set("minWidth", w);
    set("height", sz.ph); set("maxHeight", sz.ph); set("minHeight", sz.ph);
  }

  function build(startIndex) {
    if (!book || !stage) return;
    if (!window.St || typeof St.PageFlip !== "function") { fallback(); return; }

    var retry = build._retry || 0;
    if (stage.clientHeight < 120 || stage.clientWidth < 120) {
      if (retry < 8) {
        build._retry = retry + 1;
        setTimeout(function () { build(startIndex); }, 60);
      } else {
        fallback();
      }
      return;
    }
    build._retry = 0;

    if (flip) {
      try { flip.destroy(); } catch (err) { /* 이미 없어졌으면 그냥 새로 만든다 */ }
      flip = null;
    }
    hasFlip = false;
    pageObjs = null;

    /* destroy()가 책(#book)까지 문서에서 떼어 내므로 무대로 되돌린다 */
    if (book.parentNode !== stage) stage.insertBefore(book, loader && loader.parentNode === stage ? loader : null);

    /* 남은 라이브러리 껍데기를 걷어내고 쪽 DOM을 책 안으로 되돌린다 */
    var leftovers = book.querySelectorAll(".stf__wrapper");
    for (var i = 0; i < leftovers.length; i++) {
      if (leftovers[i].parentNode) leftovers[i].parentNode.removeChild(leftovers[i]);
    }
    var pages = gatherPages();
    for (var j = 0; j < pages.length; j++) book.appendChild(pages[j]);

    var sz = computeSize();
    canvasMode = wantCanvas();
    document.body.classList.toggle("br-canvas", canvasMode);
    document.body.classList.toggle("br-html", !canvasMode);
    applyBox(sz, sz.twoUp);

    /* 앞·뒤표지는 하드커버처럼 (HTML 방식에서만 쓰인다) */
    for (var k = 0; k < pages.length; k++) {
      if (k === 0 || k === pages.length - 1) pages[k].setAttribute("data-density", "hard");
      else pages[k].removeAttribute("data-density");
    }

    try {
      flip = new St.PageFlip(book, {
        width: sz.pw,
        height: sz.ph,
        size: "fixed",
        usePortrait: !sz.twoUp,
        showCover: true,
        drawShadow: true,
        maxShadowOpacity: 0.4,
        flippingTime: 700,
        mobileScrollSupport: false,
        swipeDistance: 24,
        clickEventForward: false,
        useMouseEvents: true,
        showPageCorners: true,
        /* 캔버스(휴대폰)는 단순 탭으로 넘기기를 끈다 — 느린 기기에서 빠른 휘젓기가 '왼쪽 탭'으로
           잘못 읽혀 앞쪽으로 넘어가는 것을 막는다. 휘젓기·버튼으로만 넘긴다. */
        disableFlipByClick: canvasMode,
        startZIndex: 0,
        startPage: Math.max(0, Math.min(PAGE_COUNT - 1, startIndex || 0))
      });

      if (canvasMode) {
        var blanks = [];
        for (var b = 0; b < PAGE_COUNT; b++) blanks.push(BLANK);
        flip.loadFromImages(blanks);
        refreshPageObjs();
        if (!pageObjs) {
          /* 내부 구조가 바뀐 라이브러리라면 그림 주소를 직접 넘긴다 */
          var urls = [];
          for (var u = 1; u <= PAGE_COUNT; u++) urls.push(imgSrc(u));
          flip.updateFromImages(urls);
          refreshPageObjs();
        }
        sharpCanvas(flip);
        fixFlipPrev(flip);
        installPrevFlip(flip);
        attachAll();
      } else {
        flip.loadFromHTML(pages);
        lockTouchY(flip);
      }

      flip.on("flip", function () { sync(); });
      flip.on("changeOrientation", function () { sync(); });
      flip.on("init", function () { hideLoader(); sync(); });

      /* 라이브러리가 autoSize로 width:100%·max-width를 다시 넣기 때문에,
         책 상자를 계산한 크기로 한 번 더 맞춰 준다 (한 쪽 보기에서 상자가 쪽보다 넓어지지 않게) */
      applyBox(sz, sz.twoUp);
      try { flip.getUI().update(); } catch (err) { /* 다음 그리기에서 다시 맞춰진다 */ }

      hasFlip = true;
      document.body.classList.add("br-has-flip");
      document.body.classList.remove("br-no-flip");
      sync();
    } catch (err) {
      flip = null;
      hasFlip = false;
      fallback();
    }
  }

  /* 라이브러리를 못 불러왔을 때: 8쪽을 이어서 보여 준다. */
  function fallback() {
    hasFlip = false;
    document.body.classList.add("br-no-flip", "br-has-flip");
    if (countEl) countEl.innerHTML = "1-" + PAGE_COUNT + '<small> / ' + PAGE_COUNT + "</small>";
    if (progressEl) progressEl.style.width = "100%";
    [btnFirst, btnPrev, btnNext, btnLast].forEach(function (b) { if (b) b.disabled = true; });
    if (jumpForm) jumpForm.hidden = true;
    hideLoader();
    toast("책장 넘김을 불러오지 못해 전체 쪽을 이어서 보여 드려요.");
  }

  /* ── 이동 ──────────────────────────────────────────────────── */
  function go(dir) {
    if (!hasFlip || busy()) return;
    if (dir > 0) {
      if (currentIndex() >= PAGE_COUNT - 1) return;
      flip.flipNext();
    } else {
      if (currentIndex() <= 0) return;
      flip.flipPrev();
    }
  }

  function goToStart() {
    if (!hasFlip || currentIndex() === 0) return;
    flip.turnToPage(0);
    sync();
  }

  function goToEnd() {
    if (!hasFlip || currentIndex() >= PAGE_COUNT - 1) return;
    flip.turnToPage(PAGE_COUNT - 1);
    sync();
  }

  function jumpTo(pageNo) {
    var p = parseInt(pageNo, 10);
    if (isNaN(p)) return;
    p = Math.max(1, Math.min(PAGE_COUNT, p));
    if (!hasFlip) return;
    if (p - 1 === currentIndex()) return;
    flip.turnToPage(p - 1);
    sync();
    var t = book.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    if (t) t.onfinish = function () { book.style.opacity = ""; };
  }

  /* ── 확대 ──────────────────────────────────────────────────── */
  var zoomEl = $("zoom");
  var zoomInner = $("zoom-inner");
  var zoomStage = $("zoom-stage");
  var zoomLevel = $("zoom-level");
  var zoomTitle = $("zoom-title");
  var zScale = 1, zX = 0, zY = 0;

  function buildZoom() {
    zoomInner.innerHTML = "";
    var pages = hasFlip ? spread() : [0];
    var single = pages.length === 1;
    zoomInner.classList.toggle("is-single", single);
    pages.forEach(function (i) {
      if (i >= PAGE_COUNT) return;
      var img = document.createElement("img");
      img.src = imgSrc(i + 1);
      img.alt = "구들 학교전용 카탈로그 " + (i + 1) + "쪽";
      zoomInner.appendChild(img);
    });
    var first = pages[0] + 1;
    var last = pages[pages.length - 1] + 1;
    zoomTitle.textContent = (first === last)
      ? first + "쪽 / 전체 " + PAGE_COUNT + "쪽"
      : first + "-" + last + "쪽 / 전체 " + PAGE_COUNT + "쪽";
  }

  function clampPan() {
    var r = zoomStage.getBoundingClientRect();
    var maxX = Math.max(0, (r.width * zScale - r.width) / 2);
    var maxY = Math.max(0, (r.height * zScale - r.height) / 2);
    zX = Math.max(-maxX, Math.min(maxX, zX));
    zY = Math.max(-maxY, Math.min(maxY, zY));
  }

  function applyZoom() {
    zoomInner.style.transform = "translate(" + zX + "px," + zY + "px) scale(" + zScale + ")";
    zoomLevel.textContent = Math.round(zScale * 100) + "%";
  }

  function setZoom(s) {
    zScale = Math.max(1, Math.min(4, Math.round(s * 100) / 100));
    if (zScale === 1) { zX = 0; zY = 0; }
    clampPan();
    applyZoom();
  }

  function openZoom() {
    buildZoom();
    zScale = 1; zX = 0; zY = 0;
    applyZoom();
    zoomEl.hidden = false;
    document.body.style.overflow = "hidden";
    $("zoom-close").focus();
  }

  function closeZoom() {
    zoomEl.hidden = true;
    document.body.style.overflow = "";
    $("btn-zoom").focus();
  }

  if (zoomEl) {
    $("btn-zoom").addEventListener("click", openZoom);
    $("zoom-close").addEventListener("click", closeZoom);
    $("zoom-in").addEventListener("click", function () { setZoom(zScale + 0.25); });
    $("zoom-out").addEventListener("click", function () { setZoom(zScale - 0.25); });
    $("zoom-reset").addEventListener("click", function () { setZoom(1); });

    zoomEl.addEventListener("click", function (e) {
      if (e.target === zoomEl) closeZoom();
    });

    zoomStage.addEventListener("wheel", function (e) {
      e.preventDefault();
      setZoom(zScale + (e.deltaY < 0 ? 0.25 : -0.25));
    }, { passive: false });

    var drag = null;
    zoomStage.addEventListener("pointerdown", function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, sx: zX, sy: zY };
      zoomStage.classList.add("is-drag");
      zoomStage.setPointerCapture(e.pointerId);
    });
    zoomStage.addEventListener("pointermove", function (e) {
      if (!drag) return;
      zX = drag.sx + (e.clientX - drag.x);
      zY = drag.sy + (e.clientY - drag.y);
      clampPan();
      applyZoom();
    });
    var endDrag = function () {
      drag = null;
      zoomStage.classList.remove("is-drag");
    };
    zoomStage.addEventListener("pointerup", endDrag);
    zoomStage.addEventListener("pointercancel", endDrag);
    zoomStage.addEventListener("dblclick", function () {
      setZoom(zScale > 1.5 ? 1 : 2);
    });
  }

  /* ── 전체화면 ──────────────────────────────────────────────── */
  var btnFs = $("btn-full");
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function toggleFull() {
    var el = document.documentElement;
    if (!fsElement()) {
      var req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!req) { toast("이 브라우저에서는 전체화면을 지원하지 않아요."); return; }
      var p = req.call(el);
      if (p && p.catch) p.catch(function () { toast("전체화면을 열 수 없어요. 브라우저 설정을 확인해 주세요."); });
    } else {
      var ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) ex.call(document);
    }
  }
  function syncFull() {
    if (!btnFs) return;
    var on = !!fsElement();
    btnFs.setAttribute("aria-pressed", on ? "true" : "false");
    btnFs.title = on ? "전체화면 끄기" : "전체화면";
  }
  if (btnFs) {
    btnFs.addEventListener("click", toggleFull);
    document.addEventListener("fullscreenchange", syncFull);
    document.addEventListener("webkitfullscreenchange", syncFull);
  }

  /* ── 토스트 ────────────────────────────────────────────────── */
  var toastEl = $("toast");
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("is-show");
      setTimeout(function () {
        if (!toastEl.classList.contains("is-show")) toastEl.textContent = "";
      }, 300);
    }, 2600);
  }

  /* ── 공유 ──────────────────────────────────────────────────── */
  function copyLink() {
    var ok = function () { toast("브로셔 링크가 복사되었어요!"); };
    var fallbackCopy = function () {
      try {
        var ta = document.createElement("textarea");
        ta.value = SHARE_URL;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-1000px";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, SHARE_URL.length);
        var done = document.execCommand("copy");
        document.body.removeChild(ta);
        if (done) ok();
        else toast("주소창의 주소를 복사해 주세요: " + SHARE_URL);
      } catch (err) {
        toast("주소창의 주소를 복사해 주세요: " + SHARE_URL);
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(SHARE_URL).then(ok).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function shareBrochure() {
    var data = { title: SHARE_TITLE, text: SHARE_TEXT, url: SHARE_URL };
    // 모바일에서는 카톡·문자 공유 시트, PC에서는 링크를 복사해 준다.
    var mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && window.matchMedia("(pointer: coarse)").matches);
    if (mobile && navigator.share) {
      navigator.share(data).then(function () {
        /* 공유 시트에서 보냄 */
      }).catch(function (err) {
        if (err && (err.name === "AbortError" || err.name === "NotAllowedError")) return;
        copyLink();
      });
    } else {
      copyLink();
    }
  }

  var btnShare = $("btn-share");
  if (btnShare) btnShare.addEventListener("click", shareBrochure);

  /* ── 버튼·키보드 ──────────────────────────────────────────── */
  btnFirst.addEventListener("click", goToStart);
  btnPrev.addEventListener("click", function () { go(-1); });
  btnNext.addEventListener("click", function () { go(1); });
  btnLast.addEventListener("click", goToEnd);

  jumpForm.addEventListener("submit", function (e) {
    e.preventDefault();
    jumpTo(jumpInput.value);
    jumpInput.blur();
  });
  jumpInput.addEventListener("keydown", function (e) {
    if (e.key === "ArrowUp") { e.preventDefault(); jumpInput.value = String(Math.min(PAGE_COUNT, (parseInt(jumpInput.value, 10) || 1) + 1)); }
    if (e.key === "ArrowDown") { e.preventDefault(); jumpInput.value = String(Math.max(1, (parseInt(jumpInput.value, 10) || 1) - 1)); }
  });

  document.addEventListener("keydown", function (e) {
    var tag = (e.target && e.target.tagName) || "";
    var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

    if (zoomEl && !zoomEl.hidden) {
      if (e.key === "Escape") { e.preventDefault(); closeZoom(); }
      else if (e.key === "+" || e.key === "=") { e.preventDefault(); setZoom(zScale + 0.25); }
      else if (e.key === "-" || e.key === "_") { e.preventDefault(); setZoom(zScale - 0.25); }
      else if (e.key === "0") { e.preventDefault(); setZoom(1); }
      return;
    }
    if (typing) return;
    switch (e.key) {
      case "ArrowRight":
      case "PageDown":
        e.preventDefault(); go(1); break;
      case "ArrowLeft":
      case "PageUp":
        e.preventDefault(); go(-1); break;
      case "Home":
        e.preventDefault(); goToStart(); break;
      case "End":
        e.preventDefault(); goToEnd(); break;
      default:
    }
  });

  /* ── 처음 로딩 ─────────────────────────────────────────────── */
  function hideLoader() {
    if (!loader || loader.hidden) return;
    loader.classList.add("is-done");
    setTimeout(function () { loader.hidden = true; }, 400);
  }

  /* ── 시작 ──────────────────────────────────────────────────── */
  if (jumpInput) jumpInput.max = String(PAGE_COUNT);

  var startIndex = 0;
  if (location.hash) {
    var h = parseInt(location.hash.replace("#p", ""), 10);
    if (!isNaN(h) && h >= 1 && h <= PAGE_COUNT) startIndex = h - 1;
  }

  preload();
  build(startIndex);
  sync();
  setTimeout(hideLoader, 3000);

  /* 창 크기가 바뀌면 보던 쪽을 유지한 채 다시 만든다 (새로고침하지 않는다).
     휴대폰 주소창·툴바가 접혔다 펴지는 높이 변화(화면의 25% 미만)는 무시 —
     책을 다시 만들면 깜빡이므로. */
  var lastW = window.innerWidth, lastH = window.innerHeight, resizeTimer = null;
  window.addEventListener("resize", function () {
    var w = window.innerWidth, h = window.innerHeight;
    if (w === lastW && Math.abs(h - lastH) < lastH * 0.25) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      lastW = window.innerWidth;
      lastH = window.innerHeight;
      if (!book || !stage) return;
      var keep = hasFlip ? currentIndex() : 0;
      build(keep);
      sync();
    }, 250);
  });
})();
