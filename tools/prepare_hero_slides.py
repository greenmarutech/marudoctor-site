#!/usr/bin/env python3
"""친절한마루닥터 첫 화면(히어로) 사진 슬라이드 이미지 준비.

첫 화면 사진 카드는 4:3(1200x900)으로 보여 주므로, 시공사례 사진 중
고른 12곳의 대표 사진을 4:3 · 1200x900 WebP로 맞춰 `assets/img/hero/`에 저장합니다.
이미 4:3 원본인 사진은 다시 압축하지 않고 그대로 복사합니다.

사용법
    cd work/marudoctor-site
    python3 tools/prepare_hero_slides.py

원본은 `assets/img/cases/<슬러그>/` 안의 현장 사진을 씁니다(외부 다운로드 없음).
"""
import os
import shutil
from PIL import Image, ImageFilter

OUT = "assets/img/hero"
SIZE = (1200, 900)
QUALITY = 80

# (슬러그, 원본 경로) — 사진이 선명하고 시설 유형이 고루 섞이도록 고른 11곳
# (첫 장 천안 광덕사는 이미 4:3 히어로 사진이 있어 그대로 씁니다)
SLIDES = [
    ("asan-rehab-hospital", "assets/img/cases/asan-rehab-hospital/01.webp"),
    ("bucheon-school", "assets/img/cases/bucheon-school/10.webp"),
    ("changwon-community-hall", "assets/img/cases/changwon-community-hall/04.webp"),
    ("gwangmyeong-library", "assets/img/cases/gwangmyeong-library/03.webp"),
    ("osan-notredame-kinder", "assets/img/cases/osan-notredame-kinder/03.webp"),
    ("seongnam-yoga", "assets/img/cases/seongnam-yoga/01.webp"),
    ("yeoksam-somssi-office", "assets/img/cases/yeoksam-somssi-office/04.webp"),
    ("yeongwol-hotel", "assets/img/cases/yeongwol-hotel/06.webp"),
    ("yongin-crencia-village", "assets/img/cases/yongin-crencia-village/04.webp"),
    ("anyang-live-de-haut", "assets/img/cases/anyang-live-de-haut/01.webp"),
]


def cover(img, w, h, focus=0.5):
    """가운데를 기준으로 잘라 4:3 비율을 맞춘다(세로 위치는 focus)."""
    iw, ih = img.size
    s = max(w / iw, h / ih)
    nw, nh = int(iw * s + 0.5), int(ih * s + 0.5)
    im = img.resize((nw, nh), Image.LANCZOS)
    left = (nw - w) // 2
    top = int((nh - h) * focus)
    return im.crop((left, top, left + w, top + h))


def main():
    os.makedirs(OUT, exist_ok=True)
    for slug, src in SLIDES:
        im = Image.open(src)
        same = im.size == SIZE
        if same:
            shutil.copyfile(src, os.path.join(OUT, slug + ".webp"))
            print(f"{slug:26s} 복사 {im.size[0]}x{im.size[1]}")
            continue
        # 작은 원본은 확대하므로, 흐려지는 느낌을 조금 되살린다.
        up = SIZE[0] > im.size[0]
        out = cover(im.convert("RGB"), *SIZE)
        if up:
            out = out.filter(ImageFilter.UnsharpMask(radius=1.1, percent=48, threshold=3))
        path = os.path.join(OUT, slug + ".webp")
        out.save(path, "WEBP", quality=QUALITY, method=6)
        print(f"{slug:26s} 생성 {out.size[0]}x{out.size[1]}  "
              f"{os.path.getsize(path) / 1024:5.1f} KB")


if __name__ == "__main__":
    main()
