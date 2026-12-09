import type {
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
} from '../../types/bookBridge';
import {
  summarizeKdcDistribution,
  type KdcBalanceSummary,
} from '../kdc/kdcClassifier';

export const DEFAULT_BUDGET_SETTINGS: BudgetSettings = {
  targetBudget: 1500000,
  discountRatePercent: 10,
  schoolName: '○○초등학교 도서관',
  meetingDate: new Date().toISOString().slice(0, 10),
  committeeChair: '도서선정위원장',
  selectionCriteria:
    '2022 개정 교육과정 교과 연계성, 학생 발달 단계 적합성, 기존 장서 중복 여부 및 KDC 주제 균형을 종합 검토함.',
};

export interface SelectedBookBudgetRow {
  book: BookInputRow;
  review?: BookReviewResult;
  memo: string;
  quantity: number;
  unitPrice: number;
  listSubtotal: number;
  discountedSubtotal: number;
}

export interface CommitteeBudgetSummary {
  selectedTitleCount: number;
  totalCopyCount: number;
  missingPriceCount: number;
  listPriceTotal: number;
  discountRatePercent: number;
  discountAmount: number;
  discountedTotal: number;
  targetBudget: number;
  remainingBudget: number;
  usageRatioPercent: number;
  isOverBudget: boolean;
  selectedRows: SelectedBookBudgetRow[];
  kdcBalance: KdcBalanceSummary;
}

export function clampDiscountRate(rate: number): number {
  if (!Number.isFinite(rate)) return 10;
  return Math.min(30, Math.max(0, Math.round(rate * 10) / 10));
}

export function clampCopyQuantity(qty: number | undefined): number {
  if (!qty || !Number.isFinite(qty)) return 1;
  return Math.min(200, Math.max(1, Math.floor(qty)));
}

/**
 * 선정 체크된 UNIQUE 도서 목록을 기준으로 부수·정가 합계·도서정가제 할인 실구입액·KDC 장서 균형을 계산합니다.
 */
export function calculateCommitteeBudget(
  books: BookInputRow[],
  reviews: Record<string, BookReviewResult>,
  decisions: Record<string, CommitteeDecision>,
  settings: BudgetSettings = DEFAULT_BUDGET_SETTINGS,
): CommitteeBudgetSummary {
  const discountRatePercent = clampDiscountRate(settings.discountRatePercent);
  const multiplier = 1 - discountRatePercent / 100;

  const selectedRows: SelectedBookBudgetRow[] = [];
  let totalCopyCount = 0;
  let missingPriceCount = 0;
  let listPriceTotal = 0;

  for (const book of books) {
    if (book.duplicateStatus !== 'UNIQUE') continue;
    const dec = decisions[book.id];
    if (!dec?.selected) continue;

    const quantity = clampCopyQuantity(dec.quantity);
    const unitPrice = book.price && book.price > 0 ? book.price : 0;
    if (unitPrice === 0) {
      missingPriceCount += 1;
    }

    const listSubtotal = unitPrice * quantity;
    const discountedSubtotal = Math.round(listSubtotal * multiplier);

    totalCopyCount += quantity;
    listPriceTotal += listSubtotal;

    selectedRows.push({
      book,
      review: reviews[book.id],
      memo: dec.memo ?? '',
      quantity,
      unitPrice,
      listSubtotal,
      discountedSubtotal,
    });
  }

  const discountedTotal = Math.round(listPriceTotal * multiplier);
  const discountAmount = Math.max(0, listPriceTotal - discountedTotal);
  const targetBudget = Math.max(0, Math.floor(settings.targetBudget || 0));
  const remainingBudget = targetBudget - discountedTotal;
  const usageRatioPercent =
    targetBudget > 0 ? Math.round((discountedTotal / targetBudget) * 100) : 0;
  const isOverBudget = targetBudget > 0 && discountedTotal > targetBudget;

  const kdcBalance = summarizeKdcDistribution(
    selectedRows.map((row) => ({
      book: row.book,
      review: row.review,
      quantity: row.quantity,
    })),
  );

  return {
    selectedTitleCount: selectedRows.length,
    totalCopyCount,
    missingPriceCount,
    listPriceTotal,
    discountRatePercent,
    discountAmount,
    discountedTotal,
    targetBudget,
    remainingBudget,
    usageRatioPercent,
    isOverBudget,
    selectedRows,
    kdcBalance,
  };
}
