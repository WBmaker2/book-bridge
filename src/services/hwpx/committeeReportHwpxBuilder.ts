import type {
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
} from '../../types/bookBridge';
import { packageHwpxDocument, type HwpxBuildOutput } from './hwpxPackager';
import { buildCommitteeReportSectionXml } from './templates/committeeReportSectionXml';
import { sanitizeFilename } from './xmlEscape';

/**
 * 공문 첨부용 도서선정위원회 심의 결과보고서(.hwpx)를 생성합니다.
 */
export async function buildCommitteeReportHwpx(
  books: BookInputRow[],
  reviews: Record<string, BookReviewResult>,
  decisions: Record<string, CommitteeDecision>,
  settings: BudgetSettings,
): Promise<HwpxBuildOutput> {
  const section0 = buildCommitteeReportSectionXml(books, reviews, decisions, settings);
  const datePart = (settings.meetingDate || new Date().toISOString().slice(0, 10)).replace(
    /[^0-9-]/g,
    '',
  );
  const schoolPart = sanitizeFilename(settings.schoolName || '학교도서관', 24);
  const filename = `${schoolPart}_도서선정위원회_심의서_${datePart}.hwpx`;
  return packageHwpxDocument('도서선정위원회 신간 도서 심의 결과보고서', section0, filename);
}
