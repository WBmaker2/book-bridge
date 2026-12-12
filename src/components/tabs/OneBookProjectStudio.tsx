import { useEffect, useId, useRef, useState } from 'react';
import {
  BookOpenCheck,
  CalendarRange,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Grid3x3,
  HelpCircle,
  Loader2,
  Printer,
  QrCode,
  Wand2,
  X,
} from 'lucide-react';
import {
  buildOneBookUnitQuizHwpx,
  buildReadingBingoHwpx,
} from '../../services/hwpx/oneBookHwpxBuilder';
import { triggerHwpxBinaryDownload } from '../../services/hwpx/hwpxPackager';
import { generateQrSvgString } from '../../services/qr/qrCodeGenerator';
import { buildStudentPlayShareUrl } from '../../services/share/studentShareCodec';
import type {
  BookInputRow,
  BookReviewResult,
  OneBookPackage,
  TargetGradeGroup,
} from '../../types/bookBridge';

interface OneBookProjectStudioProps {
  book: BookInputRow;
  review: BookReviewResult | undefined;
  pkg: OneBookPackage | undefined;
  targetGrade: TargetGradeGroup;
  isGenerating: boolean;
  hasApiKey: boolean;
  onGenerate: (
    bookId: string,
    targetGrade: TargetGradeGroup,
    sessionCount: 4 | 6,
    bingoSize: 3 | 4,
    forceOffline?: boolean,
  ) => Promise<OneBookPackage | null>;
  onUpdatePackage: (
    bookId: string,
    updater: (prev: OneBookPackage) => OneBookPackage,
  ) => void;
  onNotify: (msg: string, kind?: 'success' | 'info' | 'warning' | 'error') => void;
}

type SubView = 'SESSIONS' | 'QUIZ' | 'BINGO';

export function OneBookProjectStudio({
  book,
  review,
  pkg,
  targetGrade,
  isGenerating,
  hasApiKey,
  onGenerate,
  onUpdatePackage,
  onNotify,
}: OneBookProjectStudioProps) {
  const [sessionCount, setSessionCount] = useState<4 | 6>(pkg?.sessionCount ?? 4);
  const [bingoSize, setBingoSize] = useState<3 | 4>(pkg?.bingoBoard.size ?? 3);
  const [subView, setSubView] = useState<SubView>('SESSIONS');
  const [showQuizAnswers, setShowQuizAnswers] = useState(true);
  const [exporting, setExporting] = useState<'UNIT' | 'BINGO' | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareQrSvg, setShareQrSvg] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const shareDialogRef = useRef<HTMLDialogElement | null>(null);
  const shareTitleId = useId();

  useEffect(() => {
    const dialog = shareDialogRef.current;
    if (!dialog) return;
    if (shareOpen && !dialog.open) dialog.showModal();
    else if (!shareOpen && dialog.open) dialog.close();
  }, [shareOpen]);

  useEffect(() => {
    const dialog = shareDialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      dialog.returnValue = '';
      setShareOpen(false);
    };
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, []);

  const handleOpenStudentShare = async () => {
    if (!pkg) return;
    try {
      const url = await buildStudentPlayShareUrl(book, pkg);
      const svg = await generateQrSvgString(url, '#1B5E4B');
      setShareUrl(url);
      setShareQrSvg(svg);
      setCopiedShare(false);
      setShareOpen(true);
    } catch (err) {
      onNotify(
        `학생 공유 QR 생성 오류: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    }
  };

  const handleDownloadUnitQuiz = async () => {
    if (!pkg) return;
    setExporting('UNIT');
    try {
      const out = await buildOneBookUnitQuizHwpx(book, review, pkg);
      triggerHwpxBinaryDownload(out);
      onNotify(`온책읽기 수업안·퀴즈(${out.filename})를 다운로드했습니다.`, 'success');
    } catch (err) {
      onNotify(
        `온책읽기 .hwpx 생성 오류: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    } finally {
      setExporting(null);
    }
  };

  const handleDownloadBingo = async () => {
    if (!pkg) return;
    setExporting('BINGO');
    try {
      const out = await buildReadingBingoHwpx(book, pkg);
      triggerHwpxBinaryDownload(out);
      onNotify(`독서 빙고판(${out.filename})을 다운로드했습니다.`, 'success');
    } catch (err) {
      onNotify(
        `빙고판 .hwpx 생성 오류: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* 생성 옵션 & 출력 툴바 */}
      <div className="no-print rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                온책읽기 수업 차시
              </span>
              <div className="mt-1 inline-flex rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] p-0.5">
                {([4, 6] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setSessionCount(cnt)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      sessionCount === cnt
                        ? 'bg-[var(--color-emerald)] text-white'
                        : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {cnt}차시
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                독서 빙고판 크기
              </span>
              <div className="mt-1 inline-flex rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] p-0.5">
                {([3, 4] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setBingoSize(sz)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      bingoSize === sz
                        ? 'bg-[var(--color-emerald)] text-white'
                        : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {sz}×{sz} 빙고 ({sz * sz}칸)
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void onGenerate(book.id, targetGrade, sessionCount, bingoSize, false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)] disabled:opacity-50"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {hasApiKey
              ? pkg
                ? 'Gemini로 다시 설계'
                : '온책읽기 · 퀴즈 · 빙고 생성'
              : '체험용 온책읽기 패키지 생성'}
          </button>
        </div>

        {pkg && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-line)] pt-3.5">
            <div className="inline-flex rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-0.5">
              <button
                type="button"
                onClick={() => setSubView('SESSIONS')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subView === 'SESSIONS'
                    ? 'bg-[var(--color-ivory)] text-[var(--color-emerald)] shadow-xs'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                {pkg.sessionCount}차시 수업 계획표
              </button>
              <button
                type="button"
                onClick={() => setSubView('QUIZ')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subView === 'QUIZ'
                    ? 'bg-[var(--color-ivory)] text-[var(--color-emerald)] shadow-xs'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                골든벨 퀴즈 ({pkg.quizItems.length})
              </button>
              <button
                type="button"
                onClick={() => setSubView('BINGO')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subView === 'BINGO'
                    ? 'bg-[var(--color-ivory)] text-[var(--color-emerald)] shadow-xs'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                <Grid3x3 className="h-3.5 w-3.5" aria-hidden="true" />
                독서 빙고판 ({pkg.bingoBoard.size}×{pkg.bingoBoard.size})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleOpenStudentShare()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)]"
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                학생 QR 퀴즈·빙고 공유
              </button>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleDownloadUnitQuiz()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-emerald)] bg-[var(--color-emerald-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-emerald)] transition hover:bg-[#D7EBE2]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                차시안·퀴즈 .hwpx
              </button>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleDownloadBingo()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                빙고판 .hwpx
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-linen)]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                A4 인쇄 / PDF
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 미생성 안내 */}
      {!pkg ? (
        <div className="no-print flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-6 py-16 text-center">
          <BookOpenCheck className="h-10 w-10 text-[var(--color-emerald)]" aria-hidden="true" />
          <h3 className="mt-3 font-serif text-lg font-bold text-[var(--color-ink)]">
            『{book.title}』 한 학기 한 권 읽기(온책읽기) 수업 패키지
          </h3>
          <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-[var(--color-ink-muted)]">
            4~6차시 읽기 전·중·후·나눔 수업 계획표, 학급 독서 골든벨 OX·객관식 퀴즈(정답/해설 포함), 그리고 바로 인쇄해 쓰는 3×3/4×4 독서 빙고판을 한 번에 생성합니다.
          </p>
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void onGenerate(book.id, targetGrade, sessionCount, bingoSize, false)}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)]"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Wand2 className="h-4 w-4" aria-hidden="true" />
            )}
            {hasApiKey
              ? 'Gemini 3.5 Flash-Lite로 온책읽기 패키지 생성'
              : '체험용 온책읽기 · 퀴즈 · 빙고 즉시 생성'}
          </button>
        </div>
      ) : (
        /* A4 편집 & 인쇄 캔버스 */
        <div className="print-only-container flex justify-center">
          <div className="a4-worksheet-sheet rounded-2xl p-7 sm:p-10">
            {subView === 'SESSIONS' && (
              <div className="space-y-6">
                <div className="border-b-2 border-[var(--color-emerald)] pb-4 text-center">
                  <input
                    type="text"
                    value={pkg.unitTitle}
                    onChange={(e) =>
                      onUpdatePackage(book.id, (prev) => ({ ...prev, unitTitle: e.target.value }))
                    }
                    aria-label="온책읽기 단원명"
                    className="w-full bg-transparent text-center font-serif text-xl font-bold text-[var(--color-emerald)] focus:bg-[var(--color-paper)]"
                  />
                  <p className="mt-1.5 text-xs text-[var(--color-ink-muted)]">
                    도서: 『{book.title}』 ({book.author || '저자 미상'} · {book.publisher || '출판사'}) | 대상: {pkg.targetGrade} | 총 {pkg.sessionCount}차시
                  </p>
                </div>

                <div className="rounded-xl border border-[#D6D0C4] bg-[#FAF8F3] p-4">
                  <textarea
                    rows={2}
                    value={pkg.overview}
                    onChange={(e) =>
                      onUpdatePackage(book.id, (prev) => ({ ...prev, overview: e.target.value }))
                    }
                    aria-label="수업 설계 개요"
                    className="w-full bg-transparent text-xs leading-relaxed text-[var(--color-ink)] focus:bg-white"
                  />
                </div>

                <table className="w-full border-collapse border border-[#CBD5E1] text-xs">
                  <thead>
                    <tr className="bg-[#EEF4F1] text-[var(--color-emerald)]">
                      <th className="w-16 border border-[#CBD5E1] px-2 py-2.5 text-center font-bold">차시</th>
                      <th className="w-20 border border-[#CBD5E1] px-2 py-2.5 text-center font-bold">단계</th>
                      <th className="w-40 border border-[#CBD5E1] px-3 py-2.5 text-left font-bold">수업 주제</th>
                      <th className="border border-[#CBD5E1] px-3 py-2.5 text-left font-bold">학습 목표 및 주요 활동</th>
                      <th className="w-28 border border-[#CBD5E1] px-2 py-2.5 text-left font-bold">준비물</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pkg.sessions.map((session, idx) => (
                      <tr key={session.sessionNo}>
                        <td className="border border-[#CBD5E1] px-2 py-2.5 text-center font-mono font-bold text-[var(--color-ink)]">
                          {session.sessionNo}차시
                        </td>
                        <td className="border border-[#CBD5E1] px-2 py-2.5 text-center">
                          <span className="inline-block rounded-full bg-[var(--color-emerald-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-emerald)]">
                            {session.phase}
                          </span>
                        </td>
                        <td className="border border-[#CBD5E1] px-2.5 py-2 align-top">
                          <textarea
                            rows={2}
                            value={session.title}
                            onChange={(e) =>
                              onUpdatePackage(book.id, (prev) => {
                                const next = [...prev.sessions];
                                next[idx] = { ...next[idx], title: e.target.value };
                                return { ...prev, sessions: next };
                              })
                            }
                            aria-label={`${session.sessionNo}차시 주제`}
                            className="w-full bg-transparent font-bold leading-snug text-[var(--color-ink)] focus:bg-[var(--color-paper)]"
                          />
                        </td>
                        <td className="border border-[#CBD5E1] px-2.5 py-2 align-top">
                          <input
                            type="text"
                            value={session.objective}
                            onChange={(e) =>
                              onUpdatePackage(book.id, (prev) => {
                                const next = [...prev.sessions];
                                next[idx] = { ...next[idx], objective: e.target.value };
                                return { ...prev, sessions: next };
                              })
                            }
                            aria-label={`${session.sessionNo}차시 학습 목표`}
                            className="w-full bg-transparent text-[11px] font-semibold text-[var(--color-emerald)] focus:bg-[var(--color-paper)]"
                          />
                          <textarea
                            rows={3}
                            value={session.mainActivity}
                            onChange={(e) =>
                              onUpdatePackage(book.id, (prev) => {
                                const next = [...prev.sessions];
                                next[idx] = { ...next[idx], mainActivity: e.target.value };
                                return { ...prev, sessions: next };
                              })
                            }
                            aria-label={`${session.sessionNo}차시 주요 활동`}
                            className="mt-1 w-full bg-transparent text-xs leading-relaxed text-[var(--color-ink)] focus:bg-[var(--color-paper)]"
                          />
                        </td>
                        <td className="border border-[#CBD5E1] px-2 py-2 align-top">
                          <textarea
                            rows={2}
                            value={session.materials}
                            onChange={(e) =>
                              onUpdatePackage(book.id, (prev) => {
                                const next = [...prev.sessions];
                                next[idx] = { ...next[idx], materials: e.target.value };
                                return { ...prev, sessions: next };
                              })
                            }
                            aria-label={`${session.sessionNo}차시 준비물`}
                            className="w-full bg-transparent text-[11px] text-[var(--color-ink-muted)] focus:bg-[var(--color-paper)]"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {subView === 'QUIZ' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[var(--color-emerald)] pb-4">
                  <div>
                    <h3 className="font-serif text-xl font-bold text-[var(--color-emerald)]">
                      『{book.title}』 학급 독서 골든벨 퀴즈
                    </h3>
                    <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                      학년: ____ &nbsp; 반: ____ &nbsp; 이름: ____________ &nbsp; | &nbsp; 총 {pkg.quizItems.length}문항
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQuizAnswers((prev) => !prev)}
                    className="no-print inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-emerald)]"
                  >
                    {showQuizAnswers ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        학생 배부용 (정답 숨기기)
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        교사용 정답·해설 표시
                      </>
                    )}
                  </button>
                </div>

                <ol className="space-y-4">
                  {pkg.quizItems.map((item, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)]/55 p-4"
                    >
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 shrink-0 rounded-md bg-[var(--color-emerald-soft)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--color-emerald)]">
                          Q{idx + 1} · {item.type === 'OX' ? 'O/X' : '객관식'}
                        </span>
                        <textarea
                          rows={2}
                          value={item.question}
                          onChange={(e) =>
                            onUpdatePackage(book.id, (prev) => {
                              const next = [...prev.quizItems];
                              next[idx] = { ...next[idx], question: e.target.value };
                              return { ...prev, quizItems: next };
                            })
                          }
                          aria-label={`퀴즈 ${idx + 1}번 문항`}
                          className="w-full bg-transparent text-sm font-bold leading-snug text-[var(--color-ink)] focus:bg-white"
                        />
                      </div>

                      {item.type === 'OX' ? (
                        <div className="mt-2.5 flex items-center gap-6 pl-2 text-xs font-semibold text-[var(--color-ink-muted)]">
                          <span>( &nbsp; O &nbsp; )</span>
                          <span>( &nbsp; X &nbsp; )</span>
                        </div>
                      ) : (
                        <ul className="mt-2.5 grid gap-1.5 pl-2 text-xs text-[var(--color-ink)] sm:grid-cols-2">
                          {(item.options ?? []).map((opt, optIdx) => (
                            <li key={optIdx} className="rounded-lg bg-white px-2.5 py-1.5 border border-[var(--color-line)]">
                              {opt}
                            </li>
                          ))}
                        </ul>
                      )}

                      {showQuizAnswers && (
                        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                          <strong>정답: {item.answer}</strong>
                          {item.explanation && <span className="ml-2 text-emerald-800">— {item.explanation}</span>}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {subView === 'BINGO' && (
              <div className="space-y-5">
                <div className="border-b-2 border-[var(--color-emerald)] pb-4 text-center">
                  <input
                    type="text"
                    value={pkg.bingoBoard.title}
                    onChange={(e) =>
                      onUpdatePackage(book.id, (prev) => ({
                        ...prev,
                        bingoBoard: { ...prev.bingoBoard, title: e.target.value },
                      }))
                    }
                    aria-label="독서 빙고판 제목"
                    className="w-full bg-transparent text-center font-serif text-xl font-bold text-[var(--color-emerald)] focus:bg-[var(--color-paper)]"
                  />
                  <p className="mt-1.5 text-xs text-[var(--color-ink-muted)]">
                    도서: 『{book.title}』 ({book.author || '저자 미상'}) &nbsp;|&nbsp; 학년: ____ &nbsp; 반: ____ &nbsp; 이름: ____________
                  </p>
                </div>

                <div className="rounded-xl border border-[#D6D0C4] bg-[#FAF8F3] px-4 py-3 text-xs leading-relaxed text-[var(--color-ink)]">
                  <strong>활동 방법:</strong> {pkg.bingoBoard.instruction}
                </div>

                <div
                  className={`grid gap-2.5 ${
                    pkg.bingoBoard.size === 3 ? 'grid-cols-3' : 'grid-cols-4'
                  }`}
                >
                  {pkg.bingoBoard.cells.map((cell, idx) => (
                    <div
                      key={idx}
                      className={`flex flex-col justify-between rounded-xl border-2 border-[#475569] bg-white p-3 text-center ${
                        pkg.bingoBoard.size === 3 ? 'min-h-[145px]' : 'min-h-[118px]'
                      }`}
                    >
                      <span className="font-mono text-[11px] font-bold text-[var(--color-emerald)]">
                        #{idx + 1}
                      </span>
                      <textarea
                        rows={3}
                        value={cell}
                        onChange={(e) =>
                          onUpdatePackage(book.id, (prev) => {
                            const nextCells = [...prev.bingoBoard.cells];
                            nextCells[idx] = e.target.value;
                            return {
                              ...prev,
                              bingoBoard: { ...prev.bingoBoard, cells: nextCells },
                            };
                          })
                        }
                        aria-label={`빙고 칸 ${idx + 1}`}
                        className={`w-full resize-none bg-transparent text-center font-semibold leading-snug text-[var(--color-ink)] focus:bg-[var(--color-paper)] ${
                          pkg.bingoBoard.size === 3 ? 'text-sm' : 'text-xs'
                        }`}
                      />
                      <span className="text-[10px] text-[var(--color-ink-muted)]">□ 완료 확인</span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-2">
                  <p className="text-xs font-bold text-[var(--color-emerald)]">
                    ★ 가장 기억에 남은 빙고 미션과 한 줄 소감
                  </p>
                  <div className="h-20 rounded-xl border border-[#64748B] bg-white" />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 학생 참여형 QR 공유 네이티브 <dialog> */}
      <dialog
        ref={shareDialogRef}
        aria-labelledby={shareTitleId}
        {...({ closedby: 'any' } as Record<string, string>)}
        className="w-[min(460px,calc(100vw-2rem))] rounded-2xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] p-0 text-[var(--color-ink)] shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-[var(--color-line)] bg-[var(--color-linen)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]">
              <QrCode className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 id={shareTitleId} className="text-base font-bold text-[var(--color-ink)]">
                학생 참여형 QR 독서 퀴즈 · 빙고 공유
              </h1>
              <p className="text-xs text-[var(--color-ink-muted)]">
                서버 없이 태블릿·스마트폰에서 바로 퀴즈를 풀고 빙고를 체크합니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => shareDialogRef.current?.close()}
            aria-label="공유 창 닫기"
            className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-white hover:text-[var(--color-ink)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-6 text-center">
          <p className="font-serif text-sm font-bold text-[var(--color-ink)]">
            『{book.title}』 독서 놀이터 QR
          </p>
          {shareQrSvg && (
            <div className="mx-auto flex h-56 w-56 items-center justify-center rounded-2xl border border-[var(--color-line-strong)] bg-white p-4 shadow-xs">
              <div
                className="h-full w-full"
                dangerouslySetInnerHTML={{ __html: shareQrSvg }}
              />
            </div>
          )}
          <p className="text-xs text-[var(--color-ink-muted)]">
            칠판 TV에 띄워 학생들이 스캔하거나, 학급 게시판에 링크를 공유하세요.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shareUrl);
                  setCopiedShare(true);
                  onNotify('학생 참여용 링크를 클립보드에 복사했습니다.', 'success');
                } catch {
                  onNotify('클립보드 복사에 실패했습니다.', 'warning');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
            >
              {copiedShare ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--color-emerald)]" aria-hidden="true" />
                  링크 복사됨
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  참여 링크 복사
                </>
              )}
            </button>
            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-emerald-dark)]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              학생 화면 새 탭에서 미리보기
            </a>
          </div>
        </div>
      </dialog>
    </div>
  );
}
