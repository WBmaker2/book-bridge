import { describe, expect, it } from 'vitest';
import {
  calculateCommitteeBudget,
  DEFAULT_BUDGET_SETTINGS,
} from '../services/committee/budgetCalculator';
import {
  resolveBookKdc,
  summarizeKdcDistribution,
} from '../services/kdc/kdcClassifier';
import type { BookInputRow, BookReviewResult, CommitteeDecision } from '../types/bookBridge';

const sampleBooks: BookInputRow[] = [
  {
    id: 'b1',
    title: '긴긴밤',
    author: '루리',
    publisher: '문학동네',
    isbn: '978-89-546-7715-8',
    normalizedIsbn: '9788954677158',
    price: 12000,
    duplicateStatus: 'UNIQUE',
  },
  {
    id: 'b2',
    title: '기후 위기, 지구를 구하는 101가지 방법',
    author: '김현정',
    publisher: '다림',
    isbn: '978-89-6177-245-7',
    normalizedIsbn: '9788961772457',
    price: 15000,
    duplicateStatus: 'UNIQUE',
  },
  {
    id: 'b3',
    title: '어린이를 위한 AI와 알고리즘 이야기',
    author: '박지훈',
    publisher: '주니어김영사',
    isbn: '978-89-349-9112-0',
    normalizedIsbn: '9788934991120',
    price: 14000,
    duplicateStatus: 'UNIQUE',
  },
  {
    id: 'b4',
    title: '만복이네 떡집',
    author: '김리리',
    publisher: '비룡소',
    isbn: '978-89-491-6140-2',
    normalizedIsbn: '9788949161402',
    price: 10000,
    duplicateStatus: 'OWNED_DUP', // 중복은 예산 합산에서 제외되어야 함
  },
];

const sampleReviews: Record<string, BookReviewResult> = {
  b1: {
    bookId: 'b1',
    verificationStatus: 'VERIFIED',
    summary: '흰바위코뿔소와 펭귄의 연대를 그린 창작 동화',
    recommendedGrades: '초등 4~6학년',
    curriculumLinks: [{ subject: '국어', gradeUnit: '5학년', connectionNote: '' }],
    reviewFlag: 'OK',
    reviewReason: '적합',
    sourceCitations: [],
  },
  b2: {
    bookId: 'b2',
    verificationStatus: 'VERIFIED',
    summary: '지구 온난화와 기후 위기 대응 환경 교양서',
    recommendedGrades: '초등 4~6학년',
    curriculumLinks: [{ subject: '과학', gradeUnit: '6학년', connectionNote: '' }],
    reviewFlag: 'OK',
    reviewReason: '적합',
    sourceCitations: [],
  },
  b3: {
    bookId: 'b3',
    verificationStatus: 'VERIFIED',
    summary: '인공지능과 알고리즘 원리를 소개하는 도서',
    recommendedGrades: '초등 4~6학년',
    curriculumLinks: [{ subject: '실과', gradeUnit: '5~6학년', connectionNote: '' }],
    reviewFlag: 'OK',
    reviewReason: '적합',
    sourceCitations: [],
  },
};

describe('budgetCalculator & kdcClassifier', () => {
  it('부수·10% 도서정가제 할인·예산 초과 여부 및 중복 도서 제외를 정확히 계산한다', () => {
    const decisions: Record<string, CommitteeDecision> = {
      b1: { selected: true, memo: '온책읽기용', quantity: 20 }, // 12000 * 20 = 240,000
      b2: { selected: true, memo: '', quantity: 2 }, // 15000 * 2 = 30,000
      b3: { selected: false, memo: '', quantity: 1 },
      b4: { selected: true, memo: '', quantity: 5 }, // OWNED_DUP -> 무시
    };

    const summary = calculateCommitteeBudget(sampleBooks, sampleReviews, decisions, {
      ...DEFAULT_BUDGET_SETTINGS,
      targetBudget: 200000,
      discountRatePercent: 10,
    });

    expect(summary.selectedTitleCount).toBe(2);
    expect(summary.totalCopyCount).toBe(22);
    expect(summary.listPriceTotal).toBe(270000);
    expect(summary.discountedTotal).toBe(243000); // 10% 할인
    expect(summary.discountAmount).toBe(27000);
    expect(summary.isOverBudget).toBe(true);
    expect(summary.remainingBudget).toBe(-43000);
  });

  it('할인율 0% 및 사용자 지정 할인율(5%)이 정확히 반영된다', () => {
    const decisions: Record<string, CommitteeDecision> = {
      b2: { selected: true, memo: '', quantity: 2 }, // 30,000
    };

    const zeroDiscount = calculateCommitteeBudget(sampleBooks, sampleReviews, decisions, {
      ...DEFAULT_BUDGET_SETTINGS,
      targetBudget: 100000,
      discountRatePercent: 0,
    });
    expect(zeroDiscount.discountedTotal).toBe(30000);

    const fiveDiscount = calculateCommitteeBudget(sampleBooks, sampleReviews, decisions, {
      ...DEFAULT_BUDGET_SETTINGS,
      targetBudget: 100000,
      discountRatePercent: 5,
    });
    expect(fiveDiscount.discountedTotal).toBe(28500);
  });

  it('KDC 분류 추론과 문학(800) 편중 경고를 정상적으로 동작시킨다', () => {
    expect(resolveBookKdc(sampleBooks[0], sampleReviews.b1).code).toBe('800');
    expect(resolveBookKdc(sampleBooks[1], sampleReviews.b2).code).toBe('400');
    expect(resolveBookKdc(sampleBooks[2], sampleReviews.b3).code).toBe('000');

    // 문학 5권 + 과학 1권 -> 문학 비중 83% -> 편중 경고 발생
    const litHeavy: Array<{ book: BookInputRow; review: BookReviewResult; quantity: number }> =
      Array.from({ length: 5 }, (_, i) => ({
        book: { ...sampleBooks[0], id: `lit-${i}` },
        review: { ...sampleReviews.b1, kdcCode: '800' },
        quantity: 1,
      }));
    litHeavy.push({
      book: sampleBooks[1],
      review: { ...sampleReviews.b2, kdcCode: '400' },
      quantity: 1,
    });

    const balance = summarizeKdcDistribution(litHeavy);
    expect(balance.literatureRatioPercent).toBe(83);
    expect(balance.imbalanceWarning).toContain('문학(800)');
  });
});
