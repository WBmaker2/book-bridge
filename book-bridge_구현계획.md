# 📖 BookBridge (`book-bridge`) — 학교 도서관·학급문고 신간 도서 교과 연계 추천 & 독후활동지 생성기 구현 계획서

> [!NOTE]
> **프로젝트 개요**: Google AI Studio 무료 API 키(BYOK)와 **`gemini-3.5-flash-lite`** 모델의 **Google Search Grounding(최신 도서 정보·주제·적정 연령 조회), 고속 배치 처리, `Structured Outputs`**를 결합하여, 매 학기 학교 도서관·학급문고 신간 구입 신청 목록(50~200권 CSV)을 일괄 검토해 **적정 학년·교과 단원 연계·선정 유의사항(출처 링크 포함)**을 정리하고, 선정 도서별 **맞춤 독후활동지(`.hwpx`/A4 인쇄)**까지 자동 생성하는 **Vite + React + TypeScript 기반 사서·담임교사 지원 웹앱**입니다.
>
> * **영어 프로젝트명**: `BookBridge`
> * **권장 프로젝트 폴더명**: `book-bridge`

---

## 1. 기획 목표 및 현장 업무 해결 가치

* **대상 사용자**: 학교 사서교사, 도서관 담당 교사, 학급문고 운영 담임교사, 독서교육 담당자
* **해결하는 현장 Pain Point**:
  1. **신간 도서 50~200권 사전 검토 노가다**: 도서선정위원회에 올릴 희망 도서 목록의 줄거리, 적정 학년(초등 저/중/고, 중등, 고등), 선정성·폭력성·오류 등 유의 요소, 도서관 기존 장서 중복 여부를 교사가 온라인 서점마다 검색하며 확인해야 함.
  2. **교과 연계 추천 목록 작성 부담**: 새 학기 "5학년 2학기 사회·과학 단원과 연결해 읽을 만한 신간 도서" 큐레이션과 도서 소개 카드를 만드는 데 많은 시간이 소요됨.
  3. **책별 맞춤 독후활동지 제작**: 획일적인 "줄거리·느낀점 쓰기" 활동지 대신, 각 책의 핵심 질문과 교과 성취기준을 녹인 **학년 수준별 독후활동지(`.hwpx`)**를 즉시 배부하고 싶은 현장 니즈.

---

## 2. 시스템 아키텍처 및 기술 스택 (Vite + React + TypeScript)

```mermaid
flowchart TD
    subgraph Client["🖥️ book-bridge (Vite + React + TypeScript BYOK SPA)"]
        Import["📥 도서 목록 입력 & 중복 검사기<br/>CSV/엑셀 붙여넣기(제목·저자·출판사·ISBN) · 기존 소장 목록 대조"]
        Queue["⚙️ 배치 큐 & 무료 한도 관리기<br/>10~15권 배치 분할 · IndexedDB 체크포인트 · Search 쿼리 카운터"]
        Dash["📚 3-Tab 도서 선정 & 독서교육 워크스페이스<br/>선정 검토 테이블(출처 링크) · 교과 단원 큐레이션 · 독후활동지 스튜디오"]
        Export["📦 내보내기 엔진<br/>선정위원회 검토표 CSV · 독후활동지 .hwpx(학생용/교사지도안) · 일괄 ZIP · A4 인쇄"]
    end

    subgraph Gemini["⚡ Gemini 3.5 Flash-Lite 2단계 도서 검증 & 활동지 파이프라인"]
        S1["Stage 1: 신간 도서 배치 검증 & 교과 매칭<br/>tools: google_search + JSON Schema · thinking: minimal<br/>줄거리 · 적정 학년 · 교과 단원 · 유의사항 + url_citation"]
        S2["Stage 2: 선택 도서 맞춤 독후활동지 생성<br/>response_format: JSON Schema · thinking: medium<br/>읽기 전·중·후 발문 · 창의 활동 · 교과 연계 질문 · 교사 지도안"]
    end

    Import -->|"로컬 중복/ISBN 정규화"| Queue
    Queue -->|"10~15권 배치 (429 시 순차 폴백)"| S1
    S1 -->|"검증 도서 JSON + url_citation"| Dash
    Dash -->|"선택 도서 1~10권"| S2 --> Dash --> Export
```

### 핵심 기술 스택

| 영역 | 기술 / 라이브러리 | 선정 이유 |
| :--- | :--- | :--- |
| **프레임워크 / 빌드** | **Vite 6 + React 19 + TypeScript** | 대량 도서 테이블 필터링 성능, 타입 안전한 도서/활동지 스키마, 정적 호스팅 |
| **스타일링** | **Tailwind CSS v4** + `lucide-react` | 도서 선정 상태 배지(적합/검토필요/확인불가), 교과 태그, A4 활동지 미리보기 |
| **Gemini API 연동** | **`@google/genai` (최신 Interactions API)** | `gemini-3.5-flash-lite` `google_search` + `response_format` JSON 동시 지원, `url_citation` 추출 |
| **CSV / 스키마 / 저장** | **`papaparse`** + **Zod** + **`idb` (IndexedDB)** | 한글 인코딩(UTF-8/EUC-KR) CSV 파싱, 응답 검증, 200권 배치 체크포인트 영속화 |
| **`.hwpx` 활동지 엔진** | **`jszip`** + 커스텀 **OWPML(KS X 6101) 빌더** | 학생 기입 빈칸 표가 포함된 **도서별 독후활동지 `.hwpx`** 및 학급 일괄 `.zip` 생성 |
| **테스트** | **Vitest** + **Playwright** | ISBN 정규화·로컬 중복 검사·배치 분할·Citation 파서·HWPX 빌더 단위/E2E 검증 |

---

## 3. `gemini-3.5-flash-lite` 2단계 도서 검증 & 활동지 생성 파이프라인

> [!IMPORTANT]
> **무료 Search Grounding 한도 보호 & 환각 방지 원칙**
> 1. **10~15권 배치 큐로 검색 쿼리 절약**: Gemini 3 계열의 `google_search` Grounding은 월 5,000건 무료 검색 쿼리 한도를 공유합니다. 도서 100권을 1권씩 100번 호출하는 대신 **10권 단위 배치(총 10회 호출)**로 묶어 처리하고, 완료된 배치는 `IndexedDB`에 캐시하여 동일 ISBN/도서명의 불필요한 재검색을 막습니다.
> 2. **도서 정보 미확인(`UNVERIFIED`) 정직 표기**: 최신 출간작이거나 검색 결과가 부족한 도서의 줄거리를 AI가 지어내지 않도록 스키마에 `verificationStatus`(`"VERIFIED"` | `"PARTIAL"` | `"NOT_FOUND"`)와 `url_citation` 출처를 강제합니다.
> 3. **구형 파라미터 제거**: `temperature`, `top_p`, `top_k`를 제거하고 `generation_config.thinking_level`만 단계별로 제어합니다.

### 3.1. 단계별 API 호출 흐름

```mermaid
sequenceDiagram
    autonumber
    actor Librarian as 사서·담임교사
    participant App as book-bridge 앱
    participant S1 as Stage 1: 도서 배치 검색 검증<br/>(google_search + minimal + JSON)
    participant S2 as Stage 2: 맞춤 독후활동지 생성<br/>(medium + JSON)

    Librarian->>App: 신간 도서 목록 CSV 업로드 (+ 선택: 기존 소장 목록 CSV) + 대상 학교급
    App->>App: ISBN 정규화 & 기존 소장/목록 내 중복 도서 1차 로컬 필터링
    loop 10권 단위 배치 (최대 2병렬, 429 시 순차 폴백 + IndexedDB 체크포인트)
        App->>S1: 10권(제목·저자·출판사·ISBN) + google_search + JSON Schema
        S1-->>App: 도서별 줄거리 · 적정 학년 · 교과 단원 · 유의사항 + url_citation
    end
    App-->>Librarian: 선정 검토 테이블 표시 (적합/검토필요/미확인 필터 + 출처 링크)
    Librarian->>App: 선정 도서 체크 후 [📝 맞춤 독후활동지 생성] 클릭
    App->>S2: 선택 도서 정보 + 대상 학년 + 활동 유형(초등 저/고/중등)
    S2-->>App: 읽기 전·중·후 발문 · 창의 활동 · 교과 연계 질문 · 교사용 지도안 JSON
    App-->>Librarian: 독후활동지 미리보기 & .hwpx / 일괄 ZIP / A4 인쇄 활성화
```

### 3.2. 핵심 Interactions API 요청 코드 스니펫

```typescript
// Stage 1: 신간 도서 10권 배치 검증 + 교과 단원 연계 (google_search + JSON Schema)
const stage1Response = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  input: `대상 학교급: ${config.schoolLevel} (${config.targetGrades.join(", ")})
아래 ${batch.length}권의 도서에 대해 Google Search로 실제 출판 정보를 확인하고 JSON으로 정리해줘.
각 도서별 확인 항목:
1. verificationStatus: 실제 도서 정보를 찾았으면 "VERIFIED", 일부만 확인되면 "PARTIAL", 못 찾으면 "NOT_FOUND" (절대 줄거리 창작 금지)
2. summary: 교사·학부모가 한눈에 파악할 2~3줄 핵심 소개
3. recommendedGrades: 권장 학년군 (예: "초등 5~6학년")
4. curriculumLinks: 2022 개정 교육과정 연계 교과 및 단원 키워드 최대 2개
5. reviewFlag: 선정위원회 확인 필요 여부 ("OK" | "CHECK_AGE_FIT" | "CHECK_SENSITIVE_CONTENT" | "NOT_FOUND") 및 사유

검토 도서 목록:
${batch.map((b, i) => `${i + 1}. [${b.id}] ${b.title} / ${b.author} / ${b.publisher} / ISBN:${b.isbn || "없음"}`).join("\n")}`,
  tools: [{ type: "google_search" }],
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: bookBatchReviewJsonSchema,
  },
  generation_config: { thinking_level: "minimal" },
});
```

```typescript
// Stage 2: 선택 도서 맞춤 독후활동지 생성 (thinking_level: medium)
const stage2Response = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  input: buildReadingWorksheetPrompt(selectedBook, targetGrade, activityStyle),
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: readingWorksheetJsonSchema,
  },
  generation_config: { thinking_level: "medium" },
});
```

---

## 4. 핵심 데이터 모델 및 로컬 중복 검사기

| 데이터 모델 | 주요 필드 | 역할 |
| :--- | :--- | :--- |
| **`BookInputRow`** | `id`, `title`, `author`, `publisher`, `isbn`, `price?`, `duplicateStatus`(`"UNIQUE"` \| `"IN_LIST_DUP"` \| `"OWNED_DUP"`) | CSV 파싱 및 로컬 중복 판별 결과 |
| **`BookReviewResult`** | `bookId`, `verificationStatus`, `summary`, `recommendedGrades`, `curriculumLinks[]`(`subject`, `gradeUnit`, `connectionNote`), `reviewFlag`, `reviewReason`, `sourceCitations[]`(`title`, `url`) | 선정위원회 검토 테이블 & 교과 큐레이션 바인딩 |
| **`ReadingWorksheet`** | `bookId`, `worksheetTitle`, `targetGrade`, `beforeReadingPrompt`, `duringReadingPrompts[]`, `afterReadingQuestions[]`(`question`, `guidanceHint`, `boxHeightLines`), `creativeActivity`(`title`, `instruction`, `boxType`), `teacherGuide`(`discussionPoints[]`, `curriculumGoal`) | 학생용 독후활동지 & 교사용 독서 지도안 |

### 로컬 사전 중복·ISBN 정규화 (`bookDeduplicator.ts`)
* API 호출 전에 CSV 내 하이픈이 섞인 ISBN(`978-89-...` → `97889...`)과 공백·부제가 다른 동일 도서명을 정규화해 **목록 내 중복 및 기존 학교 도서관 소장 목록 중복 도서를 무료로 즉시 걸러내어** 불필요한 Search Grounding 호출을 절감합니다.

---

## 5. 클라이언트 `.hwpx` 독후활동지 & 선정 검토서 출력 엔진

* **학생용 독후활동지 `.hwpx` (`readingWorksheetHwpxBuilder.ts`)**:
  * `JSZip` + `mimetype` 무압축(`STORE`) 최우선 배치, A4 세로 활동지 여백, XML 엔티티 이스케이프 준수.
  * 상단 `도서명 / 저자 / 학년·반·번호·이름 / 읽은 날짜` 헤더 표(`<hp:tbl>`), **읽기 전 예상하기 → 핵심 질문 2~3개(넓은 줄글 기입 빈칸 박스) → 창의 표현 활동(그리기·편지·대안 결말용 대형 박스)**으로 구성.
  * 저학년(초 1~2)은 큰 글꼴·넓은 그림/짧은 글 박스, 고학년·중등은 논술·비판적 질문 위주로 템플릿 자동 전환.
* **교사용 독서 지도안 & 일괄 ZIP**: 선택된 5~10권의 학생용 `.hwpx` + 교사용 발문 지도안 `.hwpx`를 한 번에 묶어 `.zip`으로 다운로드하고, 도서선정위원회 제출용 **검토표 CSV(UTF-8 BOM, 엑셀 한글 깨짐 방지)**를 함께 제공합니다.

---

## 6. UI/UX 화면 구성 명세

* **상단 헤더 & 무료 쿼리 안내**: API 연결 상태 배지, 이번 세션 추정 Search 호출 횟수 표시, `[📥 선정 검토표 CSV]` · `[📦 활동지 일괄 ZIP]`
* **Step 1 — 도서 목록 업로드 & 로컬 중복 필터**:
  * CSV/TSV 파일 업로드 또는 엑셀 열 복사·붙여넣기 지원 (UTF-8 / EUC-KR 자동 감지)
  * 선택적 `[🏫 기존 소장 도서 CSV 대조]`로 중복 도서 자동 제외
* **Step 2 — 3-Tab 도서 선정 & 독서교육 워크스페이스**:
  * **탭 1 — 도서선정위원회 검토 테이블**: `전체 / 적합(OK) / 검토필요 / 미확인` 필터, 각 도서별 줄거리·적정 학년·유의사항·**`url_citation` 원문 출처 링크**, 선정 체크박스 및 위원회 의견 메모 입력
  * **탭 2 — 교과 단원 연계 큐레이션**: 교과별(`국어·수학·사회·과학·도덕·예체능`) / 학년별 탭으로 추천 도서 묶어보기 및 학교 홈페이지·도서관 게시판용 추천 안내문 복사
  * **탭 3 — 맞춤 독후활동지 스튜디오**: 선정 도서 선택 → 학년 수준·활동 스타일(`질문형`/`창의형`/`교과연계형`) 선택 → 인라인 문항 편집 → `[📝 학생용 .hwpx]` · `[📘 교사 지도안 .hwpx]` · `[🖨️ A4 인쇄/PDF]`

---

## 7. 프로젝트 디렉토리 및 모듈 구조 (`book-bridge/`)

```text
book-bridge/
├── index.html
├── package.json                        # react, vite, tailwindcss, @google/genai, zod, jszip, papaparse, idb, lucide-react, vitest
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── types/
    │   └── bookBridge.ts               # BookInputRow, BookReviewResult, ReadingWorksheet, UrlCitation
    ├── schemas/
    │   └── bookSchemas.ts              # Stage 1·2 JSON Schema & Zod 검증기
    ├── services/
    │   ├── csv/
    │   │   ├── bookCsvParser.ts        # UTF-8/EUC-KR CSV·엑셀 붙여넣기 파서 (papaparse)
    │   │   ├── bookDeduplicator.ts     # ISBN 정규화 & 소장 목록 로컬 중복 검사
    │   │   └── reviewCsvExporter.ts    # 도서선정위원회 제출용 UTF-8 BOM CSV 생성기
    │   ├── gemini/
    │   │   ├── geminiClient.ts         # @google/genai 래퍼, 429 순차 폴백, url_citation 추출
    │   │   ├── bookBatchQueue.ts       # 10~15권 배치 큐 + IndexedDB 캐시/체크포인트 이어하기
    │   │   └── worksheetGenerator.ts   # Stage 2 학년별 맞춤 독후활동지 생성기
    │   ├── hwpx/
    │   │   ├── readingWorksheetHwpxBuilder.ts # 학생용 독후활동지·교사지도안 .hwpx & 일괄 ZIP 빌더 (mimetype STORE)
    │   │   ├── xmlEscape.ts
    │   │   └── templates/              # containerXml.ts, contentHpf.ts, headerXml.ts, worksheetSectionXml.ts
    │   └── storage/
    │       └── bookCacheDb.ts          # IndexedDB 도서 검색 캐시(ISBN/제목 기준 재검색 방지) & 세션 저장
    ├── hooks/
    │   └── useBookBridge.ts            # 배치 진행률, 필터, 선택 도서 활동지 편집 상태 훅
    ├── components/
    │   ├── BookImportPanel.tsx         # CSV 업로드·붙여넣기 + 소장 도서 중복 필터 리포트
    │   ├── BatchProgressBar.tsx        # 배치 진행률 + 예상 Search 쿼리 수 안내
    │   └── tabs/
    │       ├── SelectionReviewTab.tsx  # 선정 검토 테이블 + url_citation 출처 링크 + 필터
    │       ├── CurriculumCurationTab.tsx # 교과·학년별 추천 도서 큐레이션 & 안내문 복사
    │       └── ReadingWorksheetTab.tsx # 독후활동지 편집기 + .hwpx/ZIP/A4 인쇄
    └── __tests__/
        ├── bookDeduplicator.test.ts    # ISBN 하이픈 정규화 및 중복 도서 제외 단위 테스트
        ├── bookBatchQueue.test.ts      # 10권 배치 분할, 429 폴백, IndexedDB 캐시 적중 테스트
        └── readingWorksheetHwpxBuilder.test.ts # .hwpx ZIP 구조(mimetype STORE) 및 XML 유효성 테스트
```

---

## 8. 단계별 개발 로드맵 및 검증 체크리스트

```mermaid
flowchart LR
    P1["Phase 1<br/>CSV 파서 · ISBN 중복제거 &<br/>IndexedDB 캐시"] --> P2["Phase 2<br/>Stage 1 도서 배치 검증<br/>(google_search + 출처)"]
    P2 --> P3["Phase 3<br/>선정 검토 테이블 &<br/>교과 큐레이션 UI"]
    P3 --> P4["Phase 4<br/>Stage 2 독후활동지 &<br/>.hwpx/ZIP 출력 엔진"]
    P4 --> P5["Phase 5<br/>Vitest/Playwright 검증 &<br/>배포"]
```

* **자동화 검증 (`npx vitest run` / Playwright)**:
  * `bookDeduplicator`: 하이픈 포함/미포함 ISBN 및 제목 공백 변형 중복 도서 100% 검출 검증.
  * `bookBatchQueue`: 55권 입력 시 6개 배치로 정확히 분할되고, 캐시된 도서는 API 재호출을 건너뛰는지 검증.
  * `readingWorksheetHwpxBuilder`: 저학년/고학년 템플릿별 `.hwpx` 생성, `mimetype` 무압축 최우선 기록 및 도서명 특수문자(`&`, `<`, `>`) 이스케이프 검증.
* **수동 실사용 검증**: 실제 초·중등 신간 도서 30권 CSV + 가상의 존재하지 않는 도서명 2건을 섞어 테스트하여 ① 실존 도서는 정확한 `url_citation`과 함께 교과 연계가 매칭되고, ② 가짜 도서는 줄거리를 지어내지 않고 `NOT_FOUND`로 표기되는지, ③ 한컴 한글에서 생성된 독후활동지 `.hwpx`가 A4 1~2쪽 분량으로 깔끔하게 출력되는지 확인.
