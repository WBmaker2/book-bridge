import { useEffect, useId, useRef, useState } from 'react';
import { BarChart3, BookmarkPlus, Download, Trash2, X } from 'lucide-react';
import { triggerHwpxBinaryDownload } from '../services/hwpx/hwpxPackager';
import { buildAnnualCollectionReportHwpx } from '../services/hwpx/newsletterHwpxBuilder';
import { KDC_CATEGORIES } from '../services/kdc/kdcClassifier';
import type { SemesterArchiveRecord } from '../types/bookBridge';

interface SemesterArchiveDialogProps {
  open: boolean;
  onClose: () => void;
  archives: SemesterArchiveRecord[];
  schoolName: string;
  currentSelectedCount: number;
  onSaveArchive: (semesterLabel: string) => Promise<void>;
  onDeleteArchive: (id: string) => Promise<void>;
  onNotify: (msg: string, kind?: 'success' | 'info' | 'warning' | 'error') => void;
}

export function SemesterArchiveDialog({
  open,
  onClose,
  archives,
  schoolName,
  currentSelectedCount,
  onSaveArchive,
  onDeleteArchive,
  onNotify,
}: SemesterArchiveDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const year = new Date().getFullYear();
  const defaultTerm = new Date().getMonth() < 7 ? `${year}-1학기` : `${year}-2학기`;
  const [semesterLabel, setSemesterLabel] = useState(defaultTerm);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  const totalTitles = archives.reduce((s, a) => s + a.selectedTitleCount, 0);
  const totalCopies = archives.reduce((s, a) => s + a.totalCopyCount, 0);
  const totalSpent = archives.reduce((s, a) => s + a.discountedTotal, 0);

  const kdcTotals = KDC_CATEGORIES.map((cat) => {
    const count = archives.reduce((s, a) => s + (a.kdcCounts[cat.code] ?? 0), 0);
    return {
      cat,
      count,
      pct: totalTitles > 0 ? Math.round((count / totalTitles) * 100) : 0,
    };
  }).filter((item) => item.count > 0);

  const handleDownloadAnnualReport = async () => {
    if (archives.length === 0) return;
    setExporting(true);
    try {
      const out = await buildAnnualCollectionReportHwpx(archives, schoolName);
      triggerHwpxBinaryDownload(out);
      onNotify(`누적 장서 개발 분석 보고서(${out.filename})를 다운로드했습니다.`, 'success');
    } catch (err) {
      onNotify(
        `보고서 생성 오류: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="w-[min(680px,calc(100vw-2rem))] rounded-2xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] p-0 text-[var(--color-ink)] shadow-2xl"
    >
      <div className="flex items-start justify-between border-b border-[var(--color-line)] bg-[var(--color-linen)] px-6 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 id={titleId} className="text-base font-bold text-[var(--color-ink)]">
              학기 누적 장서 개발 아카이브 · 연간 리포트
            </h1>
            <p className="text-xs text-[var(--color-ink-muted)]">
              1·2학기 구입 이력을 누적 저장하고 KDC 주제 분포 추이 보고서(.hwpx)를 출력합니다.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="학기 아카이브 닫기"
          className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-white hover:text-[var(--color-ink)]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-5 p-6">
        {/* 현재 선정 내역 학기 아카이브 저장 바 */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onSaveArchive(semesterLabel);
          }}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3.5"
        >
          <label htmlFor="semester-label-input" className="text-xs font-bold text-[var(--color-ink)]">
            현재 선정 내역({currentSelectedCount}종) 기록:
          </label>
          <input
            id="semester-label-input"
            type="text"
            value={semesterLabel}
            onChange={(e) => setSemesterLabel(e.target.value)}
            placeholder="예: 2026-1학기"
            className="w-36 rounded-lg border border-[var(--color-line-strong)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] focus:border-[var(--color-emerald)]"
          />
          <button
            type="submit"
            disabled={currentSelectedCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-emerald)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)] disabled:opacity-45"
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            이 학기 이력으로 저장
          </button>
        </form>

        {/* 누적 통계 요약 */}
        {archives.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--color-line-strong)] px-6 py-10 text-center text-xs text-[var(--color-ink-muted)]">
            아직 저장된 학기 장서 개발 이력이 없습니다. 위에서 학기명을 입력하고 현재 선정 결과를 기록해 보세요.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3">
                <span className="text-[11px] font-semibold text-[var(--color-ink-muted)]">
                  누적 기록 학기
                </span>
                <p className="mt-1 font-mono text-lg font-bold text-[var(--color-ink)] tabular-nums">
                  {archives.length}학기
                </p>
              </div>
              <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3">
                <span className="text-[11px] font-semibold text-[var(--color-ink-muted)]">
                  누적 구입 규모
                </span>
                <p className="mt-1 font-mono text-lg font-bold text-[var(--color-emerald)] tabular-nums">
                  {totalTitles}종 · {totalCopies}권
                </p>
              </div>
              <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3">
                <span className="text-[11px] font-semibold text-[var(--color-ink-muted)]">
                  누적 실구입액
                </span>
                <p className="mt-1 font-mono text-lg font-bold text-[var(--color-ink)] tabular-nums">
                  {totalSpent.toLocaleString()}원
                </p>
              </div>
            </div>

            {/* 누적 KDC 주제 비율 바 */}
            {kdcTotals.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3.5">
                <p className="text-xs font-bold text-[var(--color-ink)]">
                  누적 KDC 000~900 장서 개발 분포
                </p>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--color-linen)]">
                  {kdcTotals.map((item) => (
                    <div
                      key={item.cat.code}
                      style={{ width: `${item.pct}%`, backgroundColor: item.cat.color }}
                      title={`${item.cat.shortLabel} ${item.count}종 (${item.pct}%)`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {kdcTotals.map((item) => (
                    <span
                      key={item.cat.code}
                      style={{ backgroundColor: item.cat.bgTint, color: item.cat.color }}
                      className="rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
                    >
                      {item.cat.shortLabel} {item.count}종 ({item.pct}%)
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 학기 목록 */}
            <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {archives.map((rec) => (
                <li
                  key={rec.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-line)] bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[var(--color-emerald-soft)] px-2 py-0.5 font-bold text-[var(--color-emerald)]">
                        {rec.semesterLabel}
                      </span>
                      <span className="font-mono font-bold text-[var(--color-ink)] tabular-nums">
                        {rec.selectedTitleCount}종 · {rec.totalCopyCount}권 ·{' '}
                        {rec.discountedTotal.toLocaleString()}원
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-[var(--color-ink-muted)]">
                      주요 도서: {rec.sampleTitles.join(', ') || '-'}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`${rec.semesterLabel} 기록 삭제`}
                    onClick={() => void onDeleteArchive(rec.id)}
                    className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-rose-soft)] hover:text-[var(--color-rose)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-[var(--color-line)] pt-4">
          <button
            type="button"
            disabled={archives.length === 0 || exporting}
            onClick={() => void handleDownloadAnnualReport()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)] disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {exporting ? '보고서 생성 중...' : '연간 장서 개발 분석 보고서 .hwpx'}
          </button>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-xl border border-[var(--color-line-strong)] bg-white px-4 py-2 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-linen)]"
          >
            닫기
          </button>
        </div>
      </div>
    </dialog>
  );
}
