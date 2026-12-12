import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  ClipboardList,
  Download,
  FileSpreadsheet,
  KeyRound,
  Layers,
  PenTool,
  Search,
  X,
} from 'lucide-react';
import { ApiKeyDialog } from './components/ApiKeyDialog';
import { BatchProgressBar } from './components/BatchProgressBar';
import { BookImportPanel } from './components/BookImportPanel';
import { StudentPlayView } from './components/StudentPlayView';
import { CurriculumCurationTab } from './components/tabs/CurriculumCurationTab';
import { ReadingWorksheetTab } from './components/tabs/ReadingWorksheetTab';
import { SelectionReviewTab } from './components/tabs/SelectionReviewTab';
import { useBookBridge } from './hooks/useBookBridge';
import {
  decodeStudentPlayToken,
  extractPlayTokenFromHash,
  type StudentPlayPayload,
} from './services/share/studentShareCodec';

type WorkspaceTab = 'REVIEW' | 'CURATION' | 'WORKSHEET';

const TABS: Array<{ id: WorkspaceTab; label: string; icon: typeof ClipboardList }> = [
  { id: 'REVIEW', label: '도서선정위원회 검토 테이블', icon: ClipboardList },
  { id: 'CURATION', label: '교과 단원 연계 큐레이션', icon: Layers },
  { id: 'WORKSHEET', label: '맞춤 독후활동지 스튜디오', icon: PenTool },
];

export default function App() {
  const state = useBookBridge();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('REVIEW');
  const [apiDialogOpen, setApiDialogOpen] = useState(false);
  const [studentPlayPayload, setStudentPlayPayload] = useState<StudentPlayPayload | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // 서버 없는 학생 참여형 QR 링크(#play=...) 감지
  useEffect(() => {
    let cancelled = false;
    const syncHash = async () => {
      const token = extractPlayTokenFromHash(window.location.hash);
      if (!token) {
        if (!cancelled) setStudentPlayPayload(null);
        return;
      }
      const decoded = await decodeStudentPlayToken(token);
      if (!cancelled) setStudentPlayPayload(decoded);
    };
    void syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => {
      cancelled = true;
      window.removeEventListener('hashchange', syncHash);
    };
  }, []);

  if (studentPlayPayload) {
    return (
      <StudentPlayView
        payload={studentPlayPayload}
        onExitToTeacherMode={() => {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
          setStudentPlayPayload(null);
        }}
      />
    );
  }

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = TABS.findIndex((t) => t.id === activeTab);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (idx + 1) % TABS.length;
      setActiveTab(TABS[next].id);
      tabRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (idx - 1 + TABS.length) % TABS.length;
      setActiveTab(TABS[prev].id);
      tabRefs.current[prev]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveTab(TABS[0].id);
      tabRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      const last = TABS.length - 1;
      setActiveTab(TABS[last].id);
      tabRefs.current[last]?.focus();
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-paper)] text-[var(--color-ink)]">
      {/* 상단 고정 헤더 */}
      <header className="no-print sticky top-0 z-30 border-b border-[var(--color-line)] bg-[var(--color-ivory)]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-emerald)] text-white shadow-xs">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <h1 className="font-serif text-lg font-bold tracking-tight text-[var(--color-ink)]">
                  BookBridge
                </h1>
                <span className="hidden text-xs font-medium text-[var(--color-ink-muted)] sm:inline">
                  학교 도서관·학급문고 신간 도서 교과 연계 & 독후활동지 스튜디오
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search 쿼리 카운터 */}
            <div
              title="Gemini 3.5 Flash-Lite Google Search Grounding 무료 한도(월 5,000건) 보호를 위해 10~15권 배치 및 IndexedDB 캐시를 사용합니다."
              className="hidden items-center gap-1.5 rounded-full border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-1.5 text-xs text-[var(--color-ink-muted)] md:inline-flex"
            >
              <Search className="h-3.5 w-3.5 text-[var(--color-emerald)]" aria-hidden="true" />
              <span className="tabular-nums">
                세션 Search <strong className="font-mono text-[var(--color-ink)]">{state.sessionSearchCalls}</strong>회
              </span>
              <span className="text-[var(--color-line-strong)]">|</span>
              <span className="tabular-nums">
                캐시 <strong className="font-mono text-[var(--color-emerald)]">{state.cacheCount}</strong>권
              </span>
            </div>

            {/* API 키 상태 버튼 */}
            <button
              type="button"
              onClick={() => setApiDialogOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                state.apiKey
                  ? 'border-emerald-200 bg-[var(--color-emerald-soft)] text-[var(--color-emerald)] hover:bg-[#D7EBE2]'
                  : 'border-amber-300 bg-[var(--color-amber-soft)] text-[var(--color-amber)] hover:bg-amber-200/70'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              {state.apiKey ? 'API 연결됨' : 'API 키 설정'}
            </button>

            {/* 내보내기 버튼 */}
            <button
              type="button"
              onClick={state.exportCommitteeCsv}
              disabled={state.books.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              선정 검토표 CSV
            </button>

            <button
              type="button"
              onClick={() => void state.exportBatchZip()}
              disabled={state.worksheetCount === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              활동지 일괄 ZIP
              {state.worksheetCount > 0 && (
                <span className="rounded-full bg-white/20 px-1.5 font-mono text-[11px] tabular-nums">
                  {state.worksheetCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Step 1: 도서 목록 업로드 & 로컬 중복 필터 */}
        <div className="no-print space-y-4">
          <BookImportPanel
            config={state.config}
            onChangeConfig={state.setConfig}
            books={state.books}
            ownedBooks={state.ownedBooks}
            dedupStats={state.dedupStats}
            detectedEncoding={state.detectedEncoding}
            excelSheets={state.excelSheets}
            activeExcelSheet={state.activeExcelSheet}
            importWarnings={state.importWarnings}
            onImportBooksFile={state.importBooksFromFile}
            onSelectExcelSheet={state.selectExcelSheet}
            onImportBooksText={state.importBooksFromText}
            onImportOwnedFile={state.importOwnedBooksFromFile}
            onClearOwnedBooks={state.clearOwnedBooks}
            onLoadSample={state.loadSampleDataset}
            onResetWorkspace={state.resetWorkspace}
          />

          {/* 배치 큐 진행률 바 */}
          <BatchProgressBar
            uniqueCount={state.dedupStats.unique}
            reviewedCount={state.reviewedCount}
            batchSize={state.config.batchSize}
            progress={state.batchProgress}
            hasApiKey={Boolean(state.apiKey)}
            onStart={() => void state.startBatchVerification()}
            onPause={state.pauseBatchVerification}
            onOpenApiKeyModal={() => setApiDialogOpen(true)}
          />
        </div>

        {/* Step 2: 3-Tab 도서 선정 & 독서교육 워크스페이스 */}
        <section aria-label="도서 선정 및 독후활동 워크스페이스" className="space-y-4">
          <div className="no-print border-b border-[var(--color-line-strong)]">
            <div
              role="tablist"
              aria-label="워크스페이스 탭"
              onKeyDown={handleTabKeyDown}
              className="flex gap-1 overflow-x-auto"
            >
              {TABS.map((tab, index) => {
                const Icon = tab.icon;
                const isSelected = activeTab === tab.id;
                const badgeCount =
                  tab.id === 'REVIEW'
                    ? state.dedupStats.unique
                    : tab.id === 'CURATION'
                      ? state.reviewedCount
                      : state.worksheetCount;

                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[index] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`tab-${tab.id}`}
                    aria-selected={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-2 px-4 py-3 text-sm font-semibold transition ${
                      isSelected
                        ? 'text-[var(--color-emerald)]'
                        : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{tab.label}</span>
                    {badgeCount > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                          isSelected
                            ? 'bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]'
                            : 'bg-[var(--color-linen)] text-[var(--color-ink-muted)]'
                        }`}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            role="tabpanel"
            aria-labelledby="tab-REVIEW"
            hidden={activeTab !== 'REVIEW'}
          >
            {activeTab === 'REVIEW' && (
              <SelectionReviewTab
                books={state.books}
                reviews={state.reviews}
                decisions={state.decisions}
                budgetSettings={state.budgetSettings}
                semesterArchives={state.semesterArchives}
                reverifyingBookIds={state.reverifyingBookIds}
                onChangeBudgetSettings={state.setBudgetSettings}
                onSaveSemesterArchive={state.saveCurrentSemesterArchive}
                onDeleteSemesterArchive={state.deleteSemesterArchive}
                onToggleSelect={state.toggleBookSelected}
                onChangeQuantity={state.setBookQuantity}
                onChangeMemo={state.setBookMemo}
                onUpdateBookAndReview={state.updateBookAndReview}
                onReverifySingleBook={state.reverifySingleBook}
                onSelectAllOk={state.selectAllOkBooks}
                onClearAllSelections={state.clearAllSelections}
                onGoToWorksheetTab={() => setActiveTab('WORKSHEET')}
                onNotify={state.showToast}
              />
            )}
          </div>

          <div
            role="tabpanel"
            aria-labelledby="tab-CURATION"
            hidden={activeTab !== 'CURATION'}
          >
            {activeTab === 'CURATION' && (
              <CurriculumCurationTab
                books={state.books}
                reviews={state.reviews}
                decisions={state.decisions}
                cardQuotes={state.cardQuotes}
                cardCovers={state.cardCovers}
                onChangeCardQuote={state.setCardQuote}
                onChangeCardCover={state.setCardCover}
                onToggleSelect={state.toggleBookSelected}
                onNotify={state.showToast}
              />
            )}
          </div>

          <div
            role="tabpanel"
            aria-labelledby="tab-WORKSHEET"
            hidden={activeTab !== 'WORKSHEET'}
          >
            {activeTab === 'WORKSHEET' && (
              <ReadingWorksheetTab
                books={state.books}
                reviews={state.reviews}
                decisions={state.decisions}
                worksheets={state.worksheets}
                oneBookPackages={state.oneBookPackages}
                generatingIds={state.generatingWorksheetIds}
                generatingOneBookIds={state.generatingOneBookIds}
                hasApiKey={Boolean(state.apiKey)}
                defaultGrade={state.config.targetGrades[0] ?? '초등 고(5~6)'}
                onGenerateOne={state.generateWorksheetForBook}
                onGenerateBatchSelected={state.generateWorksheetsForSelected}
                onUpdateWorksheet={state.updateWorksheet}
                onGenerateOneBook={state.generateOneBookForBook}
                onUpdateOneBook={state.updateOneBookPackage}
                onNotify={state.showToast}
              />
            )}
          </div>
        </section>
      </main>

      {/* 푸터 */}
      <footer className="no-print mt-12 border-t border-[var(--color-line)] bg-[var(--color-linen)]/55 py-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-[var(--color-ink-muted)] sm:px-6">
          <p>
            <strong className="font-serif text-[var(--color-ink)]">BookBridge</strong> · Powered by{' '}
            <code className="rounded bg-[var(--color-ivory)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--color-emerald)]">
              gemini-3.5-flash-lite
            </code>{' '}
            Interactions API & Google Search Grounding · 클라이언트 전용 .hwpx(KS X 6101) 생성
          </p>
          <button
            type="button"
            onClick={state.exportCommitteeCsv}
            disabled={state.books.length === 0}
            className="inline-flex items-center gap-1 font-semibold text-[var(--color-emerald)] hover:underline disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            검토표 CSV 바로 저장
          </button>
        </div>
      </footer>

      {/* API 키 & 공공 서지 & 세션 설정 네이티브 모달 */}
      <ApiKeyDialog
        open={apiDialogOpen}
        onClose={() => setApiDialogOpen(false)}
        apiKey={state.apiKey}
        onSaveApiKey={state.setApiKey}
        data4LibraryKey={state.data4LibraryKey}
        onSaveData4LibraryKey={state.setData4LibraryKey}
        cacheCount={state.cacheCount}
        sessionSearchCalls={state.sessionSearchCalls}
        onClearCache={state.clearReviewCache}
        onExportSessionJson={state.exportSessionJson}
        onImportSessionJson={state.importSessionJsonFile}
      />

      {/* 토스트 알림 */}
      {state.toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${
            state.toast.kind === 'error'
              ? 'border-red-200 bg-[var(--color-rose-soft)] text-[var(--color-rose)]'
              : state.toast.kind === 'warning'
                ? 'border-amber-200 bg-[var(--color-amber-soft)] text-[var(--color-amber)]'
                : state.toast.kind === 'success'
                  ? 'border-emerald-200 bg-[var(--color-emerald)] text-white'
                  : 'border-[var(--color-line-strong)] bg-[var(--color-ivory)] text-[var(--color-ink)]'
          }`}
        >
          <span className="leading-relaxed">{state.toast.message}</span>
          <button
            type="button"
            onClick={state.dismissToast}
            aria-label="알림 닫기"
            className="shrink-0 rounded p-0.5 opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
