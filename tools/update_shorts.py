#!/usr/bin/env python3
"""유튜브 @goodle119 최신 쇼츠를 RSS로 읽어 content/shorts.json 과 썸네일을 갱신한다.

API 키 없이 유튜브 공식 RSS 피드만 씁니다.

    python3 tools/update_shorts.py          # 갱신
    python3 tools/update_shorts.py --check  # 바뀔 내용만 확인(파일 안 씀)

손으로 고치는 곳은 content/shorts_curated.json 하나입니다.
  · pinned   — 늘 맨 앞에 두는 영상(대표작). 피드에서 밀려나도 남습니다.
  · exclude  — 사이트에 걸지 않을 영상 id.
  · overrides— 카드에 보일 짧은 제목·현장·면적. 없으면 유튜브 제목 앞부분을 쓰고 현장·면적은 비웁니다.
  · limit    — 홈에 걸 개수.
  · require_shorts_tag — true 면 제목에 쇼츠 표시(#쇼츠·#Shorts)가 있는 영상만 고릅니다.
  · include_keywords — 제목에 이 중 하나라도 들어 있는 영상만 고릅니다(비면 모두 통과).
                          overrides 에 직접 넣은 영상은 키워드가 없어도 거릅니다.

썸네일은 assets/img/shorts/{id}.webp 로 9:16(720×1280)으로 만듭니다. 이미 있는 파일은
건드리지 않습니다(직접 잘라 둔 컷을 지키기 위해). 다시 만들려면 그 파일을 지우고 실행하세요.
바뀐 것이 없으면 파일을 다시 쓰지 않습니다(빈 커밋 방지).
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CFG_PATH = ROOT / "content" / "shorts_curated.json"
OUT_PATH = ROOT / "content" / "shorts.json"
THUMB_DIR = ROOT / "assets" / "img" / "shorts"

KST = timezone(timedelta(hours=9))
NS = {
    "a": "http://www.w3.org/2005/Atom",
    "yt": "http://www.youtube.com/xml/schemas/2015",
    "media": "http://search.yahoo.com/mrss/",
}
UA = "Mozilla/5.0 (compatible; marudoctor-shorts-sync/1.0)"
README = ("홈에 거는 유튜브 쇼츠 목록입니다. tools/update_shorts.py 가 유튜브 RSS(@goodle119)를 읽어 "
          "자동으로 다시 씁니다. 손으로 고칠 때는 content/shorts_curated.json 을 보세요. "
          "`id`는 유튜브 주소 youtube.com/shorts/{id}의 그 값입니다.")


def fetch(url, tries=3, timeout=30):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            last = e
            if i + 1 < tries:
                time.sleep(2 * (i + 1))
    raise SystemExit(f"내려받기 실패: {url} ({last})")


def parse_feed(xml_bytes):
    root = ET.fromstring(xml_bytes)
    out = []
    for e in root.findall("a:entry", NS):
        vid = (e.findtext("yt:videoId", default="", namespaces=NS) or "").strip()
        if not vid:
            continue
        title = (e.findtext("a:title", default="", namespaces=NS) or "").strip()
        published = (e.findtext("a:published", default="", namespaces=NS) or "").strip()
        out.append({"id": vid, "title": title, "published": kst_date(published)})
    return out


def kst_date(iso):
    if not iso:
        return ""
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except ValueError:
        return iso[:10]
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(KST).strftime("%Y-%m-%d")


def clean_title(title):
    """유튜브 제목 → 카드에 짧게 걸 제목. 해시태그와 '|' 뒤 부제를 덜어낸다."""
    t = re.sub(r"#\S+", " ", title)
    t = t.split("|")[0]
    t = re.sub(r"\s{2,}", " ", t).strip(" -·,.")
    return t[:60].strip()


def has_shorts_tag(title):
    low = title.lower()
    return ("쇼츠" in low) or ("shorts" in low)


def has_include_keyword(title, keywords):
    """제목에 keywords 중 하나라도 들어 있으면 True. keywords 가 비면 모두 통과."""
    kws = [str(k).strip().lower() for k in (keywords or []) if str(k).strip()]
    if not kws:
        return True
    low = (title or "").lower()
    return any(k in low for k in kws)


def download_thumb(vid):
    for name in ("maxresdefault", "hq720", "sddefault", "hqdefault"):
        url = f"https://i.ytimg.com/vi/{vid}/{name}.jpg"
        try:
            data = fetch(url, tries=2)
        except SystemExit:
            continue
        if len(data) > 5000:
            return data
    return None


def cover(img, w, h, focus=0.5):
    from PIL import Image
    iw, ih = img.size
    s = max(w / iw, h / ih)
    nw, nh = int(iw * s + 0.5), int(ih * s + 0.5)
    im = img.resize((nw, nh), Image.LANCZOS)
    left = (nw - w) // 2
    top = int((nh - h) * focus)
    return im.crop((left, top, left + w, top + h))


def make_thumb(vid, data, path):
    """유튜브 썸네일(가로 16:9, 세로 영상이 가운데 들어 있음)에서 9:16 한 칸만 남긴다."""
    import io
    from PIL import Image
    im = Image.open(io.BytesIO(data)).convert("RGB")
    # 위쪽 채널 띠(구들 전기온돌강화마루·자연마루테크)와 아래 여백을 잘라낸다.
    im = im.crop((0, int(im.height * 0.105), im.width, int(im.height * 0.98)))
    im = cover(im, 720, 1280, 0.42)
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "WEBP", quality=78, method=6)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="파일을 쓰지 않고 바뀔 내용만 보여준다")
    args = ap.parse_args()

    cfg = json.loads(CFG_PATH.read_text(encoding="utf-8"))
    limit = int(cfg.get("limit") or 6)
    pinned = [str(x) for x in cfg.get("pinned") or []]
    exclude = {str(x) for x in cfg.get("exclude") or []}
    overrides = cfg.get("overrides") or {}
    require_tag = bool(cfg.get("require_shorts_tag", True))
    include_keywords = [str(k) for k in cfg.get("include_keywords") or []]

    feed = parse_feed(fetch(cfg["feed_url"]))
    if not feed:
        raise SystemExit("RSS에서 영상을 하나도 읽지 못했습니다.")

    existing = {}
    if OUT_PATH.exists():
        old = json.loads(OUT_PATH.read_text(encoding="utf-8"))
        existing = {i["id"]: i for i in old.get("items") or []}

    by_id = {e["id"]: e for e in feed}
    chosen, skipped_tag, skipped_kw = [], [], []

    def make_item(entry, old=None):
        ov = overrides.get(entry["id"]) or {}
        title = clean_title(entry["title"])
        item = {
            "id": entry["id"],
            "title": ov.get("title") or title,
            "site": ov.get("site") or "",
            "area": ov.get("area") or ("" if ov.get("title") else entry["published"]),
            "published": entry["published"] or (old or {}).get("published", ""),
            "thumb": f"assets/img/shorts/{entry['id']}.webp",
        }
        return item

    # 1) 고정 영상 — 피드에 없으면 지난 목록의 값을 그대로 쓴다.
    for vid in pinned:
        if vid in exclude:
            continue
        entry = by_id.get(vid)
        if entry:
            chosen.append(make_item(entry, existing.get(vid)))
        elif vid in existing:
            chosen.append(dict(existing[vid]))
            print(f"· 고정 영상 {vid} 은 피드에 없어 지난 값을 유지합니다.")

    # 2) 나머지 — 최신순으로 채운다.
    for entry in feed:
        if len(chosen) >= limit:
            break
        if entry["id"] in exclude or entry["id"] in pinned:
            continue
        if require_tag and not has_shorts_tag(entry["title"]) and entry["id"] not in overrides:
            skipped_tag.append(entry["id"])
            continue
        if entry["id"] not in overrides and not has_include_keyword(entry["title"], include_keywords):
            skipped_kw.append(entry["id"])
            continue
        chosen.append(make_item(entry, existing.get(entry["id"])))

    if not chosen:
        raise SystemExit("카드로 걸 영상이 없습니다. shorts_curated.json 설정을 확인하세요.")

    # 3) 썸네일 — 없는 것만 만든다.
    missing_thumbs = []
    for item in chosen:
        path = ROOT / item["thumb"]
        if path.exists():
            continue
        data = download_thumb(item["id"])
        if not data:
            missing_thumbs.append(item["id"])
            print(f"! 썸네일을 받지 못했습니다: {item['id']}")
            continue
        if args.check:
            print(f"· (확인 모드) 썸네일 만들 예정: {path.relative_to(ROOT)}")
            continue
        make_thumb(item["id"], data, path)
        print(f"· 썸네일 생성: {path.relative_to(ROOT)}")

    if missing_thumbs:
        chosen = [i for i in chosen if i["id"] not in set(missing_thumbs)]

    # 4) 목록 파일 — 바뀐 게 없으면 쓰지 않는다.
    new = {
        "_readme": README,
        "channel": cfg.get("channel") or "https://www.youtube.com/@goodle119",
        "channel_id": cfg.get("channel_id") or "UCcO7aDqhzR9lBHsCPqwfu8Q",
        "items": chosen,
    }
    old_json = OUT_PATH.read_text(encoding="utf-8") if OUT_PATH.exists() else ""
    new_json = json.dumps(new, ensure_ascii=False, indent=1) + "\n"
    changed = old_json.strip() != new_json.strip()

    if args.check:
        print("바뀔 내용 있음" if changed else "바뀐 내용 없음")
        for item in chosen:
            print(f"  {item['published']}  {item['id']}  {item['title']}")
        if skipped_kw:
            print(f"· 관련 키워드가 없어 건너뜀: {', '.join(skipped_kw)}")
        return

    if changed:
        OUT_PATH.write_text(new_json, encoding="utf-8")
        print(f"· {OUT_PATH.relative_to(ROOT)} 갱신 ({len(chosen)}편)")
    else:
        print("· 목록 변화 없음")

    # 5) 목록에서 빠진 썸네일은 지우지 않는다(직접 잘라 둔 컷을 지키기 위해).
    unused = sorted(f.name for f in THUMB_DIR.glob("*.webp")
                    if f.name not in {Path(i["thumb"]).name for i in chosen})
    if unused:
        print(f"· 목록에 없는 썸네일(그대로 둠): {', '.join(unused)}")

    if skipped_tag:
        print(f"· 쇼츠 표시가 없어 건너뜀: {', '.join(skipped_tag)}")

    if skipped_kw:
        print(f"· 관련 키워드가 없어 건너뜀: {', '.join(skipped_kw)}")


if __name__ == "__main__":
    main()
