/* 친절한마루닥터 — 전자브로셔 화면 동작
   · PC: 2쪽 펼침 + 책장 넘김(3D) / 모바일: 1쪽 + 밀어 넘기기
   · 이전·다음·처음·마지막·쪽 번호 이동
   · 확대(배율·드래그), 전체화면, 공유(모바일 공유 시트 / PC 링크 복사), PDF 내려받기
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
  var pageLeft = $("page-left");
  var pageRight = $("page-right");
  var imgLeft = $("img-left");
  var imgRight = $("img-right");
  var sheet = $("sheet");
  var sheetFront = $("sheet-front");
  var sheetBack = $("sheet-back");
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

  var mq = window.matchMedia("(min-width: 780px)");
  var isSpread = mq.matches;
  var base = 0;          // 지금 보이는 첫 쪽의 0부터 시작하는 번호
  var lock = false;

  /* ── 상태 계산 ─────────────────────────────────────────────── */
  function step() { return isSpread ? 2 : 1; }
  function maxBase() { return isSpread ? PAGE_COUNT - 2 : PAGE_COUNT - 1; }
  function clampBase(v) {
    if (isSpread) v = v - (v % 2);
    return Math.max(0, Math.min(maxBase(), v));
  }

  /* ── 그리기 ────────────────────────────────────────────────── */
  function render() {
    var first = base + 1;
    if (isSpread) {
      imgLeft.src = imgSrc(first);
      imgLeft.alt = imgAlt(first);
      var second = base + 2;
      if (second <= PAGE_COUNT) {
        pageRight.classList.remove("is-empty");
        imgRight.src = imgSrc(second);
        imgRight.alt = imgAlt(second);
      } else {
        pageRight.classList.add("is-empty");
        imgRight.removeAttribute("src");
        imgRight.alt = "";
      }
      countEl.innerHTML = first + "-" + Math.min(second, PAGE_COUNT) +
        '<small> / ' + PAGE_COUNT + '</small>';
      liveEl.textContent = first + "쪽부터 " + Math.min(second, PAGE_COUNT) + "쪽, 전체 " + PAGE_COUNT + "쪽";
      progressEl.style.width = (Math.min(second, PAGE_COUNT) / PAGE_COUNT * 100) + "%";
    } else {
      imgLeft.src = imgSrc(first);
      imgLeft.alt = imgAlt(first);
      countEl.innerHTML = first + '<small> / ' + PAGE_COUNT + '</small>';
      liveEl.textContent = first + "쪽, 전체 " + PAGE_COUNT + "쪽";
      progressEl.style.width = (first / PAGE_COUNT * 100) + "%";
    }
    btnPrev.disabled = base <= 0;
    btnFirst.disabled = base <= 0;
    btnNext.disabled = base >= maxBase();
    btnLast.disabled = base >= maxBase();
    if (jumpInput && document.activeElement !== jumpInput) jumpInput.value = String(first);
  }

  function setMode() {
    isSpread = mq.matches;
    book.classList.toggle("is-spread", isSpread);
    book.classList.toggle("is-single", !isSpread);
    pageRight.hidden = !isSpread;
    base = clampBase(base);
    render();
  }

  /* ── 책장 넘김(PC) ─────────────────────────────────────────── */
  function resetSheet() {
    sheet.className = "br-sheet";
    sheet.removeAttribute("style");
  }

  function loadInto(img, url, cb) {
    var done = false;
    var fin = function () { if (done) return; done = true; cb(); };
    img.onload = fin;
    img.onerror = fin;
    img.src = url;
    if (img.complete && img.naturalWidth) fin();
    setTimeout(fin, 500);
  }

  function prepThen(pairs, cb) {
    var left = pairs.length;
    if (!left) { cb(); return; }
    pairs.forEach(function (p) {
      loadInto(p[0], p[1], function () { left -= 1; if (left === 0) cb(); });
    });
  }

  function flipNext(done) {
    var nb = base + 2;
    prepThen([[sheetFront, imgSrc(base + 2)], [sheetBack, imgSrc(nb + 1)]], function () {
      sheetFront.alt = "";
      sheetBack.alt = "";
      imgRight.src = imgSrc(nb + 2);
      imgRight.alt = imgAlt(nb + 2);
      sheet.className = "br-sheet sheet-next is-active";
      void sheet.offsetWidth;
      sheet.classList.add("is-run");
      afterTransition(sheet, function () {
        base = nb;
        render();
        resetSheet();
        if (done) done();
      });
    });
  }

  function flipPrev(done) {
    var nb = base - 2;
    prepThen([[sheetFront, imgSrc(nb + 2)], [sheetBack, imgSrc(base + 1)]], function () {
      sheetFront.alt = "";
      sheetBack.alt = "";
      imgLeft.src = imgSrc(nb + 1);
      imgLeft.alt = imgAlt(nb + 1);
      sheet.className = "br-sheet sheet-prev is-active";
      void sheet.offsetWidth;
      sheet.classList.add("is-run");
      afterTransition(sheet, function () {
        base = nb;
        render();
        resetSheet();
        if (done) done();
      });
    });
  }

  function afterTransition(el, cb) {
    var fired = false;
    var finish = function () {
      if (fired) return;
      fired = true;
      el.removeEventListener("transitionend", onEnd);
      cb();
    };
    var onEnd = function (e) {
      if (e.target === el && e.propertyName === "transform") finish();
    };
    el.addEventListener("transitionend", onEnd);
    setTimeout(finish, 760);
  }

  /* ── 밀어 넘김(모바일) ─────────────────────────────────────── */
  function slide(dir, done) {
    var nb = base + dir;
    var outFrom = "translateX(0)", outTo = dir > 0 ? "translateX(-9%)" : "translateX(9%)";
    var inFrom = dir > 0 ? "translateX(9%)" : "translateX(-9%)", inTo = "translateX(0)";
    var a = pageLeft.animate(
      [{ opacity: 1, transform: outFrom }, { opacity: 0, transform: outTo }],
      { duration: 165, easing: "ease-out", fill: "forwards" }
    );
    a.onfinish = function () {
      a.cancel();
      base = nb;
      render();
      var b = pageLeft.animate(
        [{ opacity: 0, transform: inFrom }, { opacity: 1, transform: inTo }],
        { duration: 210, easing: "ease-out" }
      );
      b.onfinish = function () { if (done) done(); };
    };
  }

  /* ── 이동 ──────────────────────────────────────────────────── */
  function go(dir) {
    if (lock) return;
    var target = base + dir * step();
    if (target < 0 || target > maxBase()) return;
    lock = true;
    var unlock = function () { lock = false; };
    if (isSpread) {
      if (dir > 0) flipNext(unlock); else flipPrev(unlock);
    } else {
      slide(dir, unlock);
    }
  }

  function goToStart() {
    if (lock || base === 0) return;
    if (Math.abs(base - 0) < step() * 2) { go(-1); return; }
    base = 0; render();
  }

  function goToEnd() {
    if (lock || base === maxBase()) return;
    if (Math.abs(maxBase() - base) < step() * 2) { go(1); return; }
    base = maxBase(); render();
  }

  function jumpTo(pageNo) {
    var p = parseInt(pageNo, 10);
    if (isNaN(p)) return;
    p = Math.max(1, Math.min(PAGE_COUNT, p));
    var nb = clampBase(p - 1);
    if (nb === base) return;
    if (isSpread && Math.abs(nb - base) === 2) { go(nb > base ? 1 : -1); return; }
    base = nb;
    render();
    var t = book.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    t.onfinish = function () { book.style.opacity = ""; };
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
    zoomInner.classList.toggle("is-single", !isSpread);
    var first = base + 1;
    var pages = isSpread ? [first, first + 1] : [first];
    pages.forEach(function (n) {
      if (n > PAGE_COUNT) return;
      var img = document.createElement("img");
      img.src = imgSrc(n);
      img.alt = imgAlt(n);
      zoomInner.appendChild(img);
    });
    zoomTitle.textContent = (isSpread && first + 1 <= PAGE_COUNT)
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

  /* ── 버튼·키보드·스와이프 ──────────────────────────────────── */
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

  var touch = null;
  book.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    touch = { x: e.clientX, y: e.clientY, t: Date.now(), moved: false };
  });
  book.addEventListener("pointermove", function (e) {
    if (!touch) return;
    if (Math.abs(e.clientX - touch.x) > 8 || Math.abs(e.clientY - touch.y) > 8) touch.moved = true;
  });
  book.addEventListener("pointerup", function (e) {
    if (!touch) return;
    var dx = e.clientX - touch.x;
    var dy = e.clientY - touch.y;
    var quick = Date.now() - touch.t < 800;
    var t = touch;
    touch = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && quick) {
      go(dx < 0 ? 1 : -1);
      return;
    }
    if (!t.moved && Math.abs(dx) < 10) {
      // 페이지를 눌러도 넘어간다(왼쪽=이전, 오른쪽=다음)
      var r = book.getBoundingClientRect();
      var ratio = (e.clientX - r.left) / r.width;
      if (isSpread) go(ratio < 0.5 ? -1 : 1);
      else go(ratio < 0.35 ? -1 : 1);
    }
  });
  book.addEventListener("pointercancel", function () { touch = null; });

  /* ── 처음 로딩·미리 받기 ───────────────────────────────────── */
  function hideLoader() {
    if (!loader) return;
    loader.classList.add("is-done");
    setTimeout(function () { loader.hidden = true; }, 400);
  }

  function preload() {
    for (var n = 1; n <= PAGE_COUNT; n++) {
      var i = new Image();
      i.src = imgSrc(n);
    }
  }

  if (imgLeft.complete && imgLeft.naturalWidth) hideLoader();
  else {
    imgLeft.addEventListener("load", hideLoader);
    imgLeft.addEventListener("error", hideLoader);
    setTimeout(hideLoader, 3000);
  }

  if (document.readyState === "complete") preload();
  else window.addEventListener("load", preload);

  /* ── 시작 ──────────────────────────────────────────────────── */
  setMode();
  if (jumpInput) jumpInput.max = String(PAGE_COUNT);

  var onModeChange = function () { setMode(); };
  if (mq.addEventListener) mq.addEventListener("change", onModeChange);
  else if (mq.addListener) mq.addListener(onModeChange);

  if (location.hash) {
    var h = parseInt(location.hash.replace("#p", ""), 10);
    if (!isNaN(h) && h >= 1 && h <= PAGE_COUNT) jumpTo(h);
  }
})();
