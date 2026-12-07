import { useEffect, useId, useRef, useState } from 'react';
import { Database, ExternalLink, Eye, EyeOff, KeyRound, ShieldCheck, Trash2, X } from 'lucide-react';

interface ApiKeyDialogProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  cacheCount: number;
  sessionSearchCalls: number;
  onClearCache: () => Promise<void>;
}

export function ApiKeyDialog({
  open,
  onClose,
  apiKey,
  onSaveApiKey,
  cacheCount,
  sessionSearchCalls,
  onClearCache,
}: ApiKeyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    setDraftKey(apiKey);
  }, [apiKey, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for closedby="any" (press & release outside backdrop)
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
    onSaveApiKey(draftKey);
    dialogRef.current?.close();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="w-[min(520px,calc(100vw-2rem))] rounded-2xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] p-0 text-[var(--color-ink)] shadow-2xl"
    >
      <div className="flex items-start justify-between border-b border-[var(--color-line)] bg-[var(--color-linen)] px-6 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 id={titleId} className="text-base font-bold text-[var(--color-ink)]">
              Google AI Studio API 키 설정 (BYOK)
            </h1>
            <p className="text-xs text-[var(--color-ink-muted)]">
              gemini-3.5-flash-lite · Google Search Grounding 무료 한도 보호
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

      <form onSubmit={handleSubmit} className="space-y-5 p-6">
        <div className="space-y-2">
          <label htmlFor="gemini-api-key-input" className="block text-sm font-semibold text-[var(--color-ink)]">
            Gemini API Key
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
              키는 현재 브라우저(localStorage)에만 보관되며 외부 서버로 전송되지 않습니다.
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

        <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
              <Database className="h-4 w-4 text-[var(--color-emerald)]" aria-hidden="true" />
              IndexedDB 도서 검증 캐시
            </div>
            <span className="rounded-full bg-[var(--color-emerald-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--color-emerald)] tabular-nums">
              캐시 {cacheCount}권 · 이번 세션 Search {sessionSearchCalls}회
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)]">
            10~15권 배치 검증이 끝난 도서는 ISBN·제목 기준으로 로컬 캐시에 저장되어, 다음 학기 목록에 다시 올라와도 Google Search 무료 한도(월 5,000건)를 소비하지 않습니다.
          </p>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => void onClearCache()}
              disabled={cacheCount === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-muted)] transition hover:border-[var(--color-rose)] hover:text-[var(--color-rose)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              도서 검증 캐시 비우기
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
              키가 없어도 샘플 데이터로 즉시 체험할 수 있습니다.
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
