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

export type WorksheetStyle = 'QUESTION' | 'CREATIVE' | 'CURRICULUM';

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
  cachedAt?: string;
  fromCache?: boolean;
}

export interface AfterReadingQuestion {
  question: string;
  guidanceHint: string;
  boxHeightLines: number;
}

export interface CreativeActivity {
  title: string;
  instruction: string;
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
  beforeReadingPrompt: string;
  duringReadingPrompts: string[];
  afterReadingQuestions: AfterReadingQuestion[];
  creativeActivity: CreativeActivity;
  teacherGuide: TeacherGuide;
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

export interface WorkspaceSessionSnapshot {
  id: string;
  updatedAt: string;
  config: ReviewConfig;
  books: BookInputRow[];
  ownedBooks: OwnedBookRow[];
  reviews: Record<string, BookReviewResult>;
  decisions: Record<string, CommitteeDecision>;
  worksheets: Record<string, ReadingWorksheet>;
  cardQuotes?: Record<string, string>;
  sessionSearchCalls: number;
}
