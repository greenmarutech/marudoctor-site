/* 친절한마루닥터 — 화면 동작
   · 모바일 메뉴
   · 스크롤 30% 뒤 하단 고정 전화 바
   · 첫 화면 시공사례 사진 슬라이드(4초마다 자동 전환)
   · FAQ 아코디언 · 카테고리/검색 필터
   · 시공사례 필터 · 상세 모달
*/
(function () {
  "use strict";

  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  /* ── 모바일 메뉴 ─────────────────────────────────────────────── */
  var hdr = $(".hdr");
  var toggle = $(".nav-toggle");
  if (hdr && toggle) {
    toggle.addEventListener("click", function () {
      var open = hdr.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
    });
    $$(".nav a", hdr).forEach(function (a) {
      a.addEventListener("click", function () {
        hdr.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* ── 2027 새해 인사 배너 (SEASON_BANNER_2027: 2027-01-11 이후 제거 예정) ──
     KST 2027-01-01 00:00 ~ 2027-01-10 23:59 에만 보여 주고, 닫으면 기억한다. */
  var season = $("#season-banner-2027");
  if (season) {
    var SEASON_START = Date.UTC(2026, 11, 31, 15, 0, 0, 0);       /* 2027-01-01 00:00 KST */
    var SEASON_END = Date.UTC(2027, 0, 10, 14, 59, 59, 999);      /* 2027-01-10 23:59:59 KST */
    var seasonNow = Date.now();
    var seasonIn = seasonNow >= SEASON_START && seasonNow <= SEASON_END;
    var seasonClosed = false;
    try { seasonClosed = window.localStorage.getItem("md_season_2027_closed") === "1"; } catch (e) {}
    if (seasonIn && !seasonClosed) {
      season.hidden = false;
      var sbClose = $(".sb-close", season);
      if (sbClose) {
        sbClose.addEventListener("click", function () {
          season.hidden = true;
          try { window.localStorage.setItem("md_season_2027_closed", "1"); } catch (e) {}
        });
      }
    } else {
      season.hidden = true;
    }
  }

  /* ── 하단 고정 전화 바 (화면 30% 이상 스크롤하면 표시) ───────── */
  var mbar = $("#mbar");
  if (mbar) {
    var onScroll = function () {
      mbar.classList.toggle("is-show", window.scrollY > window.innerHeight * 0.3);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ── 첫 화면 시공사례 사진 슬라이드 ────────────────────────────
     12곳 사진을 4초마다 바꾼다. 두 장을 겹쳐 두고 위층 투명도만
     바꾸므로 깜빡임이 없고, 다음 장은 미리 받아 두고 넘긴다. */
  var heroFig = $("[data-hero-slider]");
  var heroData = $("#hero-slides");
  if (heroFig && heroData) {
    var heroSlides = [];
    try { heroSlides = JSON.parse(heroData.textContent) || []; } catch (e) { heroSlides = []; }
    var heroLink = $(".hero-link", heroFig);
    var heroImgs = $$(".hero-img", heroFig);
    var heroCap = $(".hero-cap", heroFig);

    if (heroSlides.length > 1 && heroLink && heroImgs.length === 2) {
      var heroEvery = parseInt(heroFig.getAttribute("data-interval"), 10) || 4000;
      var heroIdx = Math.floor(Math.random() * heroSlides.length); // 무작위 시작 지점
      var heroTop = 0;        // 지금 보이는 이미지 층
      var heroCache = {};     // 미리 받아 둔 사진

      var heroLoad = function (src) {
        if (heroCache[src]) return heroCache[src];
        heroCache[src] = new Promise(function (resolve) {
          var im = new Image();
          im.onload = function () { resolve(true); };
          im.onerror = function () { resolve(false); };
          im.src = src;
        });
        return heroCache[src];
      };

      var heroShow = function (i) {
        var s = heroSlides[i];
        if (!s) return;
        heroLoad(s.src).then(function (ok) {
          if (!ok) return;
          var incoming = heroImgs[1 - heroTop];
          var outgoing = heroImgs[heroTop];
          incoming.src = s.src;
          incoming.alt = s.alt;
          if (heroCap) heroCap.textContent = s.caption;
          heroLink.setAttribute("href", s.href);
          heroLink.setAttribute("aria-label", s.label);
          requestAnimationFrame(function () {
            incoming.classList.add("is-on");
            outgoing.classList.remove("is-on");
            incoming.removeAttribute("aria-hidden");
            outgoing.setAttribute("aria-hidden", "true");
            heroTop = 1 - heroTop;
          });
        });
      };

      // 다음 장을 미리 받아 두고, 화면이 보일 때만 넘긴다.
      var heroNext = function () {
        heroIdx = (heroIdx + 1) % heroSlides.length;
        heroLoad(heroSlides[heroIdx].src);
        heroShow(heroIdx);
      };

      // 사진 위에 마우스를 올리거나 키보드 초점이 가 있으면 멈춘다.
      // 누르려는 참에 사진이 바뀌어 다른 현장이 열리는 일을 막는다.
      var heroHold = false;
      ["mouseenter", "focusin"].forEach(function (ev) {
        heroFig.addEventListener(ev, function () { heroHold = true; });
      });
      ["mouseleave", "focusout"].forEach(function (ev) {
        heroFig.addEventListener(ev, function () { heroHold = false; });
      });

      if (heroIdx !== 0) heroShow(heroIdx);   // 첫 화면부터 무작위 현장
      setInterval(function () {
        if (document.hidden || heroHold) return;
        heroNext();
      }, heroEvery);
    }
  }

  /* ── 아코디언 ────────────────────────────────────────────────── */
  function setupAccordion(container) {
    $$(".acc-item", container).forEach(function (item) {
      var btn = $(".acc-btn", item);
      var panel = $(".acc-panel", item);
      if (!btn || !panel) return;
      btn.addEventListener("click", function () {
        var open = btn.getAttribute("aria-expanded") === "true";
        if (open) {
          btn.setAttribute("aria-expanded", "false");
          panel.hidden = true;
          item.classList.remove("is-open");
          return;
        }
        // 같은 묶음 안의 다른 항목은 닫는다
        $$(".acc-item.is-open", container).forEach(function (other) {
          if (other === item) return;
          var ob = $(".acc-btn", other), op = $(".acc-panel", other);
          if (ob) ob.setAttribute("aria-expanded", "false");
          if (op) op.hidden = true;
          other.classList.remove("is-open");
        });
        btn.setAttribute("aria-expanded", "true");
        panel.hidden = false;
        item.classList.add("is-open");
      });
    });
  }

  $$(".acc").forEach(setupAccordion);

  /* ── FAQ 카테고리 · 검색 ─────────────────────────────────────── */
  var faqChips = $("#faq-chips");
  var faqSearch = $("#faq-search");
  var faqEmpty = $("#faq-empty");
  var faqAcc = $("#faq-acc");

  if (faqAcc) {
    var activeCat = "";
    var applyFaq = function () {
      var q = ((faqSearch && faqSearch.value) || "").trim().toLowerCase();
      var shown = 0;
      $$(".acc-item", faqAcc).forEach(function (item) {
        var catOk = !activeCat || item.getAttribute("data-category") === activeCat;
        var textOk = !q || item.textContent.toLowerCase().indexOf(q) !== -1;
        var show = catOk && textOk;
        item.hidden = !show;
        if (show) shown++;
      });
      if (faqEmpty) faqEmpty.hidden = shown !== 0;
    };

    if (faqChips) {
      $$(".chip-btn", faqChips).forEach(function (btn) {
        btn.addEventListener("click", function () {
          activeCat = btn.getAttribute("data-cat") || "";
          $$(".chip-btn", faqChips).forEach(function (b) {
            b.setAttribute("aria-pressed", b === btn ? "true" : "false");
          });
          applyFaq();
        });
      });
    }
    if (faqSearch) faqSearch.addEventListener("input", applyFaq);
  }

  /* ── 시공사례 필터 ───────────────────────────────────────────── */
  var grid = $("#case-grid");
  var fFacility = $("#f-facility");
  var fRegion = $("#f-region");
  var fColor = $("#f-color");
  var fReset = $("#f-reset");
  var fCount = $("#f-count");
  var caseEmpty = $("#case-empty");
  var caseMore = $("#case-more");

  if (grid) {
    var STEP = 15;          // 처음 보여줄 건수이자 한 번에 더 보여줄 건수
    var limit = STEP;

    var applyCases = function (reset) {
      var fac = fFacility ? fFacility.value : "";
      var reg = fRegion ? fRegion.value : "";
      var col = fColor ? fColor.value : "";
      if (reset) limit = STEP;
      var matched = 0;
      $$(".case-card", grid).forEach(function (card) {
        var ok = (!fac || card.getAttribute("data-facility") === fac) &&
                 (!reg || card.getAttribute("data-region") === reg) &&
                 (!col || card.getAttribute("data-color") === col);
        if (!ok) { card.hidden = true; return; }
        matched++;
        card.hidden = matched > limit;
      });
      var visible = Math.min(matched, limit);
      if (fCount) {
        fCount.innerHTML = matched > limit
          ? "전체 <b>" + matched + "</b>건 중 <b>" + visible + "</b>건 표시"
          : "전체 <b>" + matched + "</b>건";
      }
      if (caseEmpty) caseEmpty.hidden = matched !== 0;
      if (caseMore) {
        var rest = matched - visible;
        caseMore.hidden = rest <= 0;
        caseMore.innerHTML = rest > 0 ? "더 보기 <span>" + rest + "건</span>" : "더 보기";
      }
    };

    [fFacility, fRegion, fColor].forEach(function (sel) {
      if (sel) sel.addEventListener("change", function () { applyCases(true); });
    });
    if (fReset) {
      fReset.addEventListener("click", function () {
        [fFacility, fRegion, fColor].forEach(function (sel) { if (sel) sel.value = ""; });
        applyCases(true);
      });
    }
    if (caseMore) {
      caseMore.addEventListener("click", function () {
        limit += STEP;
        applyCases(false);
      });
    }

    // 주소의 ?facility= 값으로 시설 필터를 미리 걸어 준다 (홈 '이런 곳에 씁니다' 링크)
    var qFacility = "";
    try {
      qFacility = (new URLSearchParams(window.location.search).get("facility") || "").trim();
    } catch (e) { qFacility = ""; }
    if (qFacility && fFacility) {
      var hasOption = false;
      for (var oi = 0; oi < fFacility.options.length; oi++) {
        if (fFacility.options[oi].value === qFacility) { hasOption = true; break; }
      }
      if (hasOption) fFacility.value = qFacility;
    }

    applyCases(true);
  }

  /* ── 사례 상세 모달 ─────────────────────────────────────────── */
  var dlg = $("#case-dialog");
  var dlgBody = $("#dlg-body");
  var dataEl = $("#case-data");
  var cases = [];
  if (dataEl) {
    try { cases = JSON.parse(dataEl.textContent); } catch (e) { cases = []; }
  }
  var rootPrefix = dlg ? (dlg.getAttribute("data-root") || "./") : "./";
  var telRaw = (dlg && dlg.getAttribute("data-tel")) || "01055443902";
  var telHref = "tel:" + String(telRaw).replace(/^tel:/i, "").replace(/[^0-9+]/g, "");
  var telText = dlg ? dlg.getAttribute("data-tel-text") : "010-5544-3902";

  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  function renderCase(c) {
    var chips = [c.facility, c.region, c.scale, c.color].filter(Boolean)
      .map(function (v) { return "<span>" + esc(v) + "</span>"; }).join("");

    var gallery = "";
    if (c.photos && c.photos.length) {
      gallery = '<div class="dlg-gallery">' + c.photos.map(function (p) {
        return '<figure><img src="' + esc(rootPrefix + p.src) + '" alt="' + esc(p.alt) + '" ' +
               'width="1200" height="800" loading="lazy">' +
               '<figcaption>' + esc(p.caption) + "</figcaption></figure>";
      }).join("") + "</div>";
    }

    var detail = "";
    if (c.detail && Object.keys(c.detail).length) {
      detail = '<dl class="dlg-detail">' + Object.keys(c.detail).map(function (k) {
        return "<div><dt>" + esc(k) + "</dt><dd>" + esc(c.detail[k]) + "</dd></div>";
      }).join("") + "</dl>";
    }

    var video = "";
    if (c.video) {
      video = '<p class="dlg-sum"><a class="more" href="https://www.youtube.com/shorts/' +
              esc(c.video) + '" target="_blank" rel="noopener">이 현장 쇼츠 보기</a></p>';
    }

    var extra = (!c.photos || !c.photos.length) && (!c.detail || !Object.keys(c.detail).length)
      ? '<p class="dlg-sum">현장 사진과 평면은 통화로 안내해 드립니다. 비슷한 현장을 어떻게 시공했는지도 함께 설명해 드립니다.</p>'
      : "";

    dlgBody.innerHTML =
      '<h2 id="dlg-title">' + esc(c.title) + "</h2>" +
      '<div class="dlg-chips">' + chips + "</div>" +
      '<p class="dlg-sum">' + esc(c.summary) + "</p>" +
      extra + gallery + detail + video +
      '<a class="dlg-cta" href="' + esc(telHref) + '">전화로 문의하기 ' + esc(telText) + "</a>";
  }

  if (dlg && dlgBody) {
    var lastFocus = null;

    var openCase = function (slug) {
      var c = cases.filter(function (x) { return x.slug === slug; })[0];
      if (!c) return;
      lastFocus = document.activeElement;
      renderCase(c);
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
      var closeBtn = $(".dlg-close", dlg);
      if (closeBtn) closeBtn.focus();
    };

    var closeCase = function () {
      if (typeof dlg.close === "function") dlg.close();
      else dlg.removeAttribute("open");
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    };

    document.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var btn = t.closest(".case-open");
      if (btn) { openCase(btn.getAttribute("data-slug")); return; }
      if (t.closest(".dlg-close")) closeCase();
    });

    // 배경 클릭으로 닫기
    dlg.addEventListener("click", function (e) {
      var box = dlg.getBoundingClientRect();
      var inside = e.clientX >= box.left && e.clientX <= box.right &&
                   e.clientY >= box.top && e.clientY <= box.bottom;
      if (!inside) closeCase();
    });

    // 주소에 ?case=슬러그 가 있으면 바로 열기
    var params = new URLSearchParams(window.location.search);
    if (params.get("case")) openCase(params.get("case"));
  }
})();
