/* 친절한마루닥터 — 전자브로셔 화면 동작 (StPageFlip 실물 책장 넘김)
   · PC(780px 이상): 2쪽 펼침 + 모서리를 끌면 종이처럼 말려 넘어감
   · 모바일(780px 미만): 1쪽씩, 손가락으로 끌어 넘김
   · 이전·다음·처음·마지막·쪽 번호 이동
   · 확대(배율·드래그), 전체화면, 공유(공유 시트/링크 복사), PDF 내려받기
*/
(function () {
  "use strict";

  var PAGE_COUNT = 8;
  var SHARE_URL = "https://marudoctor.pages.dev/brochure/";
  var SHARE_TITLE = "구들 학교전용 카탈로그 | 친절한마루닥터";
  var SHARE_TEXT = "친절한마루닥터 구들 학교전용 전자브로셔 (8쪽). 링크를 열면 바로 넘겨 볼 수 있어요.";

  var $ = function (id) { return document.getElementById(id); };
  var root = document.body.getAttribute("data-root") || "./";
  var imgSrc = function (n) {
    return root + "assets/img/brochure/page-" + (n < 10 ? "0" : "") + n + ".webp";
  };
  var imgAlt = function (n) { return "구들 학교전용 카탈로그 " + n + "쪽"; };

  var book = $("book");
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

  var mq = window.matchMedia("(max-width: 779.98px)");
  function isMobile() { return mq.matches; }
  function step() { return isMobile() ? 1 : 2; }

  var base = 0;            // 지금 보이는 첫 쪽의 0부터 시작하는 번호
  var flip = null;         // St.PageFlip 인스턴스
  var hasFlip = false;

  var pages = book ? Array.prototype.slice.call(book.querySelectorAll(".br-page")) : [];

  /* ── 상태 계산 ─────────────────────────────────────────────── */
  function clampBase(v) {
    v = Math.max(0, Math.min(PAGE_COUNT - 1, v));
    if (!isMobile()) v = v - (v % 2);
    return v;
  }
  function maxBase() { return isMobile() ? PAGE_COUNT - 1 : PAGE_COUNT - 2; }
  function busy() {
    try {
      return !!(flip && flip.getFlipController && flip.getFlipController().getState() === "flipping");
    } catch (err) {
      return false;
    }
  }

  /* ── 화면 상태 그리기 ──────────────────────────────────────── */
  function sync() {
    if (flip) {
      var idx = flip.getCurrentPageIndex();
      if (typeof idx === "number" && idx >= 0) base = clampBase(idx);
    }
    var first = base + 1;
    var mobile = isMobile();
    var last = mobile ? first : Math.min(first + 1, PAGE_COUNT);
    if (mobile || last === first) {
      countEl.innerHTML = first + '<small> / ' + PAGE_COUNT + '</small>';
      liveEl.textContent = first + "쪽, 전체 " + PAGE_COUNT + "쪽";
    } else {
      countEl.innerHTML = first + "-" + last + '<small> / ' + PAGE_COUNT + '</small>';
      liveEl.textContent = first + "쪽부터 " + last + "쪽, 전체 " + PAGE_COUNT + "쪽";
    }
    progressEl.style.width = (Math.min(PAGE_COUNT, base + step()) / PAGE_COUNT * 100) + "%";
    btnPrev.disabled = base <= 0;
    btnFirst.disabled = base <= 0;
    btnNext.disabled = base >= maxBase();
    btnLast.disabled = base >= maxBase();
    if (jumpInput && document.activeElement !== jumpInput) jumpInput.value = String(first);
  }

  /* ── StPageFlip 초기화 ────────────────────────────────────── */
  function initFlip() {
    if (!book || !pages.length) { fallback(); return; }
    if (!window.St || typeof St.PageFlip !== "function") { fallback(); return; }

    try {
      flip = new St.PageFlip(book, {
        width: 1350,
        height: 1910,
        size: "stretch",
        minWidth: 500,
        maxWidth: 1400,
        minHeight: 240,
        maxHeight: 3200,
        drawShadow: true,
        flippingTime: 900,
        usePortrait: isMobile(),
        startZIndex: 0,
        autoSize: true,
        maxShadowOpacity: 0.45,
        showCover: false,
        mobileScrollSupport: false,
        swipeDistance: 24,
        clickEventForward: false,
        useMouseEvents: true,
        showPageCorners: true,
        disableFlipByClick: false,
        startPage: base
      });
      flip.loadFromHTML(pages);
      flip.on("flip", function () { sync(); });
      flip.on("changeOrientation", function () { sync(); });
      flip.on("init", function () { hideLoader(); sync(); });
      hasFlip = true;
      document.body.classList.add("br-has-flip");
    } catch (err) {
      flip = null;
      hasFlip = false;
      fallback();
    }
  }

  /* 라이브러리를 못 불러왔을 때: 전체 쪽을 이어서 보여 준다. */
  function fallback() {
    hasFlip = false;
    document.body.classList.add("br-no-flip");
    if (countEl) countEl.innerHTML = "1-" + PAGE_COUNT + '<small> / ' + PAGE_COUNT + '</small>';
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
      if (base + step() > PAGE_COUNT - 1) return;
      flip.flipNext("top");
    } else {
      if (base - step() < 0) return;
      flip.flipPrev("top");
    }
  }

  function goToStart() {
    if (!hasFlip || base === 0) return;
    if (base === step()) { go(-1); return; }
    flip.turnToPage(0);
  }

  function goToEnd() {
    if (!hasFlip || base === maxBase()) return;
    if (maxBase() - base === step()) { go(1); return; }
    flip.turnToPage(PAGE_COUNT - 1);
  }

  function jumpTo(pageNo) {
    var p = parseInt(pageNo, 10);
    if (isNaN(p)) return;
    p = Math.max(1, Math.min(PAGE_COUNT, p));
    var nb = clampBase(p - 1);
    if (nb === base) return;
    if (!hasFlip) return;
    if (nb === base + step() || nb === base - step()) { go(nb > base ? 1 : -1); return; }
    flip.turnToPage(nb);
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
    zoomInner.classList.toggle("is-single", isMobile());
    var first = base + 1;
    var list = isMobile() ? [first] : [first, first + 1];
    list.forEach(function (n) {
      if (n > PAGE_COUNT) return;
      var img = document.createElement("img");
      img.src = imgSrc(n);
      img.alt = imgAlt(n);
      zoomInner.appendChild(img);
    });
    zoomTitle.textContent = (!isMobile() && first + 1 <= PAGE_COUNT)
      ? first + "-" + (first + 1) + "쪽 / 전체 " + PAGE_COUNT + "쪽"
      : first + "쪽 / 전체 " + PAGE_COUNT + "쪽";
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
    var fallback = function () {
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
      navigator.clipboard.writeText(SHARE_URL).then(ok).catch(fallback);
    } else {
      fallback();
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

    if (!zoomEl.hidden) {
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

  /* ── 처음 로딩·미리 받기 ───────────────────────────────────── */
  function hideLoader() {
    if (!loader || loader.hidden) return;
    loader.classList.add("is-done");
    setTimeout(function () { loader.hidden = true; }, 400);
  }

  function preload() {
    for (var n = 1; n <= PAGE_COUNT; n++) {
      var i = new Image();
      i.src = imgSrc(n);
    }
  }

  var firstImg = book ? book.querySelector("img") : null;
  if (firstImg && firstImg.complete && firstImg.naturalWidth) hideLoader();
  else {
    if (firstImg) {
      firstImg.addEventListener("load", hideLoader);
      firstImg.addEventListener("error", hideLoader);
    }
    setTimeout(hideLoader, 3000);
  }

  if (document.readyState === "complete") preload();
  else window.addEventListener("load", preload);

  /* ── 시작 ──────────────────────────────────────────────────── */
  if (jumpInput) jumpInput.max = String(PAGE_COUNT);

  if (location.hash) {
    var h = parseInt(location.hash.replace("#p", ""), 10);
    if (!isNaN(h) && h >= 1 && h <= PAGE_COUNT) base = clampBase(h - 1);
  }

  initFlip();
  sync();

  /* PC ↔ 모바일 전환: 2쪽 펼침 / 1쪽을 즉시 맞춘다. */
  function rebuild() {
    if (!hasFlip) return;
    var keep = base;
    try { flip.clear(); flip.destroy(); } catch (err) { /* 무시하고 새로 만든다 */ }
    flip = null;
    hasFlip = false;
    base = clampBase(keep);
    initFlip();
    sync();
  }

  function onModeChange() {
    if (!hasFlip) { sync(); return; }
    var want = isMobile() ? "portrait" : "landscape";
    try {
      flip.getSettings().usePortrait = isMobile();
      flip.getUI().update();
    } catch (err) { /* 아래에서 한 번 더 확인한다 */ }
    sync();
    setTimeout(function () {
      if (!hasFlip) return;
      var mode = null;
      try { mode = flip.getOrientation(); } catch (err) { mode = null; }
      if (mode && mode !== want) rebuild();
    }, 140);
  }

  if (mq.addEventListener) mq.addEventListener("change", onModeChange);
  else if (mq.addListener) mq.addListener(onModeChange);

  /* 창 크기가 바뀐 뒤(스크롤바가 생겼다 사라지는 경우 포함) 한 번 더 크기를 맞춘다. */
  var resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (!hasFlip) return;
      try { flip.getUI().update(); } catch (err) { /* 무시 */ }
      sync();
    }, 220);
  });
})();
