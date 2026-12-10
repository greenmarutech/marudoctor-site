#!/usr/bin/env python3
"""친절한마루닥터 사이트 이미지 준비 스크립트.

원본: downloads/ 의 실제 현장 사진(직접 촬영분). 대행사(gree.inpiad.net) 이미지는 쓰지 않습니다.
결과: work/marudoctor-site/assets/img/ 아래 WebP (가로 1200~1440 px, 200 KB 이하).

사용법:  cd work/marudoctor-site && bash tools/fetch_shorts.sh && python3 tools/prepare_images.py
"""
import os
from PIL import Image

SRC = "../../downloads"
OUT = "assets/img"


def crop_panel(img, n, i, gutter=8):
    """가로로 이어 붙인 콜라주(2단)에서 i번째 패널을 잘라낸다."""
    w, h = img.size
    pw = w / n
    left = int(i * pw) + (gutter if i > 0 else 0)
    right = int((i + 1) * pw) - (gutter if i < n - 1 else 0)
    return img.crop((left, 0, right, h))


def trim_white(img, tol=246, frac=0.985):
    """패널 가장자리의 흰 여백(콜라주 간격)을 잘라낸다."""
    im = img.convert("RGB")
    w, h = im.size
    px = im.load()
    step = max(1, w // 200)

    def white_col(x):
        hit = sum(1 for y in range(0, h, max(1, h // 200)) if min(px[x, y]) >= tol)
        return hit / max(1, len(range(0, h, max(1, h // 200)))) >= frac

    l, r = 0, w - 1
    while l < w - 1 and white_col(l):
        l += 1
    while r > l + 10 and white_col(r):
        r -= 1
    return im.crop((l, 0, r + 1, h))


def cover(img, w, h, focus=0.5):
    iw, ih = img.size
    s = max(w / iw, h / ih)
    nw, nh = int(iw * s + 0.5), int(ih * s + 0.5)
    im = img.resize((nw, nh), Image.LANCZOS)
    left = (nw - w) // 2
    top = int((nh - h) * focus)
    return im.crop((left, top, left + w, top + h))


def save(img, name, size=None, quality=80, focus=0.5, trim_top=0.0, trim_bottom=0.0):
    img = img.convert("RGB")
    if trim_top or trim_bottom:
        img = img.crop((0, int(img.height * trim_top), img.width,
                        int(img.height * (1 - trim_bottom))))
    if size:
        img = cover(img, size[0], size[1], focus)
    path = os.path.join(OUT, name)
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    img.save(path, "WEBP", quality=quality, method=6)
    kb = os.path.getsize(path) / 1024
    print(f"{name:44s} {img.size[0]}x{img.size[1]}  {kb:6.1f} KB")


def panel(path, i):
    return trim_white(crop_panel(Image.open(f"{SRC}/{path}"), 2, i))


def main():
    os.makedirs(OUT, exist_ok=True)

    # ── 히어로 · 사례 대표 ────────────────────────────────────────
    hero = Image.open(f"{SRC}/gwangdeoksa-ds3902-08-done-window.jpg")
    save(hero, "hero-cheonan-gwangdeoksa.webp", (1440, 1080), 80, focus=0.62)

    save(Image.open(f"{SRC}/gwangdeoksa-ds3902-01-exterior.jpg"),
         "case-cheonan-gwangdeoksa.webp", (1200, 800), 80, focus=0.55)

    save(panel("ulsan-collage-4-done.jpg", 1),
         "case-ulsan-office.webp", (1200, 800), 80, focus=0.55)

    # ── 천안 광덕사 상세 갤러리 ──────────────────────────────────
    save(panel("gwangdeoksa-ds3902-02-before-collage.jpg", 0),
         "gwangdeoksa/before.webp", (1200, 800), 78, focus=0.55)
    save(panel("gwangdeoksa-ds3902-03-insulation-collage.jpg", 0),
         "gwangdeoksa/process.webp", (1200, 800), 78, focus=0.55)
    save(panel("gwangdeoksa-ds3902-07-done-collage.jpg", 1),
         "gwangdeoksa/done.webp", (1200, 800), 78, focus=0.55)
    save(panel("gwangdeoksa-ds3902-11-thermal-collage.jpg", 0),
         "gwangdeoksa/thermal.webp", (1200, 800), 78, focus=0.6)

    # ── 울산 공장 사무실 상세 갤러리 ────────────────────────────
    save(panel("ulsan-collage-1-before.jpg", 0),
         "ulsan/before.webp", (1200, 800), 78, focus=0.55)
    save(panel("ulsan-collage-2-prep.jpg", 0),
         "ulsan/prep.webp", (1200, 800), 78, focus=0.55)
    save(panel("ulsan-collage-4-done.jpg", 1),
         "ulsan/done.webp", (1200, 800), 78, focus=0.55)

    # ── 쇼츠 썸네일(유튜브 공식 썸네일, 로컬 보관) ───────────────
    # 썸네일 위쪽의 채널·회사 표기 띠는 잘라낸다(회사명·다른 전화번호 노출 방지).
    # 파주 편은 자동 추출 프레임(kj1)을 쓰고, 오른쪽에 찍힌 스티커를 피해 잘라낸다.
    shorts_crop = {"kJouapW4CTc": (0.29, 0.075, 0.655, 1.0)}
    for vid in ["mt3ZgPYQJS0", "rANbf4YwblY", "hMcGVmzBFmI", "kJouapW4CTc"]:
        src = f"tools/src/shorts/_src_{vid}.jpg"
        if not os.path.exists(src):
            print("missing", src, "- bash tools/fetch_shorts.sh 먼저")
            continue
        im = Image.open(src)
        box = shorts_crop.get(vid)
        if box:
            w, h = im.size
            im = im.crop((int(w * box[0]), int(h * box[1]), int(w * box[2]), int(h * box[3])))
            save(im, f"shorts/{vid}.webp", (720, 1280), 78, focus=0.45)
        else:
            save(im, f"shorts/{vid}.webp", (720, 1280), 78, focus=0.42,
                 trim_top=0.105, trim_bottom=0.02)


if __name__ == "__main__":
    main()
