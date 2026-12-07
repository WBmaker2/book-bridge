import JSZip from 'jszip';
import type {
  BookInputRow,
  BookReviewResult,
  CommitteeDecision,
  ReadingWorksheet,
} from '../../types/bookBridge';
import { buildReviewCommitteeCsv } from '../csv/reviewCsvExporter';
import {
  buildContainerXml,
  buildManifestXml,
  buildSettingsXml,
  buildVersionXml,
  HWPX_MIMETYPE,
} from './templates/containerXml';
import { buildContentHpf } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';
import {
  buildStudentWorksheetSectionXml,
  buildTeacherGuideSectionXml,
} from './templates/worksheetSectionXml';
import { sanitizeFilename } from './xmlEscape';

export interface HwpxBuildOutput {
  filename: string;
  data: Uint8Array;
  blob: Blob;
}

/**
 * OWPML(KS X 6101) 규격을 준수하는 .hwpx ZIP 패키지 생성
 * - mimetype 파일을 최우선 엔트리로 무압축(STORE) 기록
 */
async function packageHwpx(title: string, section0Xml: string, filename: string): Promise<HwpxBuildOutput> {
  const zip = new JSZip();

  // KS X 6101 / OCF 필수: mimetype은 첫 번째 엔트리로 무압축(STORE) 저장
  zip.file('mimetype', HWPX_MIMETYPE, { compression: 'STORE' });
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('settings.xml', buildSettingsXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });
  zip.file('Contents/content.hpf', buildContentHpf(title), { compression: 'DEFLATE' });
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file('Contents/section0.xml', section0Xml, { compression: 'DEFLATE' });

  const data = await zip.generateAsync({
    type: 'uint8array',
    mimeType: HWPX_MIMETYPE,
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const blob = new Blob([data.buffer as ArrayBuffer], { type: HWPX_MIMETYPE });
  return { filename, data, blob };
}

export async function buildStudentWorksheetHwpx(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  worksheet: ReadingWorksheet,
): Promise<HwpxBuildOutput> {
  const section0 = buildStudentWorksheetSectionXml(book, review, worksheet);
  const safeName = sanitizeFilename(`${book.title}_학생용_독후활동지`);
  return packageHwpx(worksheet.worksheetTitle, section0, `${safeName}.hwpx`);
}

export async function buildTeacherGuideHwpx(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  worksheet: ReadingWorksheet,
): Promise<HwpxBuildOutput> {
  const section0 = buildTeacherGuideSectionXml(book, review, worksheet);
  const safeName = sanitizeFilename(`${book.title}_교사용_독서지도안`);
  return packageHwpx(`[교사지도안] ${book.title}`, section0, `${safeName}.hwpx`);
}

export interface BatchWorksheetZipItem {
  book: BookInputRow;
  review?: BookReviewResult;
  worksheet: ReadingWorksheet;
}

/**
 * 선택된 여러 도서의 학생용 .hwpx + 교사용 지도안 .hwpx (+ 선택적 선정위원회 검토표 CSV)를
 * 하나의 일괄 ZIP 패키지로 묶어 반환합니다.
 */
export async function buildBatchWorksheetsZip(
  items: BatchWorksheetZipItem[],
  committeeExport?: {
    books: BookInputRow[];
    reviews: Record<string, BookReviewResult>;
    decisions: Record<string, CommitteeDecision>;
  },
): Promise<HwpxBuildOutput> {
  const zip = new JSZip();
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

  if (committeeExport) {
    const csv = buildReviewCommitteeCsv(
      committeeExport.books,
      committeeExport.reviews,
      committeeExport.decisions,
    );
    zip.file('도서선정위원회_검토표.csv', csv);
  }

  const data = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `BookBridge_독후활동지_패키지_${dateTag}.zip`;
  const blob = new Blob([data.buffer as ArrayBuffer], { type: 'application/zip' });
  return { filename, data, blob };
}

export function triggerBinaryDownload(output: HwpxBuildOutput): void {
  const url = URL.createObjectURL(output.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = output.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
