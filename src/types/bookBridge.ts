export type SchoolLevel = '초등' | '중등' | '고등';

export type TargetGradeGroup =
  | '초등 저(1~2)'
  | '초등 중(3~4)'
  | '초등 고(5~6)'
  | '중등(1~3)'
  | '고등(1~3)';

export type DuplicateStatus = 'UNIQUE' | 'IN_LIST_DUP' | 'OWNED_DUP';

export type VerificationStatus = 'VERIFIED' | 'PARTIAL' | 'NOT_FOUND';

export type ReviewFlag =
  | 'OK'
  | 'CHECK_AGE_FIT'
  | 'CHECK_SENSITIVE_CONTENT'
  | 'NOT_FOUND';

export type KdcMajorCode =
  | '000'
  | '100'
  | '200'
  | '300'
  | '400'
  | '500'
  | '600'
  | '700'
  | '800'
  | '900';

export type WorksheetStyle = 'QUESTION' | 'CREATIVE' | 'CURRICULUM';

export type BilingualLanguage = 'NONE' | 'EN' | 'ZH' | 'VI' | 'RU';

export type CreativeBoxType = 'DRAW_AND_WRITE' | 'LETTER' | 'ALT_ENDING' | 'MINDMAP' | 'ESSAY';

export interface BookInputRow {
  id: string;
  title: string;
  author: string;
  publisher: string;
  isbn: string;
  normalizedIsbn: string;
  price?: number;
  duplicateStatus: DuplicateStatus;
  duplicateReason?: string;
  duplicateOfId?: string;
}

export interface OwnedBookRow {
  title: string;
  author: string;
  publisher: string;
  isbn: string;
  normalizedIsbn: string;
}

export interface CurriculumLink {
  subject: string;
  gradeUnit: string;
  connectionNote: string;
}

export interface UrlCitation {
  title: string;
  url: string;
}

export interface BookReviewResult {
  bookId: string;
  verificationStatus: VerificationStatus;
  summary: string;
  recommendedGrades: string;
  curriculumLinks: CurriculumLink[];
  reviewFlag: ReviewFlag;
  reviewReason: string;
  sourceCitations: UrlCitation[];
  kdcCode?: KdcMajorCode;
  kdcLabel?: string;
  coverImageUrl?: string;
  catalogEnriched?: boolean;
  cachedAt?: string;
  fromCache?: boolean;
}

export interface AfterReadingQuestion {
  question: string;
  translatedQuestion?: string;
  guidanceHint: string;
  boxHeightLines: number;
}

export interface CreativeActivity {
  title: string;
  instruction: string;
  translatedInstruction?: string;
  boxType: CreativeBoxType;
}

export interface TeacherGuide {
  discussionPoints: string[];
  curriculumGoal: string;
  teachingTips?: string;
}

export interface ReadingWorksheet {
  bookId: string;
  worksheetTitle: string;
  targetGrade: TargetGradeGroup;
  activityStyle: WorksheetStyle;
  bilingualLanguage?: BilingualLanguage;
  beforeReadingPrompt: string;
  beforeReadingTranslation?: string;
  duringReadingPrompts: string[];
  afterReadingQuestions: AfterReadingQuestion[];
  creativeActivity: CreativeActivity;
  teacherGuide: TeacherGuide;
  generatedAt?: string;
}

export type OneBookPhase = '읽기 전' | '읽기 중' | '읽기 후' | '표현·나눔';

export interface OneBookSession {
  sessionNo: number;
  phase: OneBookPhase;
  title: string;
  objective: string;
  mainActivity: string;
  materials: string;
}

export interface ReadingQuizItem {
  type: 'OX' | 'MCQ';
  question: string;
  options?: string[];
  answer: string;
  explanation: string;
}

export interface ReadingBingoBoard {
  size: 3 | 4;
  title: string;
  instruction: string;
  cells: string[];
}

export interface OneBookPackage {
  bookId: string;
  targetGrade: TargetGradeGroup;
  sessionCount: 4 | 6;
  unitTitle: string;
  overview: string;
  sessions: OneBookSession[];
  quizItems: ReadingQuizItem[];
  bingoBoard: ReadingBingoBoard;
  generatedAt?: string;
}

export interface ReviewConfig {
  schoolLevel: SchoolLevel;
  targetGrades: TargetGradeGroup[];
  batchSize: number;
}

export interface CommitteeDecision {
  selected: boolean;
  memo: string;
  quantity?: number;
}

export interface BudgetSettings {
  targetBudget: number;
  discountRatePercent: number;
  schoolName: string;
  meetingDate: string;
  committeeChair: string;
  selectionCriteria: string;
}

export interface BatchProgressState {
  status: 'IDLE' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'ERROR';
  totalBooks: number;
  completedBooks: number;
  cachedHits: number;
  totalBatches: number;
  completedBatches: number;
  currentBatchLabel: string;
  estimatedSearchCalls: number;
  rateLimitFallbackActive: boolean;
  errorMessage?: string;
}

export interface SemesterArchiveRecord {
  id: string;
  semesterLabel: string;
  savedAt: string;
  schoolName: string;
  selectedTitleCount: number;
  totalCopyCount: number;
  listPriceTotal: number;
  discountedTotal: number;
  discountRatePercent: number;
  targetBudget: number;
  kdcCounts: Partial<Record<KdcMajorCode, number>>;
  gradeCounts: Record<string, number>;
  sampleTitles: string[];
}

export interface WorkspaceSessionSnapshot {
  id: string;
  updatedAt: string;
  config: ReviewConfig;
  books: BookInputRow[];
  ownedBooks: OwnedBookRow[];
  reviews: Record<string, BookReviewResult>;
  decisions: Record<string, CommitteeDecision>;
  worksheets: Record<string, ReadingWorksheet>;
  oneBookPackages?: Record<string, OneBookPackage>;
  cardQuotes?: Record<string, string>;
  cardCovers?: Record<string, string>;
  budgetSettings?: BudgetSettings;
  sessionSearchCalls: number;
}
