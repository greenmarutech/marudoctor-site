#!/usr/bin/env python3
"""친절한마루닥터 정적 사이트 빌드.

content/*.json  →  index.html · cases/index.html · faq/index.html
                   brochure/index.html · 404.html
                   robots.txt · sitemap.xml · llms.txt

사용법
    cd work/marudoctor-site
    python3 build.py

외부 라이브러리 없이 파이썬 3만 있으면 됩니다.
"""
import json
import os
import html
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent


def load(rel):
    with open(ROOT / "content" / rel, encoding="utf-8") as f:
        return json.load(f)


SITE = load("site.json")
SHORTS = load("shorts.json")
CASES = load("cases.json")["items"]
FAQ = load("faq.json")
FAQ_ITEMS = FAQ["items"]

BASE = SITE["urls"]["base"].rstrip("/")
PHONE = SITE["phone"]
BRAND = SITE["brand"]
URLS = SITE["urls"]
# 사이트 내용 기준일. 쇼츠·사례에 더 뒤 날짜가 있으면 그쪽을 쓴다(쇼츠 자동 반영이 lastmod에 묻히지 않게).
CONTENT_UPDATED = "2026-12-22"
# IndexNow 인증 키 (파일명 {키}.txt 내용도 같은 값). 공개 검증용 값이라 비밀값 아님.
INDEXNOW_KEY = "afeb475636e124a4d5e5ca10dc8dbd35"


def _content_date():
    dates = [CONTENT_UPDATED]
    for v in SHORTS["items"]:
        d = str(v.get("published") or "")[:10]
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", d):
            dates.append(d)
    for c in CASES:
        d = str(c.get("date") or "")
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", d):
            dates.append(d)
    return max(dates)


UPDATED = _content_date()


def _asset_version():
    """CSS·JS를 고칠 때마다 주소가 바뀌도록 짧은 해시를 붙인다(브라우저 캐시 무력화)."""
    import hashlib
    h = hashlib.sha1()
    for rel in ("assets/css/style.css", "assets/js/app.js"):
        h.update((ROOT / rel).read_bytes())
    return h.hexdigest()[:8]


ASSET_V = _asset_version()

# 가격·상담은 전화·문자·카카오톡. 회사 정보(상호·홈페이지) 링크는 만들지 않는다.
TEL = PHONE["tel"]
TEL_DISPLAY = PHONE["display"]
KAKAO = SITE.get("kakao") or {}
KAKAO_CHAT = KAKAO.get("chat") or "https://pf.kakao.com/_xlxiiUxb/chat"
SMS_BODY = SITE["hero"].get("sms_body") or ""
SMS_HREF = f"sms:{TEL}?&body={quote(SMS_BODY, safe='')}"

COLOR_SWATCH = {
    "스위트오크": ("#B07A4E", "#8A5B36"),
    "오크스트립": ("#C6A379", "#A17C54"),
    "그레이쏘컷": ("#A8A59E", "#86847E"),
    "내추럴오크": ("#D8BE95", "#B5976B"),
    "마호가니": ("#8E5A3C", "#6B3F27"),
}


def esc(s):
    return html.escape(str(s), quote=False)


def a_esc(s):
    return html.escape(str(s), quote=True)


# ── 아이콘 ────────────────────────────────────────────────────────────────
PHONE_ICON = (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">'
    '<path d="M6.62 10.79c1.44 2.83 3.76 5.15 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 '
    '1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 '
    '0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>'
)

BOOK_ICON = (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
    '<path d="M12 6.6C10.4 5.4 8.4 4.8 5.6 4.8H4.2v13.4h1.4c2.8 0 4.8.6 6.4 1.8 1.6-1.2 3.6-1.8 6.4-1.8h1.4V4.8h-1.4c-2.8 0-4.8.6-6.4 1.8z"/>'
    '<path d="M12 6.6v13.4"/></svg>'
)

SMS_ICON = (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
    '<path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v8A1.5 1.5 0 0 1 19.5 16H10l-4.5 3.5V16h-1A1.5 1.5 0 0 1 3 14.5v-8A1.5 1.5 0 0 1 4.5 5z"/>'
    '<path d="M7.5 9.2h9M7.5 12.2h6"/></svg>'
)

KAKAO_ICON = (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="1.9" stroke-linejoin="round">'
    '<path d="M12 4.2c-4.9 0-8.8 3-8.8 6.8 0 2.3 1.5 4.3 3.8 5.6-.2.7-.6 2.4-.6 2.8 0 .5.4.6.8.4.3-.2 2.5-1.7 3.5-2.4.4 0 .9.1 1.3.1 4.9 0 8.8-3 8.8-6.8s-3.9-6.5-8.8-6.5z"/>'
    '</svg>'
)

GLASS_ICON = (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'
)

TRUST_ICONS = {
    "shield": '<path d="M12 3.6l7 2.6v5.3c0 4.3-2.8 7.5-7 8.9-4.2-1.4-7-4.6-7-8.9V6.2l7-2.6z"/><path d="M8.6 12.1l2.3 2.3 4.5-4.6"/>',
    "signal": '<circle cx="12" cy="15.4" r="1.5"/><path d="M8.5 12a5 5 0 0 1 7 0M5.8 9.2a8.8 8.8 0 0 1 12.4 0"/>',
    "layers": '<path d="M12 4.2l8 4.2-8 4.2-8-4.2 8-4.2z"/><path d="M4 12l8 4.2 8-4.2M4 15.6l8 4.2 8-4.2"/>',
    "grid": '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/>',
    "doc": '<path d="M6.5 3.8h7l4 4v12.4h-11z"/><path d="M13.5 3.8v4h4M9.3 12.4h5.4M9.3 15.8h3.6"/>',
}

PLACE_ICONS = {
    "shop": '<path d="M4 9h16M4.8 9v10.5h14.4V9M9.4 19.5v-4.6h5.2v4.6M7.6 9V6.4h8.8V9"/>',
    "office": '<path d="M4.5 20V7.5h6.5V20M11 20V3.5h8.5V20M7 11h1.2M7 15h1.2M14.5 7.5h1.2M14.5 11.5h1.2M14.5 15.5h1.2"/>',
    "school": '<path d="M3 9.4L12 5l9 4.4-9 4.4-9-4.4zM7.4 11.9V16c0 1.2 2.1 2.1 4.6 2.1s4.6-.9 4.6-2.1v-4.1"/>',
    "hospital": '<path d="M5 4h14v16H5zM12 8.4v7.2M8.4 12h7.2"/>',
    "church": '<path d="M12 3.2v4.4M10 5.4h4M6 21V11.2l6-4.4 6 4.4V21M10 21v-4.6h4V21"/>',
    "pension": '<path d="M3.5 11.4L12 5l8.5 6.4M6 10.5V21h12V10.5M10 21v-4.8h4V21"/>',
    "officetel": '<path d="M7 21V4h10v17M4.5 21h15M10 8h1.2M13 8h1.2M10 12h1.2M13 12h1.2M10 16h1.2M13 16h1.2"/>',
    "gov": '<path d="M3 10.2L12 4.6l9 5.6M4.5 10.6V21M19.5 10.6V21M2.5 21h19M9.5 21v-6h5v6"/>',
}


# ── 공통 조각 ─────────────────────────────────────────────────────────────
def header(active, root):
    items = [
        ("시공사례", f"{root}cases/", "cases"),
        ("쇼츠", f"{root}#shorts", "shorts"),
        ("자주 묻는 질문", f"{root}faq/", "faq"),
        ("카탈로그", f"{root}brochure/", "brochure"),
    ]
    links = []
    for label, href, key in items:
        cls = ' class="is-active"' if key == active else ""
        links.append(f'<a href="{href}"{cls}>{esc(label)}</a>')
    nav = "".join(links)
    return f"""
<header class="hdr" id="top">
  <div class="hdr-in">
    <a class="brand" href="{root}" aria-label="{a_esc(BRAND['name'])} 홈">
      <img class="brand-mark" src="{root}assets/img/logo-symbol.webp" alt="" width="44" height="44" decoding="async">
      <span class="brand-txt"><b>{esc(BRAND['name'])}</b><small>{esc(BRAND['sub'])}</small></span>
    </a>
    <nav class="nav" id="nav" aria-label="주요 메뉴">{nav}</nav>
    <a class="phone-chip" href="tel:{TEL}" aria-label="{a_esc(TEL_DISPLAY)}로 전화 걸기">
      {PHONE_ICON}<span>{esc(TEL_DISPLAY)}</span>
    </a>
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="nav" aria-label="메뉴 열기">
      <span></span>
    </button>
  </div>
</header>"""


def footer(root):
    return f"""
<footer class="ftr">
  <div class="wrap ftr-in">
    <div class="ftr-brand">
      <b>{esc(BRAND['name'])}</b>
      <p>{esc(SITE['footer']['line'])}</p>
      <p class="ftr-mfg">{esc(SITE['footer']['mfg'])}</p>
    </div>
    <ul class="ftr-links">
      <li><a href="tel:{TEL}">{esc(TEL_DISPLAY)}</a></li>
      <li><a href="{a_esc(SMS_HREF)}">문자로 견적 문의</a></li>
      <li><a href="{a_esc(KAKAO_CHAT)}" target="_blank" rel="noopener">카카오톡 상담</a></li>
      <li><a href="{a_esc(URLS['youtube'])}" target="_blank" rel="noopener">유튜브 {esc(URLS['youtube_handle'])}</a></li>
      <li><a href="{a_esc(URLS['blog'])}" target="_blank" rel="noopener">블로그 {esc(URLS['blog_handle'])}</a></li>
    </ul>
    <p class="copy">{esc(SITE['footer']['copyright'])}</p>
    <p class="ftr-note">{esc(SITE['disclaimer'])}</p>
  </div>
</footer>"""


def mobile_bar():
    return f"""
<div class="mbar" id="mbar">
  <div class="mbar-in">
    <a class="m-call" href="tel:{TEL}" aria-label="{a_esc(TEL_DISPLAY)}로 전화 걸기">
      <span class="m-txt"><span class="m-label">{esc(PHONE['cta'])}</span><span class="m-num">{esc(TEL_DISPLAY)}</span></span>
      {PHONE_ICON}
    </a>
    <a class="m-short m-sms" href="{a_esc(SMS_HREF)}" aria-label="문자로 견적 문의">{SMS_ICON}<span>문자</span></a>
    <a class="m-short m-kakao" href="{a_esc(KAKAO_CHAT)}" target="_blank" rel="noopener" aria-label="카카오톡 상담">{KAKAO_ICON}<span>카톡</span></a>
  </div>
</div>"""


def call_button(extra_class=""):
    return f"""
    <a class="call-btn {extra_class}" href="tel:{TEL}">
      <span><span class="cb-label">{esc(PHONE['cta'])}</span><span class="cb-num">{esc(TEL_DISPLAY)}</span></span>
      <span class="cb-icon" aria-hidden="true">{PHONE_ICON}</span>
    </a>"""


def catalog_link(root):
    """히어로 전자카탈로그 강조 카드 버튼(전폭)."""
    h = SITE["hero"]
    sub = h.get("brochure_sub") or "제품·사양·시공사례 한눈에 보기"
    return f"""
      <a class="hero-brochure" href="{root}brochure/" aria-label="{a_esc(h['brochure_cta'])} — {a_esc(sub)}">
        <span class="hb-icon" aria-hidden="true">{BOOK_ICON}</span>
        <span class="hb-txt">
          <span class="hb-title">{esc(h['brochure_cta'])}</span>
          <span class="hb-sub">{esc(sub)} <span class="hb-arrow" aria-hidden="true">→</span></span>
        </span>
      </a>"""


def jsonld(graph):
    return json.dumps({"@context": "https://schema.org", "@graph": graph},
                      ensure_ascii=False, indent=2)


def person_node():
    return {
        "@type": "Person",
        "@id": f"{BASE}/#person",
        "name": BRAND["name"],
        "jobTitle": BRAND["job"],
        "description": "구들 전기온돌강화마루를 상담하고 시공합니다. 전기판넬·전기필름을 쓰던 현장을 걷어내고 건식 바닥난방으로 바꿔 왔습니다.",
        "telephone": "+82-10-5544-3902",
        "url": f"{BASE}/",
        "image": f"{BASE}/assets/img/og-image.jpg",
        "knowsAbout": ["전기온돌강화마루", "구들 바닥난방", "건식 난방", "강화마루 시공"],
        "areaServed": ["경기도 화성시", "경기도 수원시", "대한민국"],
        "sameAs": [URLS["youtube"], URLS["blog"]],
    }


def service_node():
    """시공 서비스 한 덩어리로 안내한다.

    예전에는 `Product` 노드를 따로 두어 제품 규격을 실었지만, 가격(offers)과
    리뷰가 없는 Product는 구글 서치콘솔에서 '제품 스니펫 심각한 문제'로 잡혔다.
    임의 가격·가짜 리뷰를 넣는 대신, 제품 정보를 Service의 설명과
    serviceOutput(제공 결과물)으로 옮겨 Product 타입을 없앴다.
    """
    specs = (
        "동화자연마루 강화마루(E0 보드)에 발열체를 넣은 일체형(380 × 1,200 × 10 mm, "
        "소비전력 90 W). 마루별 과승방지센서 ST22 내장(60 ℃ 개별 차단), "
        "KTR 전기안전인증·RRA 전자파 적합성 인증."
    )
    return {
        "@type": "Service",
        "@id": f"{BASE}/#service",
        "name": "구들 전기온돌강화마루",
        "serviceType": "전기온돌강화마루 바닥난방 시공",
        "provider": {"@type": "Person", "name": BRAND["name"], "telephone": "+82-10-5544-3902"},
        "areaServed": {"@type": "Country", "name": "대한민국"},
        "description": (
            "기존 바닥을 뜯지 않고 12 mm 덧시공하는 건식 바닥난방. 판넬·필름 철거 후 재시공, "
            "학교·병원·교회·상가·주택 현장. " + specs
        ),
        "serviceOutput": {
            "@type": "Thing",
            "name": "구들 전기온돌강화마루 (일체형 mds11 스위트오크)",
            "description": specs,
        },
        "availableChannel": {"@type": "ServiceChannel", "servicePhone": "+82-10-5544-3902"},
    }


def faq_node(items):
    return {
        "@type": "FAQPage",
        "@id": f"{BASE}/#faq",
        "mainEntity": [
            {
                "@type": "Question",
                "name": item["q"],
                "acceptedAnswer": {"@type": "Answer", "text": " ".join(item["a"])},
            }
            for item in items
        ],
    }


KST = timezone(timedelta(hours=9))


def iso_kst_datetime(value):
    """VideoObject.uploadDate는 시간대까지 붙은 ISO 8601이어야 한다.

    `2026-12-13`처럼 날짜만 있으면 그날 09:00 한국 시간으로 채우고,
    시간이 있는데 시간대가 없으면 한국 시간으로 본다. 서치콘솔의
    'uploadDate에 시간대가 없습니다/잘못된 날짜' 경고를 막는다.
    """
    s = str(value or "").strip() or UPDATED
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
        return f"{s}T09:00:00+09:00"
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        return f"{UPDATED}T09:00:00+09:00"
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=KST)
    return dt.isoformat(timespec="seconds")


def short_label(v):
    """카드 둘째 줄에 쓸 '현장 · 면적'. 자동 반영분은 비어 있을 수 있다."""
    return " · ".join(
        x for x in (str(v.get("site") or "").strip(), str(v.get("area") or "").strip()) if x
    )


def short_site(v):
    return str(v.get("site") or "").strip()


def video_nodes():
    out = []
    for v in SHORTS["items"]:
        site = short_site(v)
        node = {
            "@type": "VideoObject",
            "name": f"[{site}] {v['title']}" if site else v["title"],
            "description": (f"{short_label(v)} 구들 전기온돌강화마루 시공 현장 쇼츠." if site
                            else f"{v['title']} · 친절한마루닥터 유튜브 쇼츠."),
            "thumbnailUrl": f"{BASE}/{v['thumb']}",
            "uploadDate": iso_kst_datetime(v.get("published")),
            "contentUrl": f"https://www.youtube.com/shorts/{v['id']}",
            "embedUrl": f"https://www.youtube-nocookie.com/embed/{v['id']}",
        }
        out.append(node)
    return out


def breadcrumb_node(page_name, page_path):
    items = [
        {"@type": "ListItem", "position": 1, "name": "홈", "item": f"{BASE}/"},
        {"@type": "ListItem", "position": 2, "name": page_name, "item": f"{BASE}{page_path}"},
    ]
    return {"@type": "BreadcrumbList", "itemListElement": items}


# ── 섹션 ─────────────────────────────────────────────────────────────────
def hero_gallery():
    """히어로 사진 슬라이드 목록.

    첫 장은 HTML에 정적으로 렌더링해 초기 로딩·LCP를 지키고,
    12장 전체는 JSON으로 넘겨 app.js가 4초마다 무작위 시작 지점부터 넘긴다.
    """
    h = SITE["hero"]
    by_slug = {c["slug"]: c for c in CASES}
    slides = []
    for g in h.get("gallery") or []:
        c = by_slug.get(g["slug"])
        if not c:
            continue
        slides.append({
            "src": g.get("image") or c["image"],
            "alt": g.get("alt") or c["image_alt"],
            "caption": g.get("caption") or f'{c["title"]} · {c["scale"]}',
            "href": f'cases/?case={quote(c["slug"])}',
            "label": f'{c["title"]} 시공사례 자세히 보기',
        })
    if not slides:
        slides = [{
            "src": h["image"], "alt": h["image_alt"], "caption": h["caption"],
            "href": "cases/", "label": "시공사례 보기",
        }]
    return slides


def hero_section(root):
    h = SITE["hero"]
    slides = hero_gallery()
    first = slides[0]
    payload = json.dumps(slides, ensure_ascii=False).replace("</", "<\\/")
    interval = int(h.get("interval_ms") or 4000)
    # 첫 줄은 무게로, 마지막 줄은 브랜드 그린 + 형광펜 밑줄로 강조한다.
    parts = []
    for i, t in enumerate(h["title"]):
        cls = "lh-accent" if i == len(h["title"]) - 1 else "lh-strong"
        parts.append(f'<span class="{cls}">{esc(t)}</span>')
    lines = " ".join(parts)
    sms_label = h.get("sms_label") or "사진으로 문자 견적"
    kakao_label = h.get("kakao_label") or "카카오톡 상담"
    return f"""
<section class="hero wrap" aria-labelledby="hero-title">
  <div class="hero-txt">
    <p class="eyebrow">{esc(h['eyebrow'])}</p>
    <h1 id="hero-title">{lines}</h1>
    <div class="hero-cta">
      {call_button()}
      <div class="hero-cta-row">
        <a class="sms-btn" href="{a_esc(SMS_HREF)}">{SMS_ICON}<span>{esc(sms_label)}</span></a>
        <a class="kakao-btn" href="{a_esc(KAKAO_CHAT)}" target="_blank" rel="noopener">{KAKAO_ICON}<span>{esc(kakao_label)}</span></a>
      </div>
      <div class="hero-cta-note">{catalog_link(root)}</div>
    </div>
  </div>
  <figure class="hero-media" data-hero-slider data-interval="{interval}">
    <a class="hero-link" href="{root}{first['href']}" aria-label="{a_esc(first['label'])}">
      <img class="hero-img is-on" src="{root}{first['src']}" alt="{a_esc(first['alt'])}" width="1200" height="900" fetchpriority="high" decoding="async">
      <img class="hero-img" alt="" aria-hidden="true" width="1200" height="900" decoding="async">
    </a>
    <figcaption><span class="hero-cap">{esc(first['caption'])}</span></figcaption>
  </figure>
</section>
<script type="application/json" id="hero-slides">{payload}</script>"""


def season_banner(root):
    """2027 새해 인사 배너 (안 2 · 캐릭터 일러스트형).

    홈 히어로 바로 아래에 건다. 처음에는 hidden이라 JS가 켜기 전에는 보이지 않고,
    app.js가 KST 2027-01-01 00:00 ~ 2027-01-10 23:59에만 보여 준다(닫으면 기억).
    2027-01-11 이후 시즌이 끝나면 이 함수와 build_home()의 호출,
    style.css의 .season-banner·.sb27-b 블록, app.js의 season 블록,
    assets/img/season_newyear_2027.webp 파일을 함께 지우면 된다.
    """
    return f"""
<!-- SEASON_BANNER_2027: KST 2027-01-01 00:00 ~ 2027-01-10 23:59 자동 표시·숨김 (2027-01-11 이후 제거 예정) -->
<section class="wrap season-banner" id="season-banner-2027" aria-label="2027 새해 인사" hidden>
  <figure class="sb-card sb27-b">
    <img class="sb27-bg" src="{root}assets/img/season_newyear_2027.webp" alt="눈 덮인 한옥 마당, 해돋이 아래 다섯 구들 캐릭터가 새해 인사를 전하는 그림" width="1344" height="756" loading="lazy" decoding="async">
    <div class="sb27-btop">
      <p class="sb27-eyebrow">2027 NEW YEAR · 새해 인사</p>
      <p class="sb27-title">새해 복 많이 받으세요</p>
    </div>
    <div class="sb27-bbot">
      <p class="sb27-sub">2027년에도 따뜻한 한 해 되시길 바랍니다</p>
      <p class="sb27-sign">구들 전기온돌강화마루 · (주)자연마루테크 · 친절한마루닥터</p>
    </div>
    <button type="button" class="sb-close" aria-label="새해 인사 배너 닫기">×</button>
  </figure>
</section>
<!-- /SEASON_BANNER_2027 -->"""


def reason_section():
    """"전화·문자로 상담하시는 이유" 고정 안내 박스 — 상담 시간·시공 지역·견적 안내 3줄."""
    r = SITE["reason"]
    steps = "".join(f'<li><b>{i}</b>{esc(v)}</li>' for i, v in enumerate(r["items"], 1))
    return f"""
<section class="wrap reason" aria-labelledby="reason-title">
  <div class="reason-box">
    <div class="reason-head">
      <h2 id="reason-title">{esc(r['title'])}</h2>
      <p>{esc(r['lead'])}</p>
    </div>
    <div class="reason-facts">
      <div class="reason-fact"><span class="rk">{esc(r['hours_label'])}</span><strong>{esc(r['hours'])}</strong></div>
      <div class="reason-fact"><span class="rk">{esc(r['area_label'])}</span><strong>{esc(r['area'])}</strong></div>
    </div>
    <div class="reason-quote">
      <span class="rk">{esc(r['quote_label'])}</span>
      <p>{esc(r['quote'])}</p>
      <ol class="reason-steps">{steps}</ol>
    </div>
  </div>
</section>"""


WARN_ICON = (
    '<svg class="warn-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
    '<path d="M12 4.2L21 19.8H3z"/><path d="M12 10v4.4M12 17.2v.1"/></svg>'
)


def compare_home_section():
    """홈 3열 비교표(구분 · 구들 · 필름·판넬) + 3.3㎡당 전력 소비량 미니 막대.

    모바일 360px에서 가로 스크롤 없이 1~2줄로 읽히게 압축한 10줄 표다.
    구들 열은 굵은 테두리와 연한 배경으로 강조한다.
    """
    c = SITE["compare_mobile"]
    body = ""
    for r in c["rows"]:
        ours = esc(r["ours"])
        if r.get("strong") and r["strong"] in r["ours"]:
            s = esc(r["strong"])
            ours = ours.replace(s, f'<strong class="cmp-strong">{s}</strong>', 1)
        if r.get("tag"):
            ours += f' <em class="tag">{esc(r["tag"])}</em>'
        other = esc(r["other"])
        if r.get("warn"):
            other = f'{WARN_ICON}<span>{other}</span>'
        body += (f'<tr><th scope="row">{esc(r["k"])}</th>'
                 f'<td class="is-ours">{ours}</td>'
                 f'<td class="is-other">{other}</td></tr>')
    pmax = max(p["w"] for p in c["power"])
    bars = ""
    for p in c["power"]:
        pct = round(p["w"] / pmax * 100, 1)
        cls = " is-ours" if p.get("ours") else ""
        bars += (f'<li class="pwr-row{cls}"><span class="pwr-name">{esc(p["name"])}</span>'
                 f'<span class="pwr-track"><i style="width:{pct}%"></i></span>'
                 f'<span class="pwr-val">{p["w"]}W</span></li>')
    cols = c["columns"]
    return f"""
<section class="sec wrap cmp" id="compare" aria-labelledby="cmp-title">
  <div class="sec-head">
    <h2 id="cmp-title">{esc(c['title'])}</h2>
    <p class="sec-sub">{esc(c['sub'])}</p>
  </div>
  <div class="cmp3-wrap">
    <table class="cmp3">
      <colgroup><col class="c-key"><col class="c-ours"><col class="c-other"></colgroup>
      <thead><tr><th scope="col">{esc(cols[0])}</th><th scope="col" class="is-ours">{esc(cols[1])}</th><th scope="col">{esc(cols[2])}</th></tr></thead>
      <tbody>{body}</tbody>
    </table>
  </div>
  <div class="pwr">
    <p class="pwr-head">{esc(c['power_title'])}<span>{esc(c['power_side'])}</span></p>
    <ul class="pwr-rows">{bars}</ul>
    <p class="pwr-note">{esc(c['power_note'])}</p>
  </div>
</section>"""


def features_section():
    cards = "".join(
        f'<article class="feat"><span class="num" aria-hidden="true">{i}</span>'
        f'<h3>{esc(f["title"])}</h3><p>{esc(f["body"])}</p></article>'
        for i, f in enumerate(SITE["features"], 1)
    )
    return f"""
<section class="sec wrap" id="features" aria-labelledby="features-title">
  <div class="sec-head"><h2 id="features-title">구들, 이런 점이 다릅니다</h2></div>
  <div class="features">{cards}</div>
</section>"""


def trust_section():
    """구들 공식 인증·보증 배지 띠 — 제조사 표기·인증서 번호·하자보증·원판 보증."""
    t = SITE["trust"]

    def badge(b):
        icon = TRUST_ICONS.get(b.get("icon", ""), TRUST_ICONS["shield"])
        sub = ""
        if b.get("code"):
            sub = f'<span class="cb-code">{esc(b["code"])}</span>'
        elif b.get("note"):
            sub = f'<span class="cb-note">{esc(b["note"])}</span>'
        return (
            '<li class="cert-badge">'
            '<span class="cb-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{icon}</svg></span>'
            f'<span class="cb-body"><strong class="cb-title">{esc(b["label"])}</strong>{sub}</span>'
            '</li>'
        )

    badges = "".join(badge(b) for b in t["badges"])
    return f"""
<section class="wrap certs" id="certs" aria-labelledby="certs-title">
  <div class="certs-box">
    <div class="certs-head">
      <p class="certs-mfg">{esc(t['mfg'])}</p>
      <h2 id="certs-title">{esc(t['title'])}</h2>
    </div>
    <ul class="cert-badges">{badges}</ul>
    <p class="certs-sub">{esc(t['sub'])}</p>
  </div>
</section>"""


def shorts_section(root):
    s = SITE["shorts"]
    cards = ""
    for v in SHORTS["items"][:6]:
        label = short_label(v)
        site = short_site(v)
        alt = f"{site} {v['title']} 쇼츠" if site else f"{v['title']} 유튜브 쇼츠"
        sub = f"\n      <p>{esc(label)}</p>" if label else ""
        cards += f"""
    <li><a class="short" href="https://www.youtube.com/shorts/{a_esc(v['id'])}" target="_blank" rel="noopener">
      <div class="short-thumb"><img src="{root}{v['thumb']}" alt="{a_esc(alt)}" width="720" height="1280" loading="lazy" decoding="async">
        <span class="play" aria-hidden="true"></span></div>
      <h3>{esc(v['title'])}</h3>{sub}
    </a></li>"""
    return f"""
<section class="sec shorts-sec" id="shorts" aria-labelledby="shorts-title">
  <div class="wrap">
    <div class="sec-head">
      <h2 id="shorts-title">{esc(s['title'])}</h2>
      <p class="sec-sub">{esc(s['sub'])}</p>
      <a class="more" href="{a_esc(URLS['youtube'])}" target="_blank" rel="noopener">{esc(s['more'])}</a>
    </div>
    <ul class="shorts-grid">{cards}
    </ul>
  </div>
</section>"""


def case_card(item, root, show_detail_btn=True):
    c = SITE["cases"]
    if item.get("image"):
        media = (f'<img src="{root}{item["image"]}" alt="{a_esc(item["image_alt"])}" '
                 f'width="1200" height="800" loading="lazy" decoding="async">')
    else:
        a, b = COLOR_SWATCH.get(item["color"], ("#CFC6B6", "#A89B87"))
        media = (f'<div class="swatch" style="--sw-a:{a};--sw-b:{b}"><span>{esc(item["color"])} 견본</span></div>')
    meta = f'<p class="case-sum">{esc(item["summary"])}</p>'
    btn = ""
    if show_detail_btn:
        btn = f'<button class="case-open" type="button" data-slug="{a_esc(item["slug"])}">자세히 보기</button>'
    return f"""
    <article class="case-card" data-facility="{a_esc(item['facility'])}" data-region="{a_esc(item['region_group'])}"
             data-color="{a_esc(item['color'])}" data-slug="{a_esc(item['slug'])}">
      <div class="case-media">
        {media}
        <span class="case-chip">{esc(item['facility'])}</span>
      </div>
      <div class="case-body">
        <h3>{esc(item['title'])}</h3>
        {meta}
        <div class="case-meta">
          <span>{esc(item['region'])}</span><span>{esc(item['scale'])}</span><span>{esc(item['color'])}</span>
        </div>
        {btn}
      </div>
    </article>"""


def recent_cases(root):
    c = SITE["cases"]
    featured = [x for x in CASES if x.get("featured")][:3]
    cards = "".join(case_card(x, root) for x in featured)
    return f"""
<section class="sec wrap" id="cases" aria-labelledby="cases-title">
  <div class="sec-head">
    <h2 id="cases-title">{esc(c['title'])}</h2>
    <p class="sec-sub">{esc(c['sub'])}</p>
    <a class="more" href="{root}cases/">{esc(c['more'])}</a>
  </div>
  <div class="cases-grid">{cards}
  </div>
</section>"""


def places_section(root="./"):
    """8개 시설 유형을 각각 시공사례 목록(시설 필터 적용)으로 연결한다."""
    p = SITE["places"]

    def one(i):
        label = esc(i["label"])
        facility = i.get("facility")
        href = (f"{root}cases/?facility={quote(facility)}" if facility
                else f"{root}cases/")
        return (
            f'<li><a class="place" href="{href}" aria-label="{label} 시공사례 보기">'
            f'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" '
            f'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">{PLACE_ICONS.get(i["icon"], "")}</svg>'
            f'<span>{label}</span></a></li>'
        )

    items = "".join(one(i) for i in p["items"])
    return f"""
<section class="sec wrap" id="places" aria-labelledby="places-title">
  <div class="sec-head">
    <h2 id="places-title">{esc(p['title'])}</h2>
    <p class="sec-sub">{esc(p['sub'])}</p>
  </div>
  <ul class="places">{items}</ul>
</section>"""


def faq_accordion(items, root, with_category=False, start_id=0):
    out = ""
    for n, item in enumerate(items, start_id + 1):
        cat = f'<span class="acc-cat">{esc(item["category"])}</span>' if with_category else ""
        body = "".join(f"<p>{esc(p)}</p>" for p in item["a"])
        out += f"""
    <div class="acc-item" data-category="{a_esc(item['category'])}">
      <h3 class="acc-h"><button class="acc-btn" type="button" id="faq-b-{n}" aria-expanded="false" aria-controls="faq-p-{n}">
        <span class="acc-q">{esc(item['q'])}</span>{cat}
        <span class="acc-ico" aria-hidden="true"></span>
      </button></h3>
      <div class="acc-panel" id="faq-p-{n}" role="region" aria-labelledby="faq-b-{n}" hidden>{body}</div>
    </div>"""
    return f'<div class="acc" id="faq-acc">{out}\n  </div>'


def faq_home_section(root):
    ids = SITE["faq_home"]
    items = [x for i in ids for x in FAQ_ITEMS if x["id"] == i]
    return f"""
<section class="sec wrap" id="faq" aria-labelledby="faq-title">
  <div class="sec-head">
    <h2 id="faq-title">자주 묻는 질문</h2>
    <p class="sec-sub">전기료 · 화재 · 시공 · 철거 · A/S</p>
    <a class="more" href="{root}faq/">20문항 전체 보기</a>
  </div>
  {faq_accordion(items, root, start_id=100)}
</section>"""


def electricity_section():
    e = SITE["electricity"]
    rows = ""
    for r in e["rows"]:
        pct = int(round(r["ratio"] * 100))
        rows += f"""
      <div class="elec-row">
        <span class="lbl">{esc(r['label'])}</span>
        <p class="val">{esc(r['value'])}</p>
        <p class="sub2">{esc(r['base_fee'])} · {esc(r['rate'])}</p>
        <div class="bar" role="img" aria-label="{a_esc(r['label'] + ' ' + r['value'] + ' (최대 대비 ' + str(pct) + '%)')}"><i style="width:{pct}%"></i></div>
      </div>"""
    return f"""
<section class="sec wrap" id="electricity" aria-labelledby="elec-title">
  <div class="elec">
    <h2 id="elec-title">{esc(e['title'])}</h2>
    <p class="elec-sub">{esc(e['sub'])}</p>
    <div class="elec-rows">{rows}
    </div>
    <p class="note">{esc(e['note'])}</p>
  </div>
</section>"""


def contact_section():
    c = SITE["contact"]
    sub = c.get("sub", "").strip()
    sub_html = f"\n      <p>{esc(sub)}</p>" if sub else ""
    return f"""
<section class="contact wrap" id="contact" aria-labelledby="contact-title">
  <div class="contact-box">
    <div class="contact-txt">
      <h2 id="contact-title">{esc(c['title'])}</h2>{sub_html}
    </div>
    <a class="phone-big" href="tel:{TEL}" aria-label="{a_esc(TEL_DISPLAY)}로 전화 걸기">{esc(TEL_DISPLAY)}</a>
  </div>
</section>"""


def case_dialog_assets(root):
    """사례 상세 모달 + 모달이 읽을 데이터(홈·사례 페이지 공통)."""
    keys = ("slug", "title", "facility", "region", "scale", "color", "date", "summary", "detail", "photos", "video")
    data = [{k: c.get(k) for k in keys} for c in CASES]
    payload = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    return f"""
<dialog class="case-dialog" id="case-dialog" aria-labelledby="dlg-title"
        data-root="{root}" data-tel="tel:{TEL}" data-tel-text="{a_esc(TEL_DISPLAY)}">
  <div class="dlg-head"><button class="dlg-close" type="button" aria-label="닫기">×</button></div>
  <div class="dlg-body" id="dlg-body"></div>
</dialog>
<script type="application/json" id="case-data">{payload}</script>"""


# ── 페이지 셸 ────────────────────────────────────────────────────────────
def shell(seo, path, root, active, content, graph, og_extra=""):
    url = BASE + path
    pre = ' fetchpriority="high"' if active == "home" else ""
    og = f"""<meta property="og:type" content="website">
<meta property="og:site_name" content="{a_esc(BRAND['name'])}">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="{a_esc(seo['og_title'])}">
<meta property="og:description" content="{a_esc(seo['description'])}">
<meta property="og:url" content="{a_esc(url)}">
<meta property="og:image" content="{BASE}/assets/img/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{a_esc(BRAND['name'] + ' — 전기온돌강화마루, 전국 무료 견적·시공 상담')}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{a_esc(seo['og_title'])}">
<meta name="twitter:description" content="{a_esc(seo['description'])}">
<meta name="twitter:image" content="{BASE}/assets/img/og-image.jpg">{og_extra}"""
    return f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{esc(seo['title'].replace('{count}', str(len(CASES))))}</title>
<meta name="description" content="{a_esc(seo['description'])}">
<link rel="canonical" href="{a_esc(url)}">
<meta name="robots" content="index,follow">
<meta name="author" content="{a_esc(BRAND['name'])}">
<meta name="google-site-verification" content="CzJ-h3TreGogkzNd8BMIDyMhNL8vP8ofUNkeZkiQ3kM">
<meta name="naver-site-verification" content="52759dac56e6b9a601c6660693502fa71ec0e990" />
<meta name="theme-color" content="#194B38">
<meta name="format-detection" content="telephone=no">
{og}
<link rel="icon" href="{root}assets/img/favicon.png" type="image/png" sizes="128x128">
<link rel="apple-touch-icon" href="{root}assets/img/apple-touch-icon.png" sizes="180x180">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="preload" as="image" href="{root}{SITE['hero']['image']}"{pre}>
<link rel="stylesheet" href="{root}assets/css/style.css?v={ASSET_V}">
<script type="application/ld+json">
{jsonld(graph)}
</script>
</head>
<body>
<a class="skip" href="#main">본문 바로가기</a>
{header(active, root)}
<main id="main">
{content}
</main>
{footer(root)}
{mobile_bar()}
<script src="{root}assets/js/app.js?v={ASSET_V}" defer></script>
</body>
</html>
"""


# ── 홈 ───────────────────────────────────────────────────────────────────
def build_home():
    seo = SITE["seo"]["home"]
    ROOTDIR = './'
    content = f"""
{hero_section('./')}
{season_banner('./')}
{reason_section()}
{features_section()}
{trust_section()}
{compare_home_section()}
{shorts_section('./')}
{recent_cases('./')}
{places_section('./')}
{faq_home_section('./')}
{electricity_section()}
{contact_section()}
{case_dialog_assets(ROOTDIR)}"""
    graph = [
        {"@type": "WebSite", "@id": f"{BASE}/#website", "url": f"{BASE}/",
         "name": BRAND["name"], "inLanguage": "ko-KR"},
        person_node(),
        service_node(),
        faq_node([x for i in SITE["faq_home"] for x in FAQ_ITEMS if x["id"] == i]),
        *video_nodes(),
        breadcrumb_node("홈", "/"),
    ]
    html_out = shell(seo, "/", "./", "home", content, graph)
    (ROOT / "index.html").write_text(html_out, encoding="utf-8")
    print("index.html", len(html_out), "bytes")


# ── 시공사례 ─────────────────────────────────────────────────────────────
def build_cases():
    seo = SITE["seo"]["cases"]
    c = SITE["cases"]
    facilities = sorted({x["facility"] for x in CASES}, key=lambda s: s)
    regions = ["서울", "경기", "인천", "충남", "충북", "강원", "경남", "부산", "울산"]
    regions = [r for r in regions if any(x["region_group"] == r for x in CASES)]
    colors = ["스위트오크", "오크스트립", "그레이쏘컷", "내추럴오크", "마호가니"]

    def opts(values):
        return "".join(f'<option value="{a_esc(v)}">{esc(v)}</option>' for v in values)

    cards = "".join(case_card(x, "../") for x in CASES)
    ROOTDIR = '../'
    content = f"""
<div class="wrap">
  <nav class="breadcrumb" aria-label="현재 위치"><a href="../">홈</a><span>시공사례</span></nav>
  <div class="page-head">
    <h1>시공사례</h1>
    <p class="lead">{esc(c['page_lead'])}</p>
  </div>
</div>

<section class="sec wrap" aria-labelledby="cases-list-title">
  <h2 class="sr-only" id="cases-list-title">시공사례 목록</h2>
  <div class="filters">
    <div class="filter-field">
      <label for="f-facility">시설</label>
      <span class="select-wrap"><select id="f-facility"><option value="">전체</option>{opts(facilities)}</select></span>
    </div>
    <div class="filter-field">
      <label for="f-region">지역</label>
      <span class="select-wrap"><select id="f-region"><option value="">전체</option>{opts(regions)}</select></span>
    </div>
    <div class="filter-field">
      <label for="f-color">색상</label>
      <span class="select-wrap"><select id="f-color"><option value="">전체</option>{opts(colors)}</select></span>
    </div>
    <button class="btn-reset" type="button" id="f-reset">필터 초기화</button>
    <p class="filter-count" id="f-count" aria-live="polite">전체 <b>{len(CASES)}</b>건</p>
  </div>
  <div class="cases-grid" id="case-grid">{cards}
  </div>
  <div class="cases-more">
    <button class="btn-more" type="button" id="case-more" aria-controls="case-grid" hidden>더 보기</button>
  </div>
  <p class="empty" id="case-empty" hidden>조건에 맞는 사례가 없습니다. 다른 조건을 골라 보시거나 전화로 물어보세요.</p>
</section>
{contact_section()}
{case_dialog_assets(ROOTDIR)}"""

    graph = [
        person_node(),
        service_node(),
        breadcrumb_node("시공사례", "/cases/"),
    ]
    html_out = shell(seo, "/cases/", "../", "cases", content, graph)
    (ROOT / "cases").mkdir(exist_ok=True)
    (ROOT / "cases" / "index.html").write_text(html_out, encoding="utf-8")
    print("cases/index.html", len(html_out), "bytes")


# ── FAQ ──────────────────────────────────────────────────────────────────
def build_faq():
    seo = SITE["seo"]["faq"]
    cats = FAQ["categories"]
    chips = f'<button class="chip-btn" type="button" data-cat="" aria-pressed="true">전체 <span>{len(FAQ_ITEMS)}</span></button>'
    for cat in cats:
        n = sum(1 for x in FAQ_ITEMS if x["category"] == cat)
        chips += f'<button class="chip-btn" type="button" data-cat="{a_esc(cat)}" aria-pressed="false">{esc(cat)} <span>{n}</span></button>'

    spec = SITE["spec"]
    spec_head = "".join(f"<th scope=\"col\">{esc(x)}</th>" for x in spec["columns"])
    def spec_row(r):
        cells = ""
        for i, v in enumerate(r):
            cls = ' class="num"' if i >= 2 else ""
            cells += f"<td{cls}>{esc(v)}</td>"
        return f"<tr>{cells}</tr>"

    spec_rows = "".join(spec_row(r) for r in spec["rows"])
    certs = SITE["certs"]
    cert_head = "".join(f"<th scope=\"col\">{esc(x)}</th>" for x in certs["columns"])
    cert_rows = "".join("<tr>" + "".join(f"<td>{esc(v)}</td>" for v in r) + "</tr>" for r in certs["rows"])
    safety = SITE["safety"]
    safety_rows = "".join(
        f'<div class="safety-item"><span class="stage">{esc(r["stage"])}</span>'
        f'<div><p class="what">{esc(r["what"])}</p><p class="how">{esc(r["how"])}</p></div></div>'
        for r in safety["rows"]
    )
    proc = SITE["process"]
    proc_cols = "".join(
        f'<div class="process-col"><h3>{esc(g["name"])}</h3><ol>' +
        "".join(f"<li>{esc(s)}</li>" for s in g["steps"]) + "</ol></div>"
        for g in proc["groups"]
    )
    cmp_ = SITE["compare"]
    cmp_head = "".join(f"<th scope=\"col\">{esc(x)}</th>" for x in cmp_["columns"])
    cmp_rows = "".join("<tr>" + "".join(f"<td>{esc(v)}</td>" for v in r) + "</tr>" for r in cmp_["rows"])

    content = f"""
<div class="wrap">
  <nav class="breadcrumb" aria-label="현재 위치"><a href="../">홈</a><span>자주 묻는 질문</span></nav>
  <div class="page-head">
    <h1>자주 묻는 질문</h1>
    <p class="lead">전기요금, 화재 걱정, 시공 기간, 철거 여부, A/S까지 20문항입니다. 통화 전에 궁금한 것을 먼저 확인하시고, 더 자세한 것은 전화로 물어보세요.</p>
  </div>
</div>

<section class="sec wrap" aria-labelledby="faq-list-title">
  <h2 class="sr-only" id="faq-list-title">자주 묻는 질문 20문항</h2>
  <div class="faq-tools">
    <div class="faq-chips" id="faq-chips">{chips}</div>
    <div class="search-field">
      {GLASS_ICON}
      <label class="sr-only" for="faq-search">질문 검색</label>
      <input id="faq-search" type="search" placeholder="검색 (예: 전기요금, 철거)" autocomplete="off">
    </div>
  </div>
  {faq_accordion(FAQ_ITEMS, '../', with_category=True)}
  <p class="empty" id="faq-empty" hidden>검색 결과가 없습니다. 다른 말로 찾아보시거나 전화로 물어보세요.</p>
</section>

<section class="sec wrap" aria-label="구들 제품 정보">
  <div class="info-block" style="margin-top:0">
    <h2>{esc(spec['title'])}</h2>
    <p class="lead">{esc(spec['lead'])}</p>
    <div class="table-wrap">
      <table class="data"><thead><tr>{spec_head}</tr></thead><tbody>{spec_rows}</tbody></table>
    </div>
    <p class="table-note">{esc(spec['material'])}</p>
  </div>

  <div class="info-block">
    <h2>{esc(certs['title'])}</h2>
    <div class="table-wrap">
      <table class="data"><thead><tr>{cert_head}</tr></thead><tbody>{cert_rows}</tbody></table>
    </div>
    <p class="table-note">인증서 원본은 상담할 때 보여 드립니다.</p>
  </div>

  <div class="info-block">
    <h2>{esc(safety['title'])}</h2>
    <div class="safety-list">{safety_rows}</div>
  </div>

  <div class="info-block">
    <h2>{esc(proc['title'])}</h2>
    <p class="lead">{esc(proc['lead'])}</p>
    <div class="process-grid">{proc_cols}</div>
    <p class="table-note">{esc(proc['handover'])}</p>
  </div>

  <div class="info-block">
    <h2>{esc(cmp_['title'])}</h2>
    <div class="table-wrap">
      <table class="data"><thead><tr>{cmp_head}</tr></thead><tbody>{cmp_rows}</tbody></table>
    </div>
    <p class="table-note">카탈로그 비교표 기준입니다. 현장 조건에 따라 달라질 수 있습니다.</p>
  </div>
</section>

{contact_section()}"""

    graph = [
        person_node(),
        service_node(),
        faq_node(FAQ_ITEMS),
        breadcrumb_node("자주 묻는 질문", "/faq/"),
    ]
    html_out = shell(seo, "/faq/", "../", "faq", content, graph)
    (ROOT / "faq").mkdir(exist_ok=True)
    (ROOT / "faq" / "index.html").write_text(html_out, encoding="utf-8")
    print("faq/index.html", len(html_out), "bytes")


# ── 전자브로셔 (/brochure/) ──────────────────────────────────────────────
BROCHURE_PAGES = 8
BROCHURE_PDF = "assets/docs/goodle-school-catalog.pdf"

BR_ICONS = {
    "first": '<path d="M6 5h2.2v14H6zM19 5.6v12.8L9.4 12z"/>',
    "prev": '<path d="M15.6 5.6v12.8L6.9 12z"/>',
    "next": '<path d="M8.4 5.6v12.8L17.1 12z"/>',
    "last": '<path d="M16 5h2.2v14H16zM5 5.6v12.8L14.6 12z"/>',
}

BR_STROKE_ICONS = {
    "zoom": ('<circle cx="10.8" cy="10.8" r="6.2"/><path d="M15.4 15.4L20 20"/>'
             '<path d="M10.8 8.4v4.8M8.4 10.8h4.8"/>'),
    "full": '<path d="M9.2 4H4v5.2M14.8 4H20v5.2M14.8 20H20v-5.2M9.2 20H4v-5.2"/>',
    "share": ('<circle cx="17.4" cy="6" r="2.4"/><circle cx="6.6" cy="12" r="2.4"/>'
              '<circle cx="17.4" cy="18" r="2.4"/><path d="M8.7 10.8l6.6-3.6M8.7 13.2l6.6 3.6"/>'),
    "pdf": '<path d="M12 3.6v9.8M8.4 9.9l3.6 3.6 3.6-3.6M5 16.4v2.4c0 .7.6 1.2 1.2 1.2h11.6c.6 0 1.2-.5 1.2-1.2v-2.4"/>',
    "close": '<path d="M6 6l12 12M18 6L6 18"/>',
    "plus": '<path d="M12 6v12M6 12h12"/>',
    "minus": '<path d="M6 12h12"/>',
    "reset": '<path d="M4.5 10.5A7.6 7.6 0 1 1 6.9 17M4.5 5.6v4.9h4.9"/>',
    "home": '<path d="M5 11.2L12 5l7 6.2M7.2 10.4V19h9.6v-8.6"/>',
}


def br_icon(name, filled=False):
    if name in BR_ICONS:
        return f'<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">{BR_ICONS[name]}</svg>'
    return ('<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" '
            'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'
            f'{BR_STROKE_ICONS[name]}</svg>')


def br_asset_version():
    import hashlib
    h = hashlib.sha1()
    for rel in ("assets/css/brochure.css", "assets/js/brochure.js"):
        h.update((ROOT / rel).read_bytes())
    return h.hexdigest()[:8]


BROCHURE_VENDOR = "assets/js/page-flip.browser.js"
BROCHURE_VENDOR_V = "2.0.7"


def br_pages_html():
    """StPageFlip에 넘길 쪽 이미지 8장(1쪽=표지). 1350×1910 비율 고정.
    앞·뒤표지는 data-density="hard"로 하드커버처럼 두껍게 넘어간다."""
    out = []
    for n in range(1, BROCHURE_PAGES + 1):
        pre = ' fetchpriority="high"' if n == 1 else ""
        hard = ' data-density="hard"' if n == 1 or n == BROCHURE_PAGES else ""
        out.append(
            f'      <div class="br-page"{hard}><img src="../assets/img/brochure/page-{n:02d}.webp" '
            f'alt="구들 학교전용 카탈로그 {n}쪽" width="1350" height="1910"{pre} decoding="async"></div>'
        )
    return "\n".join(out)


def build_brochure():
    """학교전용 카탈로그 PDF를 넘겨 보는 전자브로셔 페이지."""
    BR_V = br_asset_version()
    url = f"{BASE}/brochure/"
    og_img = f"{BASE}/assets/img/brochure/og-brochure.jpg"
    title = "구들 학교전용 카탈로그 · 전자브로셔 8쪽 | 친절한마루닥터"
    desc = ("구들 전기온돌마루 학교전용 카탈로그를 화면에서 바로 넘겨 보세요. "
            "8쪽 전체 확대 보기, 카카오톡 공유, PDF 내려받기까지 한 페이지에서 됩니다.")

    pages = "".join(
        f'<link rel="preload" as="image" href="../assets/img/brochure/page-{n:02d}.webp">'
        for n in (1, 2)
    )

    graph = [
        {
            "@type": "WebPage",
            "@id": f"{url}#webpage",
            "url": url,
            "name": title,
            "description": desc,
            "inLanguage": "ko-KR",
            "isPartOf": {"@type": "WebSite", "@id": f"{BASE}/#website", "url": f"{BASE}/"},
            "primaryImageOfPage": {"@type": "ImageObject", "url": og_img},
            "about": {"@type": "Service", "@id": f"{BASE}/#service",
                      "name": "구들 전기온돌강화마루 바닥난방 시공"},
        },
        breadcrumb_node("학교전용 카탈로그", "/brochure/"),
    ]

    btn = lambda bid, icon, label, extra="", filled=True, aria="": (  # noqa: E731
        f'<button class="br-btn{extra}" type="button" id="{bid}"'
        f' aria-label="{a_esc(aria or label)}" title="{a_esc(aria or label)}">'
        f'{br_icon(icon, filled)}<span class="lbl">{esc(label)}</span></button>'
    )

    html_out = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{esc(title)}</title>
<meta name="description" content="{a_esc(desc)}">
<link rel="canonical" href="{a_esc(url)}">
<meta name="robots" content="index,follow">
<meta name="author" content="{a_esc(BRAND['name'])}">
<meta name="naver-site-verification" content="52759dac56e6b9a601c6660693502fa71ec0e990" />
<meta name="theme-color" content="#2a2927">
<meta name="format-detection" content="telephone=no">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{a_esc(BRAND['name'])}">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="{a_esc('구들 학교전용 카탈로그 | 친절한마루닥터')}">
<meta property="og:description" content="{a_esc('구들 전기온돌마루 학교전용 전자브로셔 8쪽. 링크를 열면 바로 넘겨 보고, 확대하고, PDF로도 받을 수 있어요.')}">
<meta property="og:url" content="{a_esc(url)}">
<meta property="og:image" content="{a_esc(og_img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="구들 학교전용 카탈로그 표지와 전자브로셔 안내">
<meta property="og:image:type" content="image/jpeg">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{a_esc('구들 학교전용 카탈로그 | 친절한마루닥터')}">
<meta name="twitter:description" content="{a_esc('구들 전기온돌마루 학교전용 전자브로셔 8쪽. 넘겨 보기·확대·공유·PDF 내려받기.')}">
<meta name="twitter:image" content="{a_esc(og_img)}">
{pages}
<link rel="icon" href="../assets/img/favicon.png" type="image/png" sizes="128x128">
<link rel="apple-touch-icon" href="../assets/img/apple-touch-icon.png" sizes="180x180">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="../assets/css/brochure.css?v={BR_V}">
<script type="application/ld+json">
{jsonld(graph)}
</script>
</head>
<body class="br-body" data-root="../">
<a class="skip" href="#book">카탈로그로 바로가기</a>

<header class="br-hdr">
  <a class="br-brand" href="../" aria-label="{a_esc(BRAND['name'])} 홈페이지">
    <img class="br-mark" src="../assets/img/logo-symbol.webp" alt="" width="38" height="38" decoding="async">
    <span class="br-brand-txt"><b>{esc(BRAND['name'])}</b><small>구들 학교전용 카탈로그</small></span>
  </a>
  <span class="br-hdr-sp"></span>
  <a class="br-home" href="../">{br_icon('home')}<span class="home-txt">홈페이지로</span><span aria-hidden="true">→</span></a>
</header>

<main class="br-main">
  <div class="br-book-wrap">
    <div class="br-stage" id="stage">
      <div class="br-book" id="book" role="group" aria-label="구들 학교전용 카탈로그 전자브로셔">
{br_pages_html()}
      </div>
      <div class="br-loading" id="loader"><span class="br-spin" role="status" aria-label="카탈로그를 불러오는 중"></span></div>
    </div>
    <p class="br-caption"><b>구들 학교전용 카탈로그</b><span class="dot" aria-hidden="true"></span>8쪽<span class="dot" aria-hidden="true"></span>모서리를 끌어 넘겨 보세요</p>
  </div>
  <p class="sr-only" id="live" role="status" aria-live="polite"></p>
</main>

<div class="br-bar" role="group" aria-label="브로셔 조작 도구">
  <div class="br-progress"><i id="progress-bar"></i></div>
  <div class="br-bar-in">
    <div class="br-group">
      {btn('btn-first', 'first', '처음', aria='첫 쪽으로')}
      {btn('btn-prev', 'prev', '이전', aria='이전 쪽')}
      <span class="br-count" id="count" aria-hidden="true">1-2<small> / 8</small></span>
      {btn('btn-next', 'next', '다음', aria='다음 쪽')}
      {btn('btn-last', 'last', '마지막', aria='마지막 쪽')}
    </div>
    <span class="br-sep" aria-hidden="true"></span>
    <form class="br-jump" id="jump-form">
      <label class="jump-lbl" for="jump-page">쪽</label>
      <input id="jump-page" type="number" min="1" max="8" step="1" value="1" inputmode="numeric" aria-label="쪽 번호 입력">
      <button type="submit">이동</button>
    </form>
    <span class="br-sep" aria-hidden="true"></span>
    <div class="br-group">
      {btn('btn-zoom', 'zoom', '확대')}
      {btn('btn-full', 'full', '전체화면')}
    </div>
    <span class="br-sep" aria-hidden="true"></span>
    <div class="br-group">
      <button class="br-btn is-primary" type="button" id="btn-share" aria-label="브로셔 링크 다른 사람에게 보내기">{br_icon('share')}<span class="lbl">공유하기</span></button>
      <a class="br-btn" id="btn-pdf" href="../{BROCHURE_PDF}" download="구들-학교전용-카탈로그.pdf" aria-label="카탈로그 PDF 내려받기" title="카탈로그 PDF 내려받기">{br_icon('pdf')}<span class="lbl">PDF 저장</span></a>
    </div>
  </div>
</div>

<div class="br-zoom" id="zoom" role="dialog" aria-modal="true" aria-label="카탈로그 확대 보기" hidden>
  <div class="br-zoom-bar">
    <span class="br-zoom-title" id="zoom-title"></span>
    <button class="br-btn" type="button" id="zoom-out" aria-label="축소">{br_icon('minus')}</button>
    <span class="br-count" id="zoom-level" aria-live="polite">100%</span>
    <button class="br-btn" type="button" id="zoom-in" aria-label="확대">{br_icon('plus')}</button>
    <button class="br-btn" type="button" id="zoom-reset" aria-label="배율 초기화">{br_icon('reset')}</button>
    <button class="br-btn" type="button" id="zoom-close" aria-label="확대 닫기">{br_icon('close')}<span class="lbl">닫기</span></button>
  </div>
  <div class="br-zoom-stage" id="zoom-stage">
    <div class="br-zoom-inner" id="zoom-inner"></div>
  </div>
</div>

<div class="br-toast" id="toast" role="status" aria-live="polite"></div>

<script src="../{BROCHURE_VENDOR}?v={BROCHURE_VENDOR_V}" defer></script>
<script src="../assets/js/brochure.js?v={BR_V}" defer></script>
</body>
</html>
"""
    (ROOT / "brochure").mkdir(exist_ok=True)
    (ROOT / "brochure" / "index.html").write_text(html_out, encoding="utf-8")
    print("brochure/index.html", len(html_out), "bytes")


# ── 404 (없는 주소) ─────────────────────────────────────────────────────
def build_404():
    """Cloudflare Pages가 없는 주소에 내주는 404 페이지.

    어느 경로에서 열려도 화면이 같도록 CSS·JS·링크는 모두 `/` 기준 절대 경로를 쓴다.
    검색 결과에는 올리지 않되(noindex) 페이지 안 링크는 따라가도록(follow) 둔다.
    """
    content = f"""
<section class="wrap nf" aria-labelledby="nf-title">
  <p class="nf-code" aria-hidden="true">404</p>
  <h1 id="nf-title">페이지를 찾을 수 없습니다</h1>
  <p class="nf-lead">주소가 바뀌었거나 삭제된 페이지입니다. 아래 메뉴에서 원하시는 내용을 찾아보시거나, 전화로 바로 문의해 주세요.</p>
  <nav class="nf-links" aria-label="주요 페이지">
    <a class="nf-link" href="/"><b>홈</b><span>구들 전기온돌강화마루 소개</span></a>
    <a class="nf-link" href="/cases/"><b>시공사례</b><span>현장 사진과 시공 정보</span></a>
    <a class="nf-link" href="/faq/"><b>자주 묻는 질문</b><span>전기요금·화재·시공·A/S 20문항</span></a>
    <a class="nf-link" href="/brochure/"><b>카탈로그</b><span>학교전용 전자브로셔 8쪽</span></a>
  </nav>
  <div class="nf-cta">
    {call_button()}
  </div>
</section>"""
    html_out = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>페이지를 찾을 수 없습니다 | {esc(BRAND['name'])}</title>
<meta name="description" content="찾으시는 페이지가 없습니다. {esc(BRAND['name'])} 홈·시공사례·자주 묻는 질문·카탈로그로 안내해 드립니다.">
<meta name="robots" content="noindex,follow">
<meta name="theme-color" content="#194B38">
<meta name="format-detection" content="telephone=no">
<link rel="icon" href="/assets/img/favicon.png" type="image/png" sizes="128x128">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png" sizes="180x180">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="/assets/css/style.css?v={ASSET_V}">
<style>
.nf {{ padding-block: 72px 88px; text-align: center; }}
.nf-code {{ font-size: clamp(64px, 12vw, 112px); font-weight: 800; line-height: 1; letter-spacing: -.04em; color: var(--green-soft); -webkit-text-stroke: 1.5px var(--green); }}
.nf h1 {{ margin-top: 18px; font-size: clamp(26px, 3.4vw, 38px); font-weight: 800; letter-spacing: -.035em; }}
.nf-lead {{ margin: 14px auto 0; max-width: 620px; color: var(--sub); line-height: 1.8; }}
.nf-links {{ display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; max-width: 880px; margin: 34px auto 0; }}
.nf-link {{ display: block; padding: 18px 14px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--card); box-shadow: var(--shadow-sm); transition: border-color .2s var(--ease), transform .2s var(--ease), box-shadow .2s var(--ease); }}
.nf-link b {{ display: block; color: var(--green); font-size: 16.5px; font-weight: 800; }}
.nf-link span {{ display: block; margin-top: 4px; color: var(--sub); font-size: 13px; line-height: 1.5; }}
.nf-link:hover {{ border-color: var(--green); transform: translateY(-2px); box-shadow: var(--shadow); }}
.nf-cta {{ margin-top: 34px; }}
.nf-cta .call-btn {{ margin-inline: auto; }}
@media (max-width: 720px) {{
  .nf {{ padding-block: 48px 120px; }}
  .nf-links {{ grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }}
  .nf-cta .call-btn {{ min-width: 0; width: 100%; padding: 14px 16px 14px 20px; column-gap: 14px; }}
  .nf-cta .call-btn .cb-num {{ font-size: 26px; }}
}}
</style>
</head>
<body>
<a class="skip" href="#main">본문 바로가기</a>
{header(None, "/")}
<main id="main">
{content}
</main>
{footer("/")}
{mobile_bar()}
<script src="/assets/js/app.js?v={ASSET_V}" defer></script>
</body>
</html>
"""
    (ROOT / "404.html").write_text(html_out, encoding="utf-8")
    print("404.html", len(html_out), "bytes")


# ── 검색·AI 크롤러용 파일 ────────────────────────────────────────────────
def build_static():
    robots = f"""User-agent: *
Allow: /

# AI 검색·LLM 크롤러도 막지 않습니다 (GPTBot, ClaudeBot, PerplexityBot, Google-Extended).
Sitemap: {BASE}/sitemap.xml
Sitemap: {BASE}/sitemap.txt
"""
    (ROOT / "robots.txt").write_text(robots, encoding="utf-8")

    urls = [
        ("/", "1.0"),
        ("/cases/", "0.8"),
        ("/faq/", "0.8"),
        ("/brochure/", "0.8"),
    ]
    entries = "\n".join(
        f"""  <url>
    <loc>{BASE}{p}</loc>
    <lastmod>{UPDATED}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>{pr}</priority>
  </url>"""
        for p, pr in urls
    )
    sitemap = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
{entries}
</urlset>
"""
    (ROOT / "sitemap.xml").write_text(sitemap, encoding="utf-8")

    # IndexNow·간단 제출용 일반 텍스트 사이트맵 (한 줄에 URL 하나)
    sitemap_txt = "\n".join(f"{BASE}{p}" for p, _ in urls) + "\n"
    (ROOT / "sitemap.txt").write_text(sitemap_txt, encoding="utf-8")

    # IndexNow 키 파일 (네이버·Bing 등 즉시 색인 전송용)
    (ROOT / f"{INDEXNOW_KEY}.txt").write_text(INDEXNOW_KEY, encoding="utf-8")

    llms = f"""# {BRAND['name']}

> 구들 전기온돌강화마루를 상담·시공하는 개인 전문가의 안내 페이지입니다. 기존 바닥을 뜯지 않고 12 mm 덧시공하는 건식 바닥난방이며, 전기판넬·전기필름을 쓰던 현장을 걷어내고 바꿔 왔습니다.

## 핵심 정보
- 제품 정의: 전기판넬·전기필름의 단점(바닥 꺼짐·국부 과열·별도 마감재 필요 등)을 개선한 일체형 건식 난방재
- 연락: {TEL_DISPLAY} (전화·문자·카카오톡 상담 · 상담 시간 {PHONE['hours']})
- 문자 견적: 위 번호로 방 개수·방별 가로·세로 사이즈·층수·엘리베이터 사용 가능 유무·주소·현장 사진(출입구·전체구조) 6가지 항목과 사진 보내기
- 카카오톡 상담: {KAKAO_CHAT}
- 시공 지역: 대한민국 전국 (경기도 화성·수원 인접)
- 제품: 구들 전기온돌강화마루 4종 (mds11 스위트오크, mdo12 오크스트립, mdg13 그레이쏘컷, mdn14 내추럴오크)
- 바닥 높이: 마루 10 mm + 단열 2 mm = 12 mm
- 제조: (주)자연마루테크
- 안전: 마루별 ST22 센서(60 ℃ 개별 차단) + OTPS 조절기(60 ℃ 전체 차단) 2중 구조
- 보증: 제조사 기준 2년, 시공계약서 100% 작성·보관, 하자보증 1.5억 원(건설공제조합 정식 등록)
- 인증: KTR 안전인증(JH07972-20001A) · RRA 적합등록(R-R-gmT-ONDOLTECH-01) · ST22 KTL/UL · 원판 HB 최우수(~2028) · 환경표지 제6791호(~2027) · KS F 3126(E₀) 정품 강화마루 사용
- 전기료 참고(5평·28 ℃·하루 8시간): 가정용 누진 89,500원 / 상가 일반용 저압 47,300원 / 산업용 저압 42,400원 (2026년 12월 게시 단가)

## 페이지
- [홈]({BASE}/): 히어로(전화·문자·카톡), 상담 안내(상담 시간·시공 지역·견적 안내), 구들 3특징, 인증·보증 배지, 전기필름·전기판넬 비교표, 쇼츠, 최근 시공사례, 적용 공간, FAQ 5문항, 5평 전기료 표
- [시공사례]({BASE}/cases/): {len(CASES)}건. 시설·지역·색상 필터
- [자주 묻는 질문]({BASE}/faq/): 20문항 + 제품 제원·인증·시공 13단계·비교표
- [학교전용 카탈로그]({BASE}/brochure/): 구들 학교전용 전자브로셔 8쪽 (넘겨 보기·확대·공유·PDF 내려받기)

## 영상
- 유튜브 {URLS['youtube_handle']}: {URLS['youtube']}

## 블로그
- 네이버 블로그 {URLS['blog_handle']}: {URLS['blog']}

## 작성·확인
- 작성: {BRAND['name']} · 최종 확인: {UPDATED} · 근거: KTR 인증서, 시공 실적
"""
    (ROOT / "llms.txt").write_text(llms, encoding="utf-8")
    print("robots.txt / sitemap.xml / sitemap.txt / llms.txt / IndexNow key")


def main():
    build_home()
    build_cases()
    build_faq()
    build_brochure()
    build_404()
    build_static()


if __name__ == "__main__":
    main()
