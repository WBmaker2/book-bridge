import Papa from 'papaparse';
import type {
  BookInputRow,
  BookReviewResult,
  CommitteeDecision,
} from '../../types/bookBridge';
import { clampCopyQuantity, clampDiscountRate } from '../committee/budgetCalculator';
import { resolveBookKdc } from '../kdc/kdcClassifier';

const DUPLICATE_LABELS: Record<BookInputRow['duplicateStatus'], string> = {
  UNIQUE: '신규검토',
  IN_LIST_DUP: '목록중복',
  OWNED_DUP: '기존소장중복',
};

const VERIFICATION_LABELS: Record<BookReviewResult['verificationStatus'], string> = {
  VERIFIED: '확인완료',
  PARTIAL: '일부확인',
  NOT_FOUND: '정보미확인',
};

const REVIEW_FLAG_LABELS: Record<BookReviewResult['reviewFlag'], string> = {
  OK: '선정적합',
  CHECK_AGE_FIT: '학년적합검토',
  CHECK_SENSITIVE_CONTENT: '유의요소확인',
  NOT_FOUND: '미확인',
};

/**
 * 도서선정위원회 제출용 검토표 CSV 문자열 생성 (엑셀 한글 깨짐 방지용 UTF-8 BOM 포함)
 */
export function buildReviewCommitteeCsv(
  books: BookInputRow[],
  reviews: Record<string, BookReviewResult>,
  decisions: Record<string, CommitteeDecision>,
  discountRatePercent = 10,
): string {
  const safeDiscount = clampDiscountRate(discountRatePercent);
  const multiplier = 1 - safeDiscount / 100;

  const rows = books.map((book) => {
    const review = reviews[book.id];
    const decision = decisions[book.id];
    const isSelected = Boolean(decision?.selected && book.duplicateStatus === 'UNIQUE');
    const quantity = isSelected ? clampCopyQuantity(decision?.quantity) : 0;
    const unitPrice = book.price && book.price > 0 ? book.price : 0;
    const listSubtotal = unitPrice * quantity;
    const discountedSubtotal = Math.round(listSubtotal * multiplier);
    const kdc =
      review && review.verificationStatus !== 'NOT_FOUND'
        ? resolveBookKdc(book, review).shortLabel
        : '';

    const curriculumText = review?.curriculumLinks
      ?.map((c) => `[${c.subject}] ${c.gradeUnit} - ${c.connectionNote}`)
      .join(' / ');
    const citationText = review?.sourceCitations
      ?.map((c) => `${c.title} (${c.url})`)
      .join(' | ');

    return {
      선정여부: isSelected ? '선정' : book.duplicateStatus !== 'UNIQUE' ? '중복제외' : '미선정',
      구입부수: isSelected ? `${quantity}` : '',
      도서명: book.title,
      저자: book.author,
      출판사: book.publisher,
      ISBN: book.isbn || book.normalizedIsbn || '',
      KDC분류: kdc,
      정가: unitPrice > 0 ? `${unitPrice}` : '',
      정가소계: listSubtotal > 0 ? `${listSubtotal}` : '',
      할인실구입액: discountedSubtotal > 0 ? `${discountedSubtotal}` : '',
      중복판별: DUPLICATE_LABELS[book.duplicateStatus],
      중복사유: book.duplicateReason ?? '',
      검증상태: review ? VERIFICATION_LABELS[review.verificationStatus] : '미검토',
      선정검토구분: review ? REVIEW_FLAG_LABELS[review.reviewFlag] : '-',
      권장학년: review?.recommendedGrades ?? '',
      연계교과단원: curriculumText ?? '',
      핵심줄거리: review?.summary ?? '',
      검토사유및유의사항: review?.reviewReason ?? '',
      위원회의견메모: decision?.memo ?? '',
      출처링크: citationText ?? '',
    };
  });

  const csvBody = Papa.unparse(rows, {
    quotes: true,
    newline: '\r\n',
  });

  return `\uFEFF${csvBody}`;
}

export function downloadReviewCommitteeCsv(
  books: BookInputRow[],
  reviews: Record<string, BookReviewResult>,
  decisions: Record<string, CommitteeDecision>,
  discountRatePercent = 10,
  filename = `BookBridge_도서선정위원회_검토표_${new Date().toISOString().slice(0, 10)}.csv`,
): void {
  const csv = buildReviewCommitteeCsv(books, reviews, decisions, discountRatePercent);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
