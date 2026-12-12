import { z } from 'zod';

const KDC_CODE_ENUM = ['000', '100', '200', '300', '400', '500', '600', '700', '800', '900'] as const;

/**
 * Stage 1: 신간 도서 배치 검증 & 교과 매칭 + KDC 주제 분류 JSON Schema
 */
export const bookBatchReviewJsonSchema = {
  type: 'object',
  properties: {
    books: {
      type: 'array',
      description: '입력된 각 도서에 대한 검증 및 교과 연계 분석 결과 목록',
      items: {
        type: 'object',
        properties: {
          bookId: {
            type: 'string',
            description: '입력 도서 목록에서 제공된 대괄호 안의 ID (예: book-1)',
          },
          verificationStatus: {
            type: 'string',
            enum: ['VERIFIED', 'PARTIAL', 'NOT_FOUND'],
            description:
              '실제 도서 출판 정보를 충분히 찾았으면 VERIFIED, 일부만 확인되면 PARTIAL, 실제 도서를 찾을 수 없으면 NOT_FOUND',
          },
          summary: {
            type: 'string',
            description:
              '교사·학부모가 한눈에 파악할 2~3줄 핵심 소개. NOT_FOUND인 경우 절대 줄거리를 창작하지 말고 확인 불가 안내만 작성',
          },
          recommendedGrades: {
            type: 'string',
            description:
              '권장 학년군 (예: "초등 3~4학년", "초등 5~6학년", "중등 1~2학년", 확인 불가 시 "확인 불가")',
          },
          kdcCode: {
            type: 'string',
            enum: [...KDC_CODE_ENUM],
            description:
              '한국십진분류법(KDC) 대분류 코드: 000(총류), 100(철학), 200(종교), 300(사회과학), 400(자연과학), 500(기술과학), 600(예술), 700(언어), 800(문학), 900(역사)',
          },
          curriculumLinks: {
            type: 'array',
            description: '2022 개정 교육과정 연계 교과 및 단원 키워드 (최대 2개, NOT_FOUND이면 빈 배열)',
            items: {
              type: 'object',
              properties: {
                subject: {
                  type: 'string',
                  description: '교과명 (예: 국어, 사회, 과학, 도덕, 수학, 실과, 예체능, 창체)',
                },
                gradeUnit: {
                  type: 'string',
                  description: '학년 및 단원/핵심 키워드 (예: "5학년 2학기 사회 · 인권 존중과 정의로운 사회")',
                },
                connectionNote: {
                  type: 'string',
                  description: '해당 단원과 도서가 연결되는 교육적 포인트 1문장',
                },
              },
              required: ['subject', 'gradeUnit', 'connectionNote'],
            },
          },
          reviewFlag: {
            type: 'string',
            enum: ['OK', 'CHECK_AGE_FIT', 'CHECK_SENSITIVE_CONTENT', 'NOT_FOUND'],
            description:
              '선정위원회 검토 구분: 적합(OK), 대상 학년 부적합 검토 필요(CHECK_AGE_FIT), 폭력성/선정성/사실오류 등 유의요소 확인 필요(CHECK_SENSITIVE_CONTENT), 정보 미확인(NOT_FOUND)',
          },
          reviewReason: {
            type: 'string',
            description: '선정 적합 근거 또는 선정위원회에서 확인할 유의사항 1~2문장',
          },
          referenceUrls: {
            type: 'array',
            description: 'Google 검색에서 확인한 도서 상세 페이지 출처 목록 (확인된 실제 URL만, 없으면 빈 배열)',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string', description: '출처 사이트 또는 페이지 제목' },
                url: { type: 'string', description: 'https://로 시작하는 출처 URL' },
              },
              required: ['title', 'url'],
            },
          },
        },
        required: [
          'bookId',
          'verificationStatus',
          'summary',
          'recommendedGrades',
          'curriculumLinks',
          'reviewFlag',
          'reviewReason',
        ],
      },
    },
  },
  required: ['books'],
} as const;

export const curriculumLinkZodSchema = z.object({
  subject: z.string().default('창체'),
  gradeUnit: z.string().default(''),
  connectionNote: z.string().default(''),
});

export const urlCitationZodSchema = z.object({
  title: z.string().default('출처'),
  url: z.string().url(),
});

export const bookReviewItemZodSchema = z.object({
  bookId: z.string().min(1),
  verificationStatus: z.enum(['VERIFIED', 'PARTIAL', 'NOT_FOUND']),
  summary: z.string().default(''),
  recommendedGrades: z.string().default('확인 불가'),
  kdcCode: z.enum(KDC_CODE_ENUM).optional(),
  curriculumLinks: z.array(curriculumLinkZodSchema).max(4).default([]),
  reviewFlag: z.enum(['OK', 'CHECK_AGE_FIT', 'CHECK_SENSITIVE_CONTENT', 'NOT_FOUND']),
  reviewReason: z.string().default(''),
  referenceUrls: z
    .array(
      z.object({
        title: z.string().default('출처'),
        url: z.string().default(''),
      }),
    )
    .optional()
    .default([]),
});

export const bookBatchReviewZodSchema = z.object({
  books: z.array(bookReviewItemZodSchema),
});

/**
 * Stage 2: 선택 도서 맞춤 독후활동지 생성 JSON Schema
 */
export const readingWorksheetJsonSchema = {
  type: 'object',
  properties: {
    worksheetTitle: {
      type: 'string',
      description: '학생의 흥미를 끄는 활동지 제목 (도서 주제가 드러나게)',
    },
    beforeReadingPrompt: {
      type: 'string',
      description: '읽기 전 책 표지·제목·경험을 바탕으로 생각을 여는 도입 발문 1개',
    },
    beforeReadingTranslation: {
      type: 'string',
      description: '이중언어 병기가 요청된 경우 읽기 전 발문의 외국어 번역 (요청 없으면 빈 문자열)',
    },
    duringReadingPrompts: {
      type: 'array',
      description: '책을 읽으며 표시하거나 메모해 둘 핵심 관찰 포인트 2~3개',
      items: { type: 'string' },
    },
    afterReadingQuestions: {
      type: 'array',
      description: '읽기 후 핵심 발문 2~3개 (내용 이해 → 공감/비판적 사고 → 교과/삶 연계 순서)',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string', description: '학생 눈높이에 맞춘 구체적 질문' },
          translatedQuestion: {
            type: 'string',
            description: '이중언어 병기가 요청된 경우 질문의 외국어 번역 (요청 없으면 빈 문자열)',
          },
          guidanceHint: { type: 'string', description: '답변 작성에 도움을 주는 짧은 생각 힌트' },
          boxHeightLines: {
            type: 'integer',
            description: '학생 기입 빈칸 줄 수 (저학년 3~4, 고학년·중등 4~6)',
          },
        },
        required: ['question', 'guidanceHint', 'boxHeightLines'],
      },
    },
    creativeActivity: {
      type: 'object',
      description: '학생이 창의적으로 표현하는 확장 활동 1개',
      properties: {
        title: { type: 'string', description: '창의 활동 제목 (예: 주인공에게 보내는 편지)' },
        instruction: { type: 'string', description: '학생이 바로 수행할 수 있는 친절한 활동 안내' },
        translatedInstruction: {
          type: 'string',
          description: '이중언어 병기가 요청된 경우 창의 활동 안내의 외국어 번역 (요청 없으면 빈 문자열)',
        },
        boxType: {
          type: 'string',
          enum: ['DRAW_AND_WRITE', 'LETTER', 'ALT_ENDING', 'MINDMAP', 'ESSAY'],
          description: '창의 표현 활동 박스 형식',
        },
      },
      required: ['title', 'instruction', 'boxType'],
    },
    teacherGuide: {
      type: 'object',
      description: '교사용 독서 수업 지도안',
      properties: {
        discussionPoints: {
          type: 'array',
          description: '학급 토론 또는 모둠 토의에 바로 활용할 수 있는 심화 발문 3개',
          items: { type: 'string' },
        },
        curriculumGoal: {
          type: 'string',
          description: '2022 개정 교육과정 연계 성취기준 또는 독서교육 수업 목표',
        },
        teachingTips: {
          type: 'string',
          description: '지도 시 유의할 점 및 학생 수준별 스캐폴딩 팁',
        },
      },
      required: ['discussionPoints', 'curriculumGoal', 'teachingTips'],
    },
  },
  required: [
    'worksheetTitle',
    'beforeReadingPrompt',
    'duringReadingPrompts',
    'afterReadingQuestions',
    'creativeActivity',
    'teacherGuide',
  ],
} as const;

export const readingWorksheetZodSchema = z.object({
  worksheetTitle: z.string().min(1),
  beforeReadingPrompt: z.string().min(1),
  beforeReadingTranslation: z.string().optional().default(''),
  duringReadingPrompts: z.array(z.string()).min(1).max(5),
  afterReadingQuestions: z
    .array(
      z.object({
        question: z.string().min(1),
        translatedQuestion: z.string().optional().default(''),
        guidanceHint: z.string().default(''),
        boxHeightLines: z.number().int().min(2).max(10).default(4),
      }),
    )
    .min(1)
    .max(5),
  creativeActivity: z.object({
    title: z.string().min(1),
    instruction: z.string().min(1),
    translatedInstruction: z.string().optional().default(''),
    boxType: z
      .enum(['DRAW_AND_WRITE', 'LETTER', 'ALT_ENDING', 'MINDMAP', 'ESSAY'])
      .default('DRAW_AND_WRITE'),
  }),
  teacherGuide: z.object({
    discussionPoints: z.array(z.string()).min(1).max(6),
    curriculumGoal: z.string().min(1),
    teachingTips: z.string().optional().default(''),
  }),
});

/**
 * Stage 2B: 한 학기 한 권 읽기(온책읽기) 차시별 수업 패키지 + 독서 퀴즈 + 독서 빙고 JSON Schema
 */
export const oneBookPackageJsonSchema = {
  type: 'object',
  properties: {
    unitTitle: {
      type: 'string',
      description: '온책읽기 프로젝트 단원명 (예: 함께 걷는 용기 — 『긴긴밤』 온책읽기 프로젝트)',
    },
    overview: {
      type: 'string',
      description: '전체 차시 수업 설계 방향과 교육적 기대 효과 2문장',
    },
    sessions: {
      type: 'array',
      description: '요청된 차시 수(4차시 또는 6차시)에 맞춘 읽기 전-중-후-표현·나눔 차시별 수업 계획',
      items: {
        type: 'object',
        properties: {
          sessionNo: { type: 'integer', description: '차시 번호 (1부터 시작)' },
          phase: {
            type: 'string',
            enum: ['읽기 전', '읽기 중', '읽기 후', '표현·나눔'],
            description: '온책읽기 단계',
          },
          title: { type: 'string', description: '차시 주제명' },
          objective: { type: 'string', description: '학습 목표 1문장' },
          mainActivity: { type: 'string', description: '학생 중심 주요 활동 내용 2~3문장' },
          materials: { type: 'string', description: '준비물 (예: 도서, 포스트잇, 활동지)' },
        },
        required: ['sessionNo', 'phase', 'title', 'objective', 'mainActivity', 'materials'],
      },
    },
    quizItems: {
      type: 'array',
      description: '학급 독서 골든벨용 OX 및 4지선다 퀴즈 6~8문항',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['OX', 'MCQ'], description: 'OX 퀴즈 또는 4지선다(MCQ)' },
          question: { type: 'string', description: '책의 핵심 내용을 확인하는 명확한 질문' },
          options: {
            type: 'array',
            description: 'MCQ인 경우 보기 4개, OX인 경우 ["O", "X"]',
            items: { type: 'string' },
          },
          answer: { type: 'string', description: '정답 (예: "O", "X", 또는 보기 번호/내용)' },
          explanation: { type: 'string', description: '교사용 정답 해설 1문장' },
        },
        required: ['type', 'question', 'options', 'answer', 'explanation'],
      },
    },
    bingoBoard: {
      type: 'object',
      description: '학급 독서 빙고판 (3x3은 9칸, 4x4는 16칸)',
      properties: {
        title: { type: 'string', description: '독서 빙고판 제목' },
        instruction: { type: 'string', description: '학생 활동 안내 1~2문장' },
        cells: {
          type: 'array',
          description: '도서 내용과 연결된 짧고 흥미로운 독서 미션/키워드 칸 (정확히 9개 또는 16개)',
          items: { type: 'string' },
        },
      },
      required: ['title', 'instruction', 'cells'],
    },
  },
  required: ['unitTitle', 'overview', 'sessions', 'quizItems', 'bingoBoard'],
} as const;

export const oneBookPackageZodSchema = z.object({
  unitTitle: z.string().min(1),
  overview: z.string().min(1),
  sessions: z
    .array(
      z.object({
        sessionNo: z.number().int().min(1),
        phase: z.enum(['읽기 전', '읽기 중', '읽기 후', '표현·나눔']),
        title: z.string().min(1),
        objective: z.string().min(1),
        mainActivity: z.string().min(1),
        materials: z.string().default('도서, 필기도구'),
      }),
    )
    .min(3)
    .max(8),
  quizItems: z
    .array(
      z.object({
        type: z.enum(['OX', 'MCQ']),
        question: z.string().min(1),
        options: z.array(z.string()).optional().default([]),
        answer: z.string().min(1),
        explanation: z.string().default(''),
      }),
    )
    .min(4)
    .max(12),
  bingoBoard: z.object({
    title: z.string().min(1),
    instruction: z.string().min(1),
    cells: z.array(z.string().min(1)).min(9).max(16),
  }),
});

export type Stage1BatchReviewPayload = z.infer<typeof bookBatchReviewZodSchema>;
export type Stage2WorksheetPayload = z.infer<typeof readingWorksheetZodSchema>;
export type Stage2BOneBookPayload = z.infer<typeof oneBookPackageZodSchema>;
