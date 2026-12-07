import type {
  BookInputRow,
  BookReviewResult,
  ReadingWorksheet,
  TargetGradeGroup,
  WorksheetStyle,
} from '../../types/bookBridge';
import { runStage2WorksheetGeneration } from './geminiClient';

const STYLE_LABELS: Record<WorksheetStyle, string> = {
  QUESTION: '질문형 (핵심 이해 · 공감 · 비판적 사고 발문 중심)',
  CREATIVE: '창의형 (상상력 확장 · 편지/대안결말/표현 활동 중심)',
  CURRICULUM: '교과연계형 (2022 개정 교육과정 단원 성취기준과 삶 연결 중심)',
};

export function isLowerElementaryGrade(grade: TargetGradeGroup): boolean {
  return grade === '초등 저(1~2)';
}

export function buildReadingWorksheetPrompt(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  targetGrade: TargetGradeGroup,
  activityStyle: WorksheetStyle,
): string {
  const curriculumSummary =
    review?.curriculumLinks && review.curriculumLinks.length > 0
      ? review.curriculumLinks
          .map((c) => `- [${c.subject}] ${c.gradeUnit}: ${c.connectionNote}`)
          .join('\n')
      : '- 범교과 독서 · 인문소양 함양';

  const gradeGuidance = isLowerElementaryGrade(targetGrade)
    ? `대상은 초등학교 저학년(1~2학년)입니다.
- 쉽고 다정한 구어체("~해 볼까요?", "~은 어떤 마음이었을까요?")를 사용하세요.
- afterReadingQuestions는 2개, 각 boxHeightLines는 3~4줄로 부담 없이 구성하세요.
- creativeActivity의 boxType은 "DRAW_AND_WRITE" 또는 "LETTER"를 우선 선택해 그림과 짧은 글로 표현하게 하세요.`
    : targetGrade === '초등 중(3~4)'
      ? `대상은 초등학교 중학년(3~4학년)입니다.
- 인물의 감정 변화와 사건의 인과를 묻는 친절한 발문을 작성하세요.
- afterReadingQuestions는 3개, 각 boxHeightLines는 4줄 내외로 구성하세요.`
      : `대상은 ${targetGrade} 학생입니다.
- 단순 줄거리 요약 대신 비판적 사고, 근거 제시, 사회·과학·도덕 교과 개념과 연결된 심화 발문을 작성하세요.
- afterReadingQuestions는 3개, 각 boxHeightLines는 4~6줄로 충분한 논술 공간을 설계하세요.
- creativeActivity는 "ALT_ENDING", "LETTER", "MINDMAP", "ESSAY" 중 책의 성격에 가장 어울리는 형식을 선택하세요.`;

  return `당신은 대한민국 학교 현장에서 독서 수업을 설계하는 전문 사서교사·수석교사입니다.
아래 도서를 읽은 학생들이 A4 1~2쪽 분량으로 바로 활동할 수 있는 맞춤형 독후활동지와 교사용 지도안을 JSON 스키마로 작성해 주세요.

[도서 정보]
- 도서명: ${book.title}
- 저자: ${book.author || '미상'}
- 출판사: ${book.publisher || '미상'}
- 핵심 소개: ${review?.summary || '도서 핵심 주제와 인물을 중심으로 독서활동을 구성하세요.'}
- 권장 학년: ${review?.recommendedGrades || targetGrade}
- 2022 개정 교육과정 연계:
${curriculumSummary}

[활동지 설계 조건]
- 대상 학년군: ${targetGrade}
- 활동 스타일: ${STYLE_LABELS[activityStyle]}
${gradeGuidance}

[주의사항]
- 흔하고 기계적인 "줄거리를 쓰세요 / 느낀 점을 쓰세요" 문항은 피하고, 이 책의 고유한 소재·인물·주제가 살아 있는 질문을 만드세요.
- 교사용 지도안(teacherGuide)에는 학급 토론 발문 3개, 2022 개정 교육과정 연계 수업 목표, 학생 지도 팁을 구체적으로 담아 주세요.`;
}

export async function generateReadingWorksheet(
  apiKey: string,
  book: BookInputRow,
  review: BookReviewResult | undefined,
  targetGrade: TargetGradeGroup,
  activityStyle: WorksheetStyle,
): Promise<ReadingWorksheet> {
  const prompt = buildReadingWorksheetPrompt(book, review, targetGrade, activityStyle);
  const payload = await runStage2WorksheetGeneration(apiKey, prompt);

  return {
    bookId: book.id,
    worksheetTitle: payload.worksheetTitle,
    targetGrade,
    activityStyle,
    beforeReadingPrompt: payload.beforeReadingPrompt,
    duringReadingPrompts: payload.duringReadingPrompts,
    afterReadingQuestions: payload.afterReadingQuestions,
    creativeActivity: payload.creativeActivity,
    teacherGuide: {
      discussionPoints: payload.teacherGuide.discussionPoints,
      curriculumGoal: payload.teacherGuide.curriculumGoal,
      teachingTips: payload.teacherGuide.teachingTips,
    },
    generatedAt: new Date().toISOString(),
  };
}

/**
 * API 키가 없거나 체험 모드일 때 즉시 편집·.hwpx 출력을 테스트할 수 있는 고품질 로컬 템플릿 생성기
 */
export function buildOfflineFallbackWorksheet(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  targetGrade: TargetGradeGroup,
  activityStyle: WorksheetStyle,
): ReadingWorksheet {
  const lower = isLowerElementaryGrade(targetGrade);
  const primaryLink = review?.curriculumLinks?.[0];
  const subjectText = primaryLink ? `[${primaryLink.subject}] ${primaryLink.gradeUnit}` : '국어 · 독서와 삶';

  if (lower) {
    return {
      bookId: book.id,
      worksheetTitle: `『${book.title}』 마음 톡톡 독후활동지`,
      targetGrade,
      activityStyle,
      beforeReadingPrompt: `책 표지의 그림과 제목 『${book.title}』을 살펴보며, 어떤 이야기가 펼쳐질지 상상해 적어 보세요.`,
      duringReadingPrompts: [
        '가장 재미있거나 마음이 따뜻했던 장면에 작은 표시를 해 두세요.',
        '주인공이 기쁘거나 속상했던 순간을 찾아보세요.',
      ],
      afterReadingQuestions: [
        {
          question: `『${book.title}』에서 가장 기억에 남는 장면은 무엇인가요? 왜 그 장면이 떠올랐나요?`,
          guidanceHint: '누가 무엇을 했는지, 내가 어떤 기분이 들었는지 함께 써 보아요.',
          boxHeightLines: 3,
        },
        {
          question: '내가 책 속 주인공의 친구라면 어떤 응원의 말을 건네고 싶나요?',
          guidanceHint: '따뜻한 한마디와 그 이유를 짧게 적어 보아요.',
          boxHeightLines: 3,
        },
      ],
      creativeActivity: {
        title: '가장 마음에 남은 장면 그리기 & 한 줄 이야기',
        instruction: `『${book.title}』에서 가장 오래 기억하고 싶은 장면을 정성껏 그리고, 아래에 그림을 설명하는 한두 문장을 써 보세요.`,
        boxType: 'DRAW_AND_WRITE',
      },
      teacherGuide: {
        discussionPoints: [
          `책 표지를 보고 예상했던 이야기와 실제 『${book.title}』의 내용은 어떻게 같고 달랐나요?`,
          '주인공의 마음이 가장 크게 변한 순간은 언제였는지 함께 찾아볼까요?',
          '우리 반이나 가족 사이에서 이 책처럼 마음을 나누었던 경험이 있나요?',
        ],
        curriculumGoal: `${subjectText} — 이야기를 읽고 인물의 마음과 행동을 자신의 경험과 관련지어 표현할 수 있다.`,
        teachingTips: '글쓰기를 부담스러워하는 저학년 학생에게는 그림을 먼저 그린 뒤 말로 설명하고 핵심 낱말만 적도록 격려해 주세요.',
      },
      generatedAt: new Date().toISOString(),
    };
  }

  return {
    bookId: book.id,
    worksheetTitle:
      activityStyle === 'CURRICULUM'
        ? `『${book.title}』 교과 연계 탐구 독후활동지`
        : activityStyle === 'CREATIVE'
          ? `『${book.title}』 상상 확장 창의 독후활동지`
          : `『${book.title}』 깊이 읽기 질문 독후활동지`,
    targetGrade,
    activityStyle,
    beforeReadingPrompt: `제목 『${book.title}』과 저자(${book.author || '작가'})의 소개를 보며, 이 책이 우리에게 던질 핵심 질문은 무엇일지 예상해 보세요.`,
    duringReadingPrompts: [
      '인물의 선택이나 작가가 강조하는 핵심 근거가 드러나는 문장에 밑줄을 그어 보세요.',
      primaryLink
        ? `${primaryLink.subject} 수업에서 배운 내용(${primaryLink.gradeUnit})과 연결되는 지점을 메모해 보세요.`
        : '내가 이미 알고 있던 생각과 다르거나 새롭게 알게 된 사실을 표시해 보세요.',
      '친구들과 함께 토론해 보고 싶은 궁금한 질문을 하나 적어 두세요.',
    ],
    afterReadingQuestions: [
      {
        question: `『${book.title}』에서 가장 중요한 전환점이 된 사건(또는 핵심 주장)은 무엇이며, 그로 인해 어떤 변화가 일어났나요?`,
        guidanceHint: '책 속의 구체적인 장면이나 근거를 하나 이상 들어 정리해 보세요.',
        boxHeightLines: 5,
      },
      {
        question: '책 속 인물의 선택(또는 작가가 제시한 해법)에 동의하는 부분과 다르게 생각하는 부분을 비교해 써 보세요.',
        guidanceHint: '나라면 어떤 결정을 내렸을지 근거와 함께 서술해 보세요.',
        boxHeightLines: 5,
      },
      {
        question: primaryLink
          ? `${primaryLink.subject}(${primaryLink.gradeUnit}) 관점에서 볼 때, 이 책이 오늘날 우리 학교·사회에 전하는 메시지는 무엇인가요?`
          : '이 책을 읽고 난 뒤 나의 일상이나 우리 공동체에서 실천해 보고 싶은 작은 변화는 무엇인가요?',
        guidanceHint: '교과 개념이나 주변의 실제 사례와 연결하면 더욱 깊이 있는 글이 됩니다.',
        boxHeightLines: 5,
      },
    ],
    creativeActivity: {
      title:
        activityStyle === 'CREATIVE'
          ? '또 다른 결말 쓰기 또는 인물에게 보내는 편지'
          : '핵심 개념 마인드맵 & 한 줄 추천 서평',
      instruction:
        activityStyle === 'CREATIVE'
          ? `『${book.title}』의 결정적 순간으로 돌아가 다른 선택을 했다면 이야기가 어떻게 달라졌을지 대안 결말을 쓰거나, 인물에게 진심이 담긴 편지를 작성해 보세요.`
          : `『${book.title}』의 핵심 키워드 3~5개를 연결해 생각을 시각화하고, 도서관 게시판에 붙일 우리 반 추천 서평을 작성해 보세요.`,
      boxType: activityStyle === 'CREATIVE' ? 'ALT_ENDING' : 'MINDMAP',
    },
    teacherGuide: {
      discussionPoints: [
        `『${book.title}』에서 가장 논쟁적이거나 의견이 갈릴 수 있는 장면은 어디인가요?`,
        primaryLink
          ? `${primaryLink.subject} 단원(${primaryLink.gradeUnit})의 핵심 개념이 책 속에서 어떻게 구체화되었나요?`
          : '작가가 독자에게 꼭 전하고자 했던 핵심 가치는 무엇이라고 생각하나요?',
        '이 책의 내용을 바탕으로 우리 학급에서 실천할 수 있는 프로젝트나 약속을 정한다면 무엇이 좋을까요?',
      ],
      curriculumGoal: `${subjectText} — 도서의 핵심 주제와 관점을 비판적으로 해석하고, 교과 지식 및 자신의 삶과 연결해 논리적으로 표현할 수 있다.`,
      teachingTips:
        '모둠별로 서로 다른 읽기 중 메모를 공유한 뒤 3번 심화 문항을 작성하면, 독해 편차가 있는 학생들도 풍부한 근거를 마련할 수 있습니다.',
    },
    generatedAt: new Date().toISOString(),
  };
}
