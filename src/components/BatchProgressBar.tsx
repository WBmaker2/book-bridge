import { AlertCircle, Pause, Play, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import type { BatchProgressState } from '../types/bookBridge';

interface BatchProgressBarProps {
  uniqueCount: number;
  reviewedCount: number;
  batchSize: number;
  progress: BatchProgressState;
  hasApiKey: boolean;
  onStart: () => void;
  onPause: () => void;
  onOpenApiKeyModal: () => void;
}

export function BatchProgressBar({
  uniqueCount,
  reviewedCount,
  batchSize,
  progress,
  hasApiKey,
  onStart,
  onPause,
  onOpenApiKeyModal,
}: BatchProgressBarProps) {
  if (uniqueCount === 0) return null;

  const remainingCount = Math.max(0, uniqueCount - reviewedCount);
  const estimatedBatches = Math.ceil((remainingCount || uniqueCount) / Math.max(1, batchSize));
  const percent =
    progress.status === 'RUNNING' && progress.totalBooks > 0
      ? Math.round((progress.completedBooks / progress.totalBooks) * 100)
      : Math.round((reviewedCount / uniqueCount) * 100);

  const isRunning = progress.status === 'RUNNING';

  return (
    <section
      aria-label="배치 검증 진행 상태"
      className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] px-5 py-4 shadow-[0_2px_12px_-6px_rgba(31,36,33,0.08)]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Search className="h-4 w-4 text-[var(--color-emerald)]" aria-hidden="true" />
            <span className="text-sm font-bold text-[var(--color-ink)]">
              Stage 1 · 신간 도서 배치 검증 & 교과 매칭
            </span>
            <span className="rounded-full bg-[var(--color-linen)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--color-ink-muted)] tabular-nums">
              {reviewedCount} / {uniqueCount}권 완료 ({percent}%)
            </span>
            {progress.cachedHits > 0 && (
              <span className="rounded-full bg-[var(--color-emerald-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-emerald)] tabular-nums">
                캐시 적중 {progress.cachedHits}권 절약
              </span>
            )}
            {progress.rateLimitFallbackActive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-amber-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-amber)]">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                429 순차 폴백 활성
              </span>
            )}
          </div>

          <p className="text-xs text-[var(--color-ink-muted)]">
            {isRunning
              ? progress.currentBatchLabel
              : remainingCount > 0
                ? `미검토 신규 도서 ${remainingCount}권을 ${batchSize}권 단위 약 ${estimatedBatches}회 배치로 검증합니다. (이미 검증된 ISBN은 로컬 캐시로 무료 처리)`
                : progress.currentBatchLabel || '모든 신규 도서 검증이 완료되었습니다.'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!hasApiKey && (
            <button
              type="button"
              onClick={onOpenApiKeyModal}
              className="rounded-xl border border-[var(--color-amber)]/40 bg-[var(--color-amber-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--color-amber)] transition hover:bg-amber-200/70"
            >
              API 키 연결 필요
            </button>
          )}

          {isRunning ? (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-4 py-2 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-linen)]"
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              일시 중지
            </button>
          ) : (
            <button
              type="button"
              onClick={onStart}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)]"
            >
              {reviewedCount > 0 && remainingCount === 0 ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  전체 재검증 실행
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  {reviewedCount > 0
                    ? `남은 ${remainingCount}권 이어서 검증`
                    : `Google Search 배치 검증 시작 (${estimatedBatches}배치)`}
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* 진행 바 */}
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--color-linen)]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            progress.status === 'ERROR'
              ? 'bg-[var(--color-rose)]'
              : 'bg-[var(--color-emerald)]'
          }`}
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        />
      </div>

      {progress.status === 'ERROR' && progress.errorMessage && (
        <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-red-200 bg-[var(--color-rose-soft)] px-3 py-2 text-xs text-[var(--color-rose)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{progress.errorMessage}</span>
        </div>
      )}
    </section>
  );
}
