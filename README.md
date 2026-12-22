# 친절한마루닥터 — 사이트

구들 전기온돌강화마루를 상담·시공하는 개인 전문가 페이지입니다.
정적 HTML 4장(홈 · 시공사례 · 자주 묻는 질문 · 전자브로셔)과 검색·AI 크롤러용 파일로 이루어져 있고,
빌드 도구는 파이썬 3 하나뿐입니다(외부 라이브러리 없음).

```
marudoctor-site/
├─ index.html              홈 (히어로 → 특징 3 → 쇼츠 → 사례 → 적용처 → FAQ → 전기료 → 연락)
├─ cases/index.html        시공사례 목록 (시설·지역·색상 필터 + 상세 모달)
├─ faq/index.html          자주 묻는 질문 20문항 (카테고리·검색) + 제원·인증·13단계·비교표
├─ brochure/index.html     학교전용 전자브로셔 (8쪽 펼침 뷰어·확대·공유·PDF 내려받기)
├─ content/
│  ├─ site.json            이름·전화·통화시간·링크·히어로·특징·적용처·전기료·제원·인증
│  ├─ shorts.json          홈에 거는 유튜브 쇼츠 목록
│  ├─ cases.json           시공사례 53건
│  └─ faq.json             FAQ 20문항
├─ assets/
│  ├─ css/style.css        색·간격·레이아웃 (상단 :root 값만 고치면 전체 반영)
│  ├─ css/brochure.css     전자브로셔 전용 스타일(어두운 배경·책 넘김)
│  ├─ js/app.js            메뉴·하단 전화 바·아코디언·필터·모달
│  ├─ js/brochure.js       브로셔 넘김·확대·전체화면·공유·쪽 이동
│  ├─ docs/                카탈로그 원본 PDF(내려받기용)
│  └─ img/                 현장 사진(WebP)·쇼츠 썸네일·OG 이미지·파비콘·브로셔 쪽 이미지
├─ build.py                content/*.json → HTML·robots·sitemap·llms 생성
├─ tools/prepare_images.py 원본 현장 사진 → WebP (가로 1200~1440 px, 200 KB 이하)
├─ tools/fetch_shorts.sh   유튜브 썸네일 내려받기
├─ robots.txt / sitemap.xml / llms.txt
└─ _headers                Cloudflare Pages 캐시·보안 헤더
```

## 글자·사진 바꾸기

1. `content/` 안의 JSON에서 값 하나를 고칩니다.
2. 사이트 폴더에서 `python3 build.py`를 실행합니다.
3. `index.html`·`cases/index.html`·`faq/index.html`이 새로 만들어집니다.

예) 전화번호를 바꾸려면 `content/site.json`의 `phone.display`와 `phone.tel` 두 곳.
예) 사례를 하나 추가하려면 `content/cases.json`의 `items`에 한 덩어리를 복사해 넣고
`title`·`facility`·`region`·`region_group`·`color`·`scale`·`summary`를 채웁니다.
사진이 없으면 마루 색상 견본 카드로 나옵니다.

사이트 주소를 바꾸려면 `content/site.json`의 `urls.base`만 고치고 다시 빌드하세요.
canonical·OG·sitemap·robots·llms가 한꺼번에 바뀝니다.

## 사진 넣기

현장 사진 원본을 `downloads/` 규칙에 맞춰 두고 `tools/prepare_images.py`의 경로를 고친 뒤
`python3 tools/prepare_images.py`를 실행하면 WebP로 바뀝니다.
쇼츠는 `content/shorts.json`에 `id`(유튜브 주소의 그 값)를 넣고
`bash tools/fetch_shorts.sh` → `python3 tools/prepare_images.py` 순서로 썸네일을 만듭니다.
썸네일 위쪽의 채널·회사 표기 띠는 스크립트가 잘라냅니다(회사명·다른 전화번호가 사이트에 노출되지 않게).

## 유튜브 쇼츠 자동 반영 (2026-12-17)

`@goodle119` 채널의 새 쇼츠가 매일 아침 홈에 저절로 걸립니다.
유튜브 공식 RSS만 쓰므로 API 키가 없습니다.

- `tools/update_shorts.py` — RSS를 읽어 `content/shorts.json`과 `assets/img/shorts/{id}.webp`를 갱신합니다.
  바뀐 내용만 보려면 `python3 tools/update_shorts.py --check`.
- 매일 06:20(KST) 피클 예약 작업 `🔄 마루닥터 쇼츠 자동 반영`이 이 스크립트를 돌린 뒤 `python3 build.py`로
  사이트를 다시 만들고, 바뀐 것이 있을 때만 커밋·푸시합니다(푸시하면 Cloudflare Pages가 배포).
- 설정은 `content/shorts_curated.json` 한 파일입니다. `pinned`(늘 맨 앞), `exclude`(사이트에 걸지 않을 영상),
  `overrides`(카드에 보일 짧은 제목·현장·면적), `limit`(개수), `require_shorts_tag`(제목에 쇼츠 표시가 있는 영상만).
- 이미 있는 썸네일은 건드리지 않습니다. 다시 자르려면 그 파일을 지우고 실행하세요.
- GitHub Actions로 돌리려면 `.github/workflows/shorts-sync.yml`이 필요합니다. 지금 깃허브 연결에는
  `workflows` 권한이 없어 앱으로 그 파일을 올릴 수 없고, 깃허브 화면에서 직접 추가하면 바로 동작합니다.

## 배포 (Cloudflare Pages, 0원)

1. 이 폴더를 GitHub 저장소(예: `marudoctor-site`)에 올립니다.
2. Cloudflare Pages → Create project → 저장소 연결.
   - Framework preset: `None`
   - Build command: `python3 build.py`
   - Build output directory: `/` (또는 빈칸)
3. 배포 후 주소가 `https://marudoctor.pages.dev`가 아니면 `content/site.json`의 `urls.base`를
   실제 주소로 고치고 다시 배포합니다.

색인 등록: Google Search Console(URL 접두어 + `sitemap.xml` 제출), 네이버 서치어드바이저(사이트맵 제출).

## 이 사이트의 규칙 (v5 — 2026-12-22 1단계 전환 개편)

- 회사 정보(상호·사업자번호·주소·팩스·이메일) 없음 — 개인 전문가 페이지. `자연마루테크`·`greenmarutech.com` 표기는 본문·문자 틀에 넣지 않는다
- 견적 폼 없음 — 상담은 전화(`tel:01055443902`) · 사진 문자(`sms:01055443902?&body=…`) · 카카오톡(`https://pf.kakao.com/_xlxiiUxb/chat`) 3종
- `<title>`과 `H1` 일치: `전기온돌강화마루 시공·견적 상담 · 전국 | 구들 친절한마루닥터` / `전기온돌강화마루, 전국 무료 견적·시공 상담`
- 히어로: 전화·문자·카톡 3종 CTA + 전자 카탈로그는 보조 텍스트 링크 / 그 아래 "전화·문자로 상담하시는 이유" 안내 박스(상담 가능 시간 `평일·토 08:00~20:00`, 시공 가능 지역 `전국 가능`, 견적 안내·6가지 항목)
- 평당가 단정 없음 — 시공 지역·방 개수·층수(엘리베이터)·현장 조건에 따라 견적이 달라진다고 안내
- 특징 3카드: 국내유일 2중 안전시스템(OTPS + 조절기 60℃ 이중 차단) / 하자보증 1.5억원 / 건설업등록증 보유(`매 현장 틈방지 시공 기본 적용`)
- 홈 4열 비교표(전기필름 · 전기판넬 · 구들 전기온돌강화마루) — 검증된 공개 자료·사실만, 확인 못 한 칸은 지어내지 않음. 좁은 화면에서는 항목별 카드로 펼침
- 모바일 하단 고정 바(`.mbar`): 전화 + 문자 + 카톡
- 쇼츠 제목 `말보다 영상이 확실합니다`, 유튜브 `@goodle119` 실제 쇼츠 6편 연결
- 최상급·보장 표현은 위 특징 1번 카드 제목 외에는 쓰지 않음

## 검증 기록 (2026-12-10)

로컬 `python3 -m http.server` + Chromium(1280×900 / 390×844)으로 확인했습니다.

- 콘솔 에러 0건, 페이지 에러 0건
- 깨진 이미지 0건 (홈·사례 카드 53장 · 모달 갤러리 4장 모두 로드)
- 가로 스크롤 넘침 없음 (홈·사례·FAQ, PC·모바일)
- 사례 필터: 전체 53(처음 15건 표시, `더 보기`로 15건씩 추가) → 시설 `병원` 5 → 색상 `마호가니` 2 → 초기화 53
- FAQ: 전체 20 → `안전` 4 → 검색 `철거` 3 → 없는 검색어에서 안내 문구 표시 → 초기화 20
- 아코디언 열기/닫기, 사례 상세 모달(사진 4장)·ESC 닫기, 모바일 메뉴, 스크롤 30 % 뒤 하단 전화 바 동작
- 내부 링크·CSS·JS·이미지·robots·sitemap·llms 모두 HTTP 200
- 스크린샷: `scratch/preview-pc.png`(전체), `preview-pc-top.png`, `preview-mobile.png`,
  `preview-mobile-top.png`, `preview-cases.png`, `preview-faq.png`

## 월 1회 점검 (10분)

- [ ] Search Console 색인 수·검색어 상위 5개
- [ ] 서치어드바이저 수집 상태
- [ ] 새 사례 1건 또는 쇼츠 1편 추가 (`content/cases.json`·`content/shorts.json`)
- [ ] 실제 문의 1건을 FAQ에 반영(고객이 쓴 표현 그대로)
- [ ] `tel:` 버튼 4곳(헤더·히어로·배너·모바일 바) 아이폰·안드로이드 각 1회 확인
- [ ] 저장소 ZIP 백업 1회

## 남은 결정 (기획안 9장)

1. `Person.name`을 브랜드명으로만 둘지, 실명을 병기할지
2. 3.3㎡당 500 W(카탈로그) / 정격 90 W를 지금처럼 출처와 함께 병기할지
3. 전기료 표 기준일 — 지금은 2026년 12월 게시 단가 기준, 현행 한전 요금 재계산 필요
4. 인증번호 전체 공개 여부 (현재는 인증 종류·기관만 표기)
5. `OO`로 가린 시설명 — 공개 동의 받은 곳만 실명으로
6. 쇼츠 편수 — 지금 4편, 6편까지 늘릴 수 있게 되어 있음
7. 경력·수명 표현 — 연수 없이 쓰고 있음

## 전자브로셔 (/brochure/) — 2026-12-10 추가

`attachments/2026-12-10/카탈로그(학교전용)-*.pdf` 8쪽을 화면에서 넘겨 보는 페이지입니다.

- 쪽 이미지: PyMuPDF로 1350×1910 WebP 변환(`assets/img/brochure/page-01~08.webp`), 원본 PDF는 `assets/docs/goodle-school-catalog.pdf`
- 넘김 엔진: `StPageFlip`(`page-flip` 2.0.7, MIT) 로컬 번들 `assets/js/page-flip.browser.js` — 모서리를 끌면 종이가 말려 넘어가는 입체 애니메이션(`drawShadow`, `showCover:true`, `flippingTime:700`, `size:'fixed'`)
- PC(폭 780 px 초과): `loadFromHTML` 2쪽 펼침, 앞·뒤표지는 `data-density="hard"` 하드커버처럼 열림
- 모바일(짧은 변 700 px 이하 또는 폭 780 px 이하): `loadFromImages` 캔버스 한 장에 실제 말림 메쉬를 그린다(끊김·조각 어긋남 없음). `devicePixelRatio`(최대 2배)로 캔버스를 키워 선명하게, 한 쪽 보기 `이전` 버그는 `flipPrev` 패치로 보정, 단순 탭 넘김은 끔(`disableFlipByClick`)
- 쪽 크기는 `#stage`의 `clientWidth/clientHeight`에서 1350:1910 비율로 직접 계산하고, 화면이 바뀌면 보던 쪽을 유지한 채 다시 만든다(휴대폰 주소창 높이 변화는 무시)
- 조작: 처음·이전·다음·마지막, 쪽 번호 이동, 확대(배율·드래그·ESC), 전체화면
- 공유: 모바일은 `navigator.share`(카톡·문자), PC는 링크 복사 + "브로셔 링크가 복사되었어요!" 토스트
- OG: `assets/img/brochure/og-brochure.jpg`(1200×630), `og:url` = `https://marudoctor.pages.dev/brochure/`
- 카탈로그를 바꾸려면 PNG/PDF를 새로 넣고 위 페이지 이미지 8장을 같은 이름으로 교체합니다(빌드 불필요).

`page-flip.browser.js`는 jsDelivr(`page-flip@2.0.7`)에서 받아 저장했고, 스크립트 주소에 `?v=2.0.7`을 붙여 캐시를 갱신합니다. 쪽 수를 바꾸면 `build.py`의 `BROCHURE_PAGES`도 함께 고칩니다.

이전 쪽(왼쪽→오른쪽) 말림(2026-12-10 수정): 라이브러리 2.0.7은 한 쪽 보기의 이전 쪽을 거울 좌표로 그려 흰 기둥이 지나가듯 보인다. 그래서 `installPrevFlip()`이 `cornerCurl()`(라이브러리 `Calculation`의 direction 0 물리 이식)로 '다음 쪽'과 같은 각도·클립 폴리곤·그림자를 계산하고, 캔버스만 쪽 가운데를 축으로 좌우 반전해 그린 뒤 `drawImage` 순간에만 그림을 되돌려 그린다. 결과는 오른쪽→왼쪽 말림의 정확한 좌우 대칭(글자는 정방향). 버튼·휘젓기는 라이브러리와 같은 `top` 모서리, 끌기는 손가락 위/아래에 따라 `top`/`bottom`.

검증(2026-12-10 theallform 브로셔 방식 이식 후, 라이브 https://marudoctor.pages.dev): 1920 PC HTML 모드에서 표지 1/8 → 2-3 → 4-5 → 6-7 → 뒤표지 8/8(하드커버)과 버튼 상태·쪽 점프·확대·공유·PDF 정상,
390×844 캔버스 모드에서 1/8 → 2/8 → … → 8/8, 이전 버튼(flipPrev 패치)·휘젓기·쪽 점프·확대·공유·PDF 정상, 800×1000에서는 1쪽 보기, 800×860에서는 2쪽 펼침으로 비율(0.7068) 유지 확인.
