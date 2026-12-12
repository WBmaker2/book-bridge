import { z } from 'zod';
import type {
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
  OneBookPackage,
  OwnedBookRow,
  ReadingWorksheet,
  ReviewConfig,
  SemesterArchiveRecord,
} from '../../types/bookBridge';
import { DEFAULT_BUDGET_SETTINGS } from '../committee/budgetCalculator';

export interface BookBridgeSessionBundle {
  format: 'book-bridge-session-v1';
  exportedAt: string;
  config: ReviewConfig;
  budgetSettings: BudgetSettings;
  books: BookInputRow[];
  ownedBooks: OwnedBookRow[];
  reviews: Record<string, BookReviewResult>;
  decisions: Record<string, CommitteeDecision>;
  worksheets: Record<string, ReadingWorksheet>;
  oneBookPackages: Record<string, OneBookPackage>;
  cardQuotes: Record<string, string>;
  cardCovers: Record<string, string>;
  semesterArchives?: SemesterArchiveRecord[];
}

const sessionBundleSchema = z.object({
  format: z.literal('book-bridge-session-v1'),
  exportedAt: z.string().optional().default(''),
  config: z.object({
    schoolLevel: z.enum(['초등', '중등', '고등']),
    targetGrades: z.array(
      z.enum(['초등 저(1~2)', '초등 중(3~4)', '초등 고(5~6)', '중등(1~3)', '고등(1~3)']),
    ),
    batchSize: z.number().int().min(1).max(30).default(10),
  }),
  budgetSettings: z
    .object({
      targetBudget: z.number().nonnegative().default(DEFAULT_BUDGET_SETTINGS.targetBudget),
      discountRatePercent: z.number().min(0).max(30).default(10),
      schoolName: z.string().default(DEFAULT_BUDGET_SETTINGS.schoolName),
      meetingDate: z.string().default(DEFAULT_BUDGET_SETTINGS.meetingDate),
      committeeChair: z.string().default(DEFAULT_BUDGET_SETTINGS.committeeChair),
      selectionCriteria: z.string().default(DEFAULT_BUDGET_SETTINGS.selectionCriteria),
    })
    .optional()
    .default(DEFAULT_BUDGET_SETTINGS),
  books: z.array(z.any()).default([]),
  ownedBooks: z.array(z.any()).default([]),
  reviews: z.record(z.string(), z.any()).default({}),
  decisions: z.record(z.string(), z.any()).default({}),
  worksheets: z.record(z.string(), z.any()).default({}),
  oneBookPackages: z.record(z.string(), z.any()).optional().default({}),
  cardQuotes: z.record(z.string(), z.string()).optional().default({}),
  cardCovers: z.record(z.string(), z.string()).optional().default({}),
  semesterArchives: z.array(z.any()).optional().default([]),
});

export function serializeSessionBundle(
  input: Omit<BookBridgeSessionBundle, 'format' | 'exportedAt'>,
): string {
  const bundle: BookBridgeSessionBundle = {
    format: 'book-bridge-session-v1',
    exportedAt: new Date().toISOString(),
    ...input,
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseSessionBundle(rawJson: string): BookBridgeSessionBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('올바른 JSON 형식이 아닙니다. BookBridge에서 내보낸 .json 파일을 선택해 주세요.');
  }

  const result = sessionBundleSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error('BookBridge 세션 파일 구조와 일치하지 않습니다. 최신 내보내기 파일인지 확인해 주세요.');
  }

  return result.data as BookBridgeSessionBundle;
}

export function downloadSessionBundleJson(
  input: Omit<BookBridgeSessionBundle, 'format' | 'exportedAt'>,
): string {
  const json = serializeSessionBundle(input);
  const datePart = new Date().toISOString().slice(0, 10);
  const schoolSafe = (input.budgetSettings.schoolName || 'BookBridge')
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .slice(0, 20);
  const filename = `${schoolSafe}_검토세션_${datePart}.json`;

  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return filename;
}
