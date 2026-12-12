import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Grid3x3,
  HelpCircle,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  countCompletedBingoLines,
  type StudentPlayPayload,
} from '../services/share/studentShareCodec';

interface StudentPlayViewProps {
  payload: StudentPlayPayload;
  onExitToTeacherMode: () => void;
}

export function StudentPlayView({ payload, onExitToTeacherMode }: StudentPlayViewProps) {
  const [mode, setMode] = useState<'QUIZ' | 'BINGO'>('QUIZ');

  // 퀴즈 상태
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submittedQuiz, setSubmittedQuiz] = useState(false);

  // 빙고 상태 (도서별 기기 로컬 저장)
  const bingoStorageKey = `book_bridge_bingo_${payload.bookTitle}_${payload.bingoBoard.size}`;
  const [checkedCells, setCheckedCells] = useState<Set<number>>(() => {
    try {
      const saved = localStorage.getItem(bingoStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as number[];
        return new Set(parsed);
      }
    } catch {
      // ignore
    }
    return new Set();
  });

  useEffect(() => {
    try {
      localStorage.setItem(bingoStorageKey, JSON.stringify(Array.from(checkedCells)));
    } catch {
      // ignore
    }
  }, [bingoStorageKey, checkedCells]);

  const toggleBingoCell = (idx: number) => {
    setCheckedCells((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const bingoLines = useMemo(
    () => countCompletedBingoLines(payload.bingoBoard.size, checkedCells),
    [checkedCells, payload.bingoBoard.size],
  );

  const quizScore = useMemo(() => {
    let correct = 0;
    payload.quizItems.forEach((item, idx) => {
      const picked = (answers[idx] ?? '').trim();
      const target = item.answer.trim();
      if (picked && (picked === target || target.startsWith(picked) || picked.startsWith(target))) {
        correct += 1;
      }
    });
    return correct;
  }, [answers, payload.quizItems]);

  const answeredCount = Object.keys(answers).length;
  const totalQuiz = payload.quizItems.length;

  return (
    <div className="min-h-screen bg-[var(--color-paper)] text-[var(--color-ink)]">
      <header className="sticky top-0 z-20 border-b border-[var(--color-line)] bg-[var(--color-ivory)]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-emerald)] text-white">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[var(--color-emerald)]">
                BookBridge 학생 독서 놀이터 · {payload.targetGrade}
              </p>
              <h1 className="truncate font-serif text-base font-bold text-[var(--color-ink)]">
                『{payload.bookTitle}』
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitToTeacherMode}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--color-line-strong)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink-muted)] hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            교사용 화면
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        {/* 활동 모드 전환 */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-1.5 shadow-xs">
          <button
            type="button"
            onClick={() => setMode('QUIZ')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
              mode === 'QUIZ'
                ? 'bg-[var(--color-emerald)] text-white shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-paper)]'
            }`}
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            독서 골든벨 퀴즈 ({totalQuiz})
          </button>
          <button
            type="button"
            onClick={() => setMode('BINGO')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
              mode === 'BINGO'
                ? 'bg-[var(--color-emerald)] text-white shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-paper)]'
            }`}
          >
            <Grid3x3 className="h-4 w-4" aria-hidden="true" />
            디지털 독서 빙고 ({bingoLines}줄)
          </button>
        </div>

        {mode === 'QUIZ' ? (
          <section className="space-y-4">
            {submittedQuiz && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-[var(--color-emerald-soft)] p-5">
                <div className="flex items-center gap-3">
                  <Award className="h-9 w-9 text-[var(--color-emerald)]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-[var(--color-emerald)]">
                      퀴즈 채점 완료!
                    </p>
                    <p className="font-mono text-xl font-bold text-[var(--color-ink)] tabular-nums">
                      {totalQuiz}문제 중 {quizScore}문제 정답 (
                      {Math.round((quizScore / Math.max(1, totalQuiz)) * 100)}점)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAnswers({});
                    setSubmittedQuiz(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-emerald-dark)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  다시 도전하기
                </button>
              </div>
            )}

            <ol className="space-y-4">
              {payload.quizItems.map((item, idx) => {
                const options =
                  item.type === 'OX'
                    ? ['O', 'X']
                    : item.options && item.options.length > 0
                      ? item.options
                      : ['O', 'X'];
                const picked = answers[idx];
                const isCorrect =
                  submittedQuiz &&
                  Boolean(picked) &&
                  (picked.trim() === item.answer.trim() ||
                    item.answer.trim().startsWith(picked.trim()) ||
                    picked.trim().startsWith(item.answer.trim()));

                return (
                  <li
                    key={idx}
                    className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-5 shadow-xs"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 shrink-0 rounded-lg bg-[var(--color-emerald-soft)] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--color-emerald)]">
                        Q{idx + 1}
                      </span>
                      <p className="text-sm font-bold leading-relaxed text-[var(--color-ink)]">
                        {item.question}
                      </p>
                    </div>

                    <div
                      className={`mt-3.5 grid gap-2 ${
                        item.type === 'OX' ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'
                      }`}
                    >
                      {options.map((opt) => {
                        const selected = picked === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={submittedQuiz}
                            onClick={() => setAnswers((prev) => ({ ...prev, [idx]: opt }))}
                            className={`rounded-xl border-2 px-4 py-3 text-left text-sm font-semibold transition ${
                              selected
                                ? 'border-[var(--color-emerald)] bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]'
                                : 'border-[var(--color-line)] bg-[var(--color-paper)] text-[var(--color-ink)] hover:border-[var(--color-emerald)]/60'
                            } ${item.type === 'OX' ? 'text-center font-mono text-lg' : ''}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>

                    {submittedQuiz && (
                      <div
                        className={`mt-3.5 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
                          isCorrect
                            ? 'bg-emerald-50 text-emerald-900'
                            : 'bg-[var(--color-rose-soft)] text-[var(--color-rose)]'
                        }`}
                      >
                        {isCorrect ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                        <div>
                          <p className="font-bold">
                            {isCorrect ? '정답입니다!' : `아쉬워요! 정답: ${item.answer}`}
                          </p>
                          {item.explanation && <p className="mt-0.5 opacity-90">{item.explanation}</p>}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>

            {!submittedQuiz && (
              <div className="flex items-center justify-between rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-4">
                <span className="font-mono text-xs font-semibold text-[var(--color-ink-muted)] tabular-nums">
                  응답 완료: {answeredCount} / {totalQuiz}문항
                </span>
                <button
                  type="button"
                  disabled={answeredCount === 0}
                  onClick={() => setSubmittedQuiz(true)}
                  className="rounded-xl bg-[var(--color-emerald)] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--color-emerald-dark)] disabled:opacity-45"
                >
                  정답 확인하기
                </button>
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-4">
              <div>
                <h2 className="font-serif text-base font-bold text-[var(--color-ink)]">
                  {payload.bingoBoard.title}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                  {payload.bingoBoard.instruction}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-emerald-soft)] px-3.5 py-1.5 font-mono text-xs font-bold text-[var(--color-emerald)] tabular-nums">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  완성 빙고 {bingoLines}줄 · {checkedCells.size}/{payload.bingoBoard.cells.length}칸
                </span>
                {checkedCells.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setCheckedCells(new Set())}
                    className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-ink-muted)] hover:bg-[var(--color-linen)]"
                  >
                    초기화
                  </button>
                )}
              </div>
            </div>

            <div
              className={`grid gap-2.5 ${
                payload.bingoBoard.size === 3 ? 'grid-cols-3' : 'grid-cols-4'
              }`}
            >
              {payload.bingoBoard.cells.map((cell, idx) => {
                const done = checkedCells.has(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleBingoCell(idx)}
                    aria-pressed={done}
                    className={`flex min-h-[116px] flex-col items-center justify-between rounded-2xl border-2 p-3 text-center transition ${
                      done
                        ? 'border-[var(--color-emerald)] bg-[var(--color-emerald)] text-white shadow-sm'
                        : 'border-[var(--color-line-strong)] bg-[var(--color-ivory)] text-[var(--color-ink)] hover:border-[var(--color-emerald)]'
                    }`}
                  >
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        done ? 'text-white/80' : 'text-[var(--color-emerald)]'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-bold leading-snug sm:text-sm">{cell}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                        done ? 'text-white' : 'text-[var(--color-ink-muted)]'
                      }`}
                    >
                      {done ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          완료!
                        </>
                      ) : (
                        '눌러서 체크'
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
