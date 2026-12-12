import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Calculator,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Mail,
  Percent,
  Wallet,
  X,
} from 'lucide-react';
import {
  calculateCommitteeBudget,
  clampDiscountRate,
} from '../services/committee/budgetCalculator';
import { downloadEdufineBudgetXlsx } from '../services/committee/edufineExporter';
import { buildCommitteeReportHwpx } from '../services/hwpx/committeeReportHwpxBuilder';
import { triggerHwpxBinaryDownload } from '../services/hwpx/hwpxPackager';
import {
  buildParentNewsletterHwpx,
  buildParentNoticeText,
} from '../services/hwpx/newsletterHwpxBuilder';
import type {
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
  SemesterArchiveRecord,
} from '../types/bookBridge';
import { SemesterArchiveDialog } from './SemesterArchiveDialog';

interface CommitteeBudgetPanelProps {
  books: BookInputRow[];
  reviews: Record<string, BookReviewResult>;
  decisions: Record<string, CommitteeDecision>;
  settings: BudgetSettings;
  semesterArchives: SemesterArchiveRecord[];
  onChangeSettings: (next: BudgetSettings) => void;
  onSaveSemesterArchive: (semesterLabel: string) => Promise<void>;
  onDeleteSemesterArchive: (id: string) => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'info' | 'warning' | 'error') => void;
}

export function CommitteeBudgetPanel({
  books,
  reviews,
  decisions,
  settings,
  semesterArchives,
  onChangeSettings,
  onSaveSemesterArchive,
  onDeleteSemesterArchive,
  onNotify,
}: CommitteeBudgetPanelProps) {
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [customDiscountMode, setCustomDiscountMode] = useState(
    settings.discountRatePercent !== 0 && settings.discountRatePercent !== 10,
  );
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const dialogTitleId = useId();

  const summary = useMemo(
    () => calculateCommitteeBudget(books, reviews, decisions, settings),
    [books, decisions, reviews, settings],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (reportDialogOpen && !dialog.open) {
      dialog.showModal();
    } else if (!reportDialogOpen && dialog.open) {
      dialog.close();
    }
  }, [reportDialogOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      dialog.returnValue = '';
      setReportDialogOpen(false);
    };
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, []);

  const handleDownloadReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setExporting(true);
    try {
      const output = await buildCommitteeReportHwpx(books, reviews, decisions, settings);
      triggerHwpxBinaryDownload(output);
      onNotify(`도서선정위원회 심의서(${output.filename})를 다운로드했습니다.`, 'success');
      dialogRef.current?.close();
    } catch (err) {
      onNotify(
        `심의서 .hwpx 생성 오류: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    } finally {
      setExporting(false);
    }
  };

  if (books.length === 0) return null;

  return (
    <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-4 shadow-[0_2px_10px_-6px_rgba(31,36,33,0.08)]">
      {/* 상단: 예산 · 정가제 할인 · 심의서 .hwpx 버튼 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                선정 확정 · 예상 실구입액
              </span>
              <p className="font-mono text-sm font-bold text-[var(--color-ink)] tabular-nums">
                {summary.selectedTitleCount}종 · {summary.totalCopyCount}권 ·{' '}
                <span className={summary.isOverBudget ? 'text-[var(--color-rose)]' : 'text-[var(--color-emerald)]'}>
                  {summary.discountedTotal.toLocaleString()}원
                </span>
                <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-muted)]">
                  (정가 {summary.listPriceTotal.toLocaleString()}원)
                </span>
              </p>
            </div>
          </div>

          {/* 목표 예산 입력 */}
          <div className="flex items-center gap-1.5 text-xs">
            <label
              htmlFor="target-budget-input"
              className="inline-flex items-center gap-1 font-semibold text-[var(--color-ink-muted)]"
            >
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              목표 예산
            </label>
            <input
              id="target-budget-input"
              type="number"
              min={0}
              step={10000}
              value={settings.targetBudget}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  targetBudget: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-28 rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-2.5 py-1 text-right font-mono text-xs font-semibold text-[var(--color-ink)] tabular-nums focus:border-[var(--color-emerald)] focus:bg-white"
            />
            <span className="text-[11px] text-[var(--color-ink-muted)]">원</span>
          </div>

          {/* 도서정가제 할인율 조절 (0% / 10% / 직접 입력) */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-ink-muted)]">
              <Percent className="h-3.5 w-3.5" aria-hidden="true" />
              정가제 할인
            </span>
            <div className="inline-flex rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-paper)] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setCustomDiscountMode(false);
                  onChangeSettings({ ...settings, discountRatePercent: 0 });
                }}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                  !customDiscountMode && settings.discountRatePercent === 0
                    ? 'bg-[var(--color-emerald)] text-white'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                0%
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomDiscountMode(false);
                  onChangeSettings({ ...settings, discountRatePercent: 10 });
                }}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                  !customDiscountMode && settings.discountRatePercent === 10
                    ? 'bg-[var(--color-emerald)] text-white'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                10%
              </button>
              <button
                type="button"
                onClick={() => setCustomDiscountMode(true)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                  customDiscountMode
                    ? 'bg-[var(--color-emerald)] text-white'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                직접 입력
              </button>
            </div>
            {customDiscountMode && (
              <div className="inline-flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={0.5}
                  value={settings.discountRatePercent}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      discountRatePercent: clampDiscountRate(Number(e.target.value)),
                    })
                  }
                  aria-label="할인율 직접 입력"
                  className="w-16 rounded-lg border border-[var(--color-line-strong)] bg-white px-2 py-0.5 text-right font-mono text-xs font-semibold text-[var(--color-ink)] tabular-nums focus:border-[var(--color-emerald)]"
                />
                <span className="text-[11px] text-[var(--color-ink-muted)]">%</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={async () => {
              try {
                const name = await downloadEdufineBudgetXlsx(books, reviews, decisions, settings);
                onNotify(`K-에듀파인 산출기초서(${name})를 다운로드했습니다.`, 'success');
              } catch (err) {
                onNotify(
                  `산출기초서 생성 오류: ${err instanceof Error ? err.message : String(err)}`,
                  'error',
                );
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            에듀파인 산출기초서 .xlsx
          </button>

          <button
            type="button"
            onClick={async () => {
              try {
                const out = await buildParentNewsletterHwpx(books, reviews, decisions, settings);
                triggerHwpxBinaryDownload(out);
                onNotify(`학부모 신간 안내 가정통신문(${out.filename})을 다운로드했습니다.`, 'success');
              } catch (err) {
                onNotify(
                  `가정통신문 생성 오류: ${err instanceof Error ? err.message : String(err)}`,
                  'error',
                );
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
          >
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            가정통신문 .hwpx
          </button>

          <button
            type="button"
            onClick={async () => {
              const text = buildParentNoticeText(books, reviews, decisions, settings);
              try {
                await navigator.clipboard.writeText(text);
                onNotify('하이클래스·e알리미용 신간 안내 공지문을 클립보드에 복사했습니다.', 'success');
              } catch {
                onNotify('클립보드 복사에 실패했습니다.', 'warning');
              }
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-2.5 py-2 text-xs font-semibold text-[var(--color-ink-muted)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
            title="하이클래스 · e알리미 · 클래스팅용 학부모 신간 안내문 복사"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            알리미 공지
          </button>

          <button
            type="button"
            onClick={() => setArchiveDialogOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            학기 아카이브
            {semesterArchives.length > 0 && (
              <span className="rounded-full bg-[var(--color-emerald-soft)] px-1.5 font-mono text-[10px] text-[var(--color-emerald)] tabular-nums">
                {semesterArchives.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setReportDialogOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)]"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            심의서 .hwpx
          </button>
        </div>
      </div>

      {/* 예산 집행률 바 */}
      <div className="mt-3 space-y-1.5">
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-linen)]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              summary.isOverBudget ? 'bg-[var(--color-rose)]' : 'bg-[var(--color-emerald)]'
            }`}
            style={{ width: `${Math.min(100, Math.max(0, summary.usageRatioPercent))}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span
            className={`font-semibold tabular-nums ${
              summary.isOverBudget ? 'text-[var(--color-rose)]' : 'text-[var(--color-ink-muted)]'
            }`}
          >
            {summary.isOverBudget
              ? `예산 초과 ${Math.abs(summary.remainingBudget).toLocaleString()}원 (${summary.usageRatioPercent}%) — 부수나 선정 목록을 조정해 주세요.`
              : `집행률 ${summary.usageRatioPercent}% · 잔여 예산 ${summary.remainingBudget.toLocaleString()}원`}
          </span>
          {summary.missingPriceCount > 0 && (
            <span className="text-[var(--color-amber)]">
              정가 미기재 선정 도서 {summary.missingPriceCount}종은 0원으로 계산됨
            </span>
          )}
        </div>
      </div>

      {/* KDC 000~900 주제 균형 분포 스트립 */}
      {summary.kdcBalance.items.length > 0 && (
        <div className="mt-3.5 border-t border-[var(--color-line)] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-ink)]">
              <BarChart3 className="h-3.5 w-3.5 text-[var(--color-emerald)]" aria-hidden="true" />
              선정 도서 KDC 주제별 장서 균형
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {summary.kdcBalance.items.map((item) => (
                <span
                  key={item.meta.code}
                  style={{ backgroundColor: item.meta.bgTint, color: item.meta.color }}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
                >
                  {item.meta.shortLabel} {item.bookCount}종 ({item.ratioPercent}%)
                </span>
              ))}
            </div>
          </div>

          {/* KDC 비율 누적 바 */}
          <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-[var(--color-linen)]">
            {summary.kdcBalance.items.map((item) => (
              <div
                key={item.meta.code}
                title={`${item.meta.shortLabel}: ${item.bookCount}종 (${item.ratioPercent}%)`}
                style={{
                  width: `${item.ratioPercent}%`,
                  backgroundColor: item.meta.color,
                }}
              />
            ))}
          </div>

          {summary.kdcBalance.imbalanceWarning && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-amber)]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {summary.kdcBalance.imbalanceWarning}
            </p>
          )}
        </div>
      )}

      {/* 도서선정위원회 심의서 .hwpx 작성 네이티브 <dialog> */}
      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="w-[min(540px,calc(100vw-2rem))] rounded-2xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] p-0 text-[var(--color-ink)] shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-[var(--color-line)] bg-[var(--color-linen)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 id={dialogTitleId} className="text-base font-bold text-[var(--color-ink)]">
                도서선정위원회 심의서 · 결과보고서 (.hwpx)
              </h1>
              <p className="text-xs text-[var(--color-ink-muted)]">
                선정 {summary.selectedTitleCount}종({summary.totalCopyCount}권) · 실구입{' '}
                {summary.discountedTotal.toLocaleString()}원 자동 반영
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="심의서 창 닫기"
            className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-white hover:text-[var(--color-ink)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleDownloadReport(e)} className="space-y-4 p-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="report-school-name"
                className="block text-xs font-semibold text-[var(--color-ink)]"
              >
                학교(도서관)명
              </label>
              <input
                id="report-school-name"
                type="text"
                autoFocus
                value={settings.schoolName}
                onChange={(e) => onChangeSettings({ ...settings, schoolName: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 py-2 text-xs text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white"
              />
            </div>
            <div>
              <label
                htmlFor="report-meeting-date"
                className="block text-xs font-semibold text-[var(--color-ink)]"
              >
                심의 회의 일자
              </label>
              <input
                id="report-meeting-date"
                type="date"
                value={settings.meetingDate}
                onChange={(e) => onChangeSettings({ ...settings, meetingDate: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 py-2 text-xs text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="report-chair-name"
              className="block text-xs font-semibold text-[var(--color-ink)]"
            >
              위원장 / 담당자 표기
            </label>
            <input
              id="report-chair-name"
              type="text"
              value={settings.committeeChair}
              onChange={(e) => onChangeSettings({ ...settings, committeeChair: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 py-2 text-xs text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="report-criteria"
              className="block text-xs font-semibold text-[var(--color-ink)]"
            >
              도서 선정 심의 기준
            </label>
            <textarea
              id="report-criteria"
              rows={3}
              value={settings.selectionCriteria}
              onChange={(e) =>
                onChangeSettings({ ...settings, selectionCriteria: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 py-2 text-xs leading-relaxed text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--color-line)] pt-4">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-4 py-2 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-linen)]"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exporting ? '생성 중...' : '심의서 .hwpx 다운로드'}
            </button>
          </div>
        </form>
      </dialog>

      <SemesterArchiveDialog
        open={archiveDialogOpen}
        onClose={() => setArchiveDialogOpen(false)}
        archives={semesterArchives}
        schoolName={settings.schoolName}
        currentSelectedCount={summary.selectedTitleCount}
        onSaveArchive={onSaveSemesterArchive}
        onDeleteArchive={onDeleteSemesterArchive}
        onNotify={onNotify}
      />
    </div>
  );
}
