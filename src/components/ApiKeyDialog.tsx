import { useEffect, useId, useRef, useState } from 'react';
import {
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Library,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { loadPublicPcMode } from '../services/storage/apiKeyStorage';

interface ApiKeyDialogProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveApiKey: (key: string, publicPc?: boolean) => void;
  data4LibraryKey: string;
  onSaveData4LibraryKey: (key: string) => void;
  cacheCount: number;
  sessionSearchCalls: number;
  onClearCache: () => Promise<void>;
  onExportSessionJson: () => void;
  onImportSessionJson: (file: File) => Promise<void>;
}

export function ApiKeyDialog({
  open,
  onClose,
  apiKey,
  onSaveApiKey,
  data4LibraryKey,
  onSaveData4LibraryKey,
  cacheCount,
  sessionSearchCalls,
  onClearCache,
  onExportSessionJson,
  onImportSessionJson,
}: ApiKeyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const [draftKey, setDraftKey] = useState(apiKey);
  const [publicPc, setPublicPc] = useState(loadPublicPcMode);
  const [draftD4lKey, setDraftD4lKey] = useState(data4LibraryKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    setDraftKey(apiKey);
    setPublicPc(loadPublicPcMode());
    setDraftD4lKey(data4LibraryKey);
  }, [apiKey, data4LibraryKey, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      return () => {
        dialog.removeEventListener('close', handleClose);
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
    };
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(draftKey, publicPc);
    if (draftD4lKey !== data4LibraryKey) {
      onSaveData4LibraryKey(draftD4lKey);
    }
    dialogRef.current?.close();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="w-[min(560px,calc(100vw-2rem))] rounded-2xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] p-0 text-[var(--color-ink)] shadow-2xl"
    >
      <div className="flex items-start justify-between border-b border-[var(--color-line)] bg-[var(--color-linen)] px-6 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 id={titleId} className="text-base font-bold text-[var(--color-ink)]">
              API 키 · 공공 서지 · 학교 세션 설정
            </h1>
            <p className="text-xs text-[var(--color-ink-muted)]">
              gemini-3.5-flash-lite BYOK · 도서관 정보나루 하이브리드 · JSON 협업 공유
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="설정 창 닫기"
          className="rounded-lg p-1.5 text-[var(--color-ink-muted)] transition hover:bg-[var(--color-ivory)] hover:text-[var(--color-ink)]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-6">
        {/* Gemini API Key */}
        <div className="space-y-2">
          <label htmlFor="gemini-api-key-input" className="block text-sm font-semibold text-[var(--color-ink)]">
            Google AI Studio API Key (필수: 실시간 AI 검증)
          </label>
          <div className="relative">
            <input
              id="gemini-api-key-input"
              type={showKey ? 'text' : 'password'}
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="AIzaSy..."
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] py-2.5 pl-3.5 pr-11 font-mono text-sm text-[var(--color-ink)] placeholder:text-[#8E9690] focus:border-[var(--color-emerald)] focus:bg-[var(--color-ivory)]"
            />
            <button
              type="button"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? 'API 키 숨기기' : 'API 키 표시'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-linen)]"
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-emerald)]" aria-hidden="true" />
              키는 현재 브라우저에만 보관됩니다.
            </span>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[var(--color-emerald)] underline decoration-[var(--color-emerald)]/40 underline-offset-4 hover:decoration-[var(--color-emerald)]"
            >
              무료 키 발급받기
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3">
          <input
            type="checkbox"
            checked={publicPc}
            onChange={(e) => setPublicPc(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-emerald)]"
          />
          <span className="text-xs">
            <strong className="text-[var(--color-ink)]">공용 PC (창을 닫으면 Gemini API 키 자동 삭제)</strong>
            <span className="mt-0.5 block text-[11px] text-[var(--color-ink-muted)]">
              체크하지 않으면 이 브라우저에 키를 계속 기억합니다.
            </span>
          </span>
        </label>

        {/* 도서관 정보나루 공공 서지 API Key (선택) */}
        <div className="space-y-1.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="d4l-api-key-input"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-ink)]"
            >
              <Library className="h-3.5 w-3.5 text-[var(--color-emerald)]" aria-hidden="true" />
              도서관 정보나루(data4library.kr) 인증키 (선택)
            </label>
            <a
              href="https://www.data4library.kr/apiUtilization"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-emerald)] hover:underline"
            >
              무료 신청
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
          <input
            id="d4l-api-key-input"
            type="password"
            value={draftD4lKey}
            onChange={(e) => setDraftD4lKey(e.target.value)}
            placeholder="미입력 시 공개 ISBN 서지(Google Books) 자동 폴백"
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-lg border border-[var(--color-line-strong)] bg-white px-3 py-2 font-mono text-xs text-[var(--color-ink)] placeholder:text-[#8E9690] focus:border-[var(--color-emerald)]"
          />
          <p className="text-[11px] text-[var(--color-ink-muted)]">
            ISBN 보유 신간에 대해 실제 공공 도서관 KDC 청구기호·책 표지 URL을 사전 보강해 Search 정확도를 높입니다.
          </p>
        </div>

        {/* 학교 프로필 · 작업 세션 JSON 내보내기 / 불러오기 */}
        <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[var(--color-ink)]">
                학교 프로필 · 검토 세션 파일 공유 (.json)
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--color-ink-muted)]">
                학교 설정·검토 결과·선정 메모·활동지를 파일로 백업하거나 동료 교사와 공유합니다.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onExportSessionJson}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-line-strong)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                JSON 저장
              </button>
              <input
                ref={jsonInputRef}
                type="file"
                accept=".json"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void onImportSessionJson(file);
                    dialogRef.current?.close();
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-line-strong)] bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                불러오기
              </button>
            </div>
          </div>
        </div>

        {/* IndexedDB 캐시 */}
        <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-ink)]">
              <Database className="h-4 w-4 text-[var(--color-emerald)]" aria-hidden="true" />
              IndexedDB 도서 검증 캐시
            </div>
            <span className="rounded-full bg-[var(--color-emerald-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-emerald)] tabular-nums">
              캐시 {cacheCount}권 · 세션 Search {sessionSearchCalls}회
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-[11px] text-[var(--color-ink-muted)]">
              검증된 ISBN은 재검색을 건너뛰어 무료 Search 한도(월 5,000건)를 절약합니다.
            </p>
            <button
              type="button"
              onClick={() => void onClearCache()}
              disabled={cacheCount === 0}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--color-line-strong)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--color-ink-muted)] hover:border-[var(--color-rose)] hover:text-[var(--color-rose)] disabled:opacity-45"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              캐시 비우기
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--color-line)] pt-4">
          {apiKey ? (
            <button
              type="button"
              onClick={() => {
                onSaveApiKey('');
                setDraftKey('');
              }}
              className="rounded-lg px-3 py-2 text-xs font-medium text-[var(--color-rose)] hover:bg-[var(--color-rose-soft)]"
            >
              저장된 키 삭제
            </button>
          ) : (
            <span className="text-xs text-[var(--color-ink-muted)]">
              키가 없어도 샘플 데이터로 즉시 체험 가능합니다.
            </span>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-4 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-linen)]"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[var(--color-emerald)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--color-emerald-dark)]"
            >
              저장하기
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
