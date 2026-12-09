import JSZip from 'jszip';
import type {
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
  OneBookPackage,
  ReadingWorksheet,
} from '../../types/bookBridge';
import { buildReviewCommitteeCsv } from '../csv/reviewCsvExporter';
import { buildCommitteeReportHwpx } from './committeeReportHwpxBuilder';
import {
  packageHwpxDocument,
  triggerHwpxBinaryDownload,
  type HwpxBuildOutput,
} from './hwpxPackager';
import {
  buildOneBookUnitQuizHwpx,
  buildReadingBingoHwpx,
} from './oneBookHwpxBuilder';
import {
  buildStudentWorksheetSectionXml,
  buildTeacherGuideSectionXml,
} from './templates/worksheetSectionXml';
import { sanitizeFilename } from './xmlEscape';

export type { HwpxBuildOutput };

export async function buildStudentWorksheetHwpx(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  worksheet: ReadingWorksheet,
): Promise<HwpxBuildOutput> {
  const section0 = buildStudentWorksheetSectionXml(book, review, worksheet);
  const safeName = sanitizeFilename(`${book.title}_학생용_독후활동지`);
  return packageHwpxDocument(worksheet.worksheetTitle, section0, `${safeName}.hwpx`);
}

export async function buildTeacherGuideHwpx(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  worksheet: ReadingWorksheet,
): Promise<HwpxBuildOutput> {
  const section0 = buildTeacherGuideSectionXml(book, review, worksheet);
  const safeName = sanitizeFilename(`${book.title}_교사용_독서지도안`);
  return packageHwpxDocument(`[교사지도안] ${book.title}`, section0, `${safeName}.hwpx`);
}

export interface BatchWorksheetZipItem {
  book: BookInputRow;
  review?: BookReviewResult;
  worksheet: ReadingWorksheet;
}

export interface BatchOneBookZipItem {
  book: BookInputRow;
  review?: BookReviewResult;
  oneBook: OneBookPackage;
}

/**
 * 선택된 여러 도서의 학생용 .hwpx + 교사용 지도안 .hwpx + 온책읽기/빙고 .hwpx
 * (+ 도서선정위원회 검토표 CSV 및 심의서 .hwpx)를 하나의 일괄 ZIP 패키지로 묶어 반환합니다.
 */
export async function buildBatchWorksheetsZip(
  items: BatchWorksheetZipItem[],
  committeeExport?: {
    books: BookInputRow[];
    reviews: Record<string, BookReviewResult>;
    decisions: Record<string, CommitteeDecision>;
    budgetSettings?: BudgetSettings;
  },
  oneBookItems: BatchOneBookZipItem[] = [],
): Promise<HwpxBuildOutput> {
  const zip = new JSZip();

  if (items.length > 0) {
    const studentFolder = zip.folder('학생용_독후활동지');
    const teacherFolder = zip.folder('교사용_독서지도안');

    for (let i = 0; i < items.length; i++) {
      const { book, review, worksheet } = items[i];
      const prefix = String(i + 1).padStart(2, '0');
      const student = await buildStudentWorksheetHwpx(book, review, worksheet);
      const teacher = await buildTeacherGuideHwpx(book, review, worksheet);

      studentFolder?.file(`${prefix}_${student.filename}`, student.data);
      teacherFolder?.file(`${prefix}_${teacher.filename}`, teacher.data);
    }
  }

  if (oneBookItems.length > 0) {
    const oneBookFolder = zip.folder('온책읽기_퀴즈_빙고');
    for (let i = 0; i < oneBookItems.length; i++) {
      const { book, review, oneBook } = oneBookItems[i];
      const prefix = String(i + 1).padStart(2, '0');
      const unitQuiz = await buildOneBookUnitQuizHwpx(book, review, oneBook);
      const bingo = await buildReadingBingoHwpx(book, oneBook);
      oneBookFolder?.file(`${prefix}_${unitQuiz.filename}`, unitQuiz.data);
      oneBookFolder?.file(`${prefix}_${bingo.filename}`, bingo.data);
    }
  }

  if (committeeExport) {
    const csv = buildReviewCommitteeCsv(
      committeeExport.books,
      committeeExport.reviews,
      committeeExport.decisions,
      committeeExport.budgetSettings?.discountRatePercent ?? 10,
    );
    zip.file('도서선정위원회_검토표.csv', csv);

    if (committeeExport.budgetSettings) {
      const report = await buildCommitteeReportHwpx(
        committeeExport.books,
        committeeExport.reviews,
        committeeExport.decisions,
        committeeExport.budgetSettings,
      );
      zip.file(report.filename, report.data);
    }
  }

  const data = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `BookBridge_독서교육_패키지_${dateTag}.zip`;
  const blob = new Blob([data.buffer as ArrayBuffer], { type: 'application/zip' });
  return { filename, data, blob };
}

export function triggerBinaryDownload(output: HwpxBuildOutput): void {
  triggerHwpxBinaryDownload(output);
}
