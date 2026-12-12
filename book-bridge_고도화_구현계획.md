# 📖 BookBridge v3 고도화 구현 계획서 (`book-bridge_고도화_구현계획.md`)

> [!NOTE]
> **고도화 목표**: 기존 BookBridge(신간 도서 CSV/엑셀 중복 필터 · Gemini 3.5 Flash-Lite Google Search 검증 · KDC 분류 · 예산·심의서 `.hwpx` · 게시판 QR 카드 · 독후활동지/온책읽기)를 **① 현장 실무 편의(단건 재검증·인라인 수정·표지·JSON 공유·대량 페이지네이션)**, **② 공공 서지·행정 자동화(ISBN 공공 서지 하이브리드·DLS/K-에듀파인 산출기초서 `.xlsx`·가정통신문 `.hwpx`·학기 누적 아카이브)**, **③ 교실 확장(학생 QR 인터랙티브 퀴즈/빙고 플레이어·다문화 이중언어 활동지·PWA 오프라인 앱)**까지 전면 고도화합니다.

---

## 1. 전체 고도화 아키텍처

```mermaid
flowchart TD
    subgraph Tier1["1단계 · 단기 개선 (현장 실무 완결)"]
        E1["개별 도서 인라인 수정 & 단건 재검증"]
        E2["게시판 카드 책 표지 첨부(자동/업로드)"]
        E3["학교 프로필 · 작업 세션 JSON 내보내기/불러오기"]
        E4["대량 목록(300~500권) 페이지네이션"]
    end

    subgraph Tier2["2단계 · 중기 발전 (공공 서지 & 행정 자동화)"]
        M1["ISBN 공공 서지 하이브리드<br/>도서관 정보나루(선택 키) / OpenLibrary · Google Books"]
        M2["DLS 열 매핑 확장 · K-에듀파인 산출기초서 .xlsx<br/>학부모 가정통신문 .hwpx · 알리미 공지"]
        M3["IndexedDB 학기 누적 장서 아카이브<br/>연간 장서 개발 분석 리포트 .hwpx"]
    end

    subgraph Tier3["3단계 · 장기 확장 (학생 참여 & 포용·오프라인)"]
        L1["서버 없는 학생 참여형 QR 플레이어 (#play=)<br/>실시간 OX/객관식 퀴즈 · 디지털 빙고"]
        L2["다문화 학급 이중언어 독후활동지<br/>영어 · 중국어 · 베트남어 · 러시아어 병기(.hwpx/A4)"]
        L3["PWA 오프라인 앱<br/>manifest.webmanifest + Service Worker"]
    end

    M1 --> E1
    M1 --> E2
    E3 --> M3
    M2 --> M3
    L1 --> L3
    L2 --> L3
```

---

## 2. 단계별 세부 구현 명세

### 2.1. 단기 개선 (Quick Wins)
1. **개별 도서 인라인 수정 & 단건 재검증**
   - `SelectionReviewTab.tsx`: 행별 `[편집]` 패널을 열어 도서명·저자·출판사·ISBN·정가 및 검토 줄거리·권장학년·KDC·검토구분·유의사항을 직접 수정.
   - `useBookBridge.ts`: `reverifySingleBook(bookId)` — 캐시를 우회해 해당 1권만 공공 서지 조회 + Stage 1 `google_search`로 재검증하고 IndexedDB 캐시를 즉시 갱신.
2. **게시판 소개 카드 책 표지 이미지 연동**
   - `LibraryCardPrintStudio.tsx`: `책 표지 표시` 토글 + 공공 서지 API에서 확보한 표지 자동 렌더링 + 교사 직접 이미지 파일 업로드(자동 리사이즈 Data URL) 지원.
3. **학교 프로필 · 세션 JSON 공유 (`src/services/storage/sessionJsonCodec.ts`)**
   - 학교명·위원회 기준·예산 설정·도서 목록·검토 결과·선정 메모·활동지·온책읽기·표지/추천사를 Zod 검증 가능한 `.json` 파일 1개로 내보내고 불러오기.
4. **대량 목록 페이지네이션**
   - `SelectionReviewTab.tsx`: `25 / 50 / 100권씩 보기` 및 페이지 이동 바를 제공해 300~500권 이상 대량 목록에서도 DOM 렌더링 부하 없이 빠른 조작 보장.

---

### 2.2. 중기 발전 (공공 서지 · 행정 서식 · 학기 아카이브)
1. **ISBN 공공 서지 API + Gemini 하이브리드 (`src/services/catalog/publicCatalogClient.ts`)**
   - 선택적 **도서관 정보나루(`data4library.kr`) 인증키**(BYOK, `localStorage` 보관) 지원 및 무료 공개 ISBN 서지 조회(Google Books / Open Library) 폴백 제공.
   - ISBN으로 확보한 **실제 KDC 대분류·출판 정보·책 표지 URL**을 Stage 1 프롬프트 컨텍스트로 전달해 Search Grounding 쿼리 정확도를 높이고 환각을 방지.
2. **DLS(독서로) 열 매핑 · K-에듀파인 산출기초서 `.xlsx` · 가정통신문 `.hwpx`**
   - `bookCsvParser.ts`: 독서로 반출 열(`서명`, `저자사항`, `발행자`, `가격`, `등록번호`, `청구기호`, `표준부호`) 자동 매핑 확장.
   - `src/services/committee/edufineExporter.ts`: K-에듀파인 품의 첨부용 2-시트 `.xlsx` (`산출기초서_요약`, `선정도서_구입내역` + 합계 행).
   - `src/services/hwpx/newsletterHwpxBuilder.ts`: 학부모용 **이달의 신간 안내 가정통신문 `.hwpx`** 및 **하이클래스·e알리미·클래스팅용 텍스트 공지** 생성기.
3. **학기별 누적 장서 개발 아카이브 (`src/services/storage/semesterArchiveDb.ts` + `SemesterArchiveDialog.tsx`)**
   - `book-bridge-db` v2에 `semesterArchives` 스토어를 추가해 학기명(`2026-1학기` 등)별 선정 종수·권수·예산·KDC 분포를 저장.
   - 누적 비교 대시보드 모달 및 **연간 장서 개발 분석 리포트 `.hwpx`** 출력 지원.

---

### 2.3. 장기 확장 (학생 참여 · 다문화 · PWA)
1. **서버 없는 학생 참여형 QR 독서 퀴즈 · 빙고 플레이어**
   - `src/services/share/studentShareCodec.ts`: 퀴즈·빙고 JSON을 UTF-8 Base64URL(`deflate-raw` 압축 지원)로 인코딩해 `#play=<token>` 공유 URL 생성.
   - `src/components/StudentPlayView.tsx`: 학생 태블릿/모바일 전용 화면 — 인터랙티브 OX/객관식 퀴즈 채점·해설 및 터치형 디지털 빙고판(가로·세로·대각선 빙고 줄 수 실시간 판정 + 기기 로컬 진행 저장).
   - `OneBookProjectStudio.tsx`: `[학생 참여 QR 공유]` 모달에서 QR SVG 인쇄·링크 복사·학생 화면 즉시 열기 지원.
2. **다문화 학급 지원 이중언어 독후활동지**
   - `bilingualLanguage`: `NONE` | `EN`(영어) | `ZH`(중국어) | `VI`(베트남어) | `RU`(러시아어).
   - Stage 2 프롬프트·스키마 및 오프라인 템플릿에 번역 병기 필드를 추가하고, A4 미리보기 및 학생용 `.hwpx`에 한국어 발문 바로 아래 외국어 병기 출력.
3. **PWA 오프라인 앱**
   - `public/icon.svg`, `public/manifest.webmanifest`, `public/sw.js` 추가 및 `src/main.tsx` 서비스 워커 등록 (GitHub Pages 서브경로 `./` 완전 호환).

---

## 3. 신규 및 수정 파일 목록

- **신규 서비스/컴포넌트**:
  - `src/services/catalog/publicCatalogClient.ts`
  - `src/services/storage/sessionJsonCodec.ts`
  - `src/services/storage/semesterArchiveDb.ts`
  - `src/services/committee/edufineExporter.ts`
  - `src/services/hwpx/newsletterHwpxBuilder.ts`
  - `src/services/share/studentShareCodec.ts`
  - `src/components/SemesterArchiveDialog.tsx`
  - `src/components/StudentPlayView.tsx`
  - `public/icon.svg`, `public/manifest.webmanifest`, `public/sw.js`
- **주요 수정 파일**:
  - `src/types/bookBridge.ts`, `src/schemas/bookSchemas.ts`
  - `src/services/csv/bookCsvParser.ts`, `src/services/storage/bookCacheDb.ts`
  - `src/services/gemini/geminiClient.ts`, `src/services/gemini/bookBatchQueue.ts`, `src/services/gemini/worksheetGenerator.ts`
  - `src/services/hwpx/templates/worksheetSectionXml.ts`
  - `src/hooks/useBookBridge.ts`, `src/App.tsx`, `src/main.tsx`, `index.html`
  - `src/components/ApiKeyDialog.tsx`, `src/components/CommitteeBudgetPanel.tsx`
  - `src/components/tabs/SelectionReviewTab.tsx`, `src/components/tabs/LibraryCardPrintStudio.tsx`, `src/components/tabs/ReadingWorksheetTab.tsx`, `src/components/tabs/OneBookProjectStudio.tsx`

---

## 4. 검증 계획

1. **단위 테스트 (`npm test`)**:
   - 기존 25개 테스트 + 신규 테스트(`sessionJsonCodec`, `publicCatalogClient`, `edufineExporter`, `newsletterHwpxBuilder`, `studentShareCodec`, `bilingualWorksheet`, `semesterArchive`) 전체 통과 검증.
2. **프로덕션 빌드 (`npm run build`)**: TypeScript 무오류 및 Vite 정적/PWA 자산 포함 번들 확인.
3. **Playwright E2E 및 시각 검증**:
   - 인라인 도서/검토 편집, 페이지네이션, JSON 내보내기/불러오기, 에듀파인 `.xlsx` & 가정통신문 `.hwpx` 다운로드, 학기 아카이브 저장/리포트 `.hwpx`, 게시판 카드 표지 표시, 이중언어 활동지 `.hwpx`, 학생용 `#play=` URL 퀴즈 풀이 및 빙고 줄 달성 동작 확인 (`browser.close()` 및 잔여 `headless_shell` 0건 확인).
4. **GitHub Pages 배포**: `main` 푸시 후 Actions CI 통과 및 라이브 주소 `HTTP/2 200` 확인.
