import type {
  BookInputRow,
  BookReviewResult,
  OneBookPackage,
  OneBookSession,
  ReadingQuizItem,
  TargetGradeGroup,
} from '../../types/bookBridge';
import { runStage2BOneBookGeneration } from './geminiClient';

export function buildOneBookPackagePrompt(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  targetGrade: TargetGradeGroup,
  sessionCount: 4 | 6,
  bingoSize: 3 | 4,
): string {
  const cellTotal = bingoSize * bingoSize;
  const curriculumSummary =
    review?.curriculumLinks && review.curriculumLinks.length > 0
      ? review.curriculumLinks
          .map((c) => `- [${c.subject}] ${c.gradeUnit}: ${c.connectionNote}`)
          .join('\n')
      : '- 국어 · 한 학기 한 권 읽기(온책읽기) 프로젝트';

  return `당신은 대한민국 학교 현장에서 '한 학기 한 권 읽기(온책읽기)' 수업을 설계하는 전문 교사입니다.
아래 도서 1권으로 학급 전체가 함께 읽고 탐구할 수 있는 **${sessionCount}차시 수업 계획표**, **학급 독서 골든벨 퀴즈(6문항)**, **${bingoSize}×${bingoSize} 독서 빙고판(${cellTotal}칸)**을 JSON 스키마로 작성해 주세요.

[도서 정보]
- 도서명: ${book.title}
- 저자: ${book.author || '미상'}
- 출판사: ${book.publisher || '미상'}
- 핵심 소개: ${review?.summary || '도서의 인물, 사건, 주제를 중심으로 한 학기 한 권 읽기 수업을 설계하세요.'}
- 대상 학년군: ${targetGrade}
- 2022 개정 교육과정 연계:
${curriculumSummary}

[세부 설계 요구]
1. sessions: 정확히 ${sessionCount}개 차시로 구성하며, phase는 ["읽기 전", "읽기 중", "읽기 후", "표현·나눔"] 흐름을 자연스럽게 배분하세요.
2. quizItems: OX 퀴즈 3문항 + 4지선다(MCQ) 3문항 이상(총 6~8문항)을 작성하세요. OX는 options를 ["O", "X"]로, MCQ는 보기 4개를 제시하고, 교사용 해설(explanation)을 명확히 적으세요.
3. bingoBoard: cells 배열에 정확히 ${cellTotal}개의 짧고 구체적인 독서 미션·키워드(각 8~18자 내외)를 넣으세요. (예: "인물에게 응원 쪽지 쓰기", "인상 깊은 문장 낭독하기" 등 이 책의 주제와 맞물리게 작성)`;
}

function padBingoCells(cells: string[], targetCount: number, bookTitle: string): string[] {
  const fallbackPool = [
    '가장 기억에 남는 장면 찾기',
    '주인공 마음 한 줄 요약',
    '새로 알게 된 낱말 적기',
    '친구에게 질문 1개 만들기',
    '인상 깊은 문장 소리 내어 읽기',
    '표지 그림과 제목 비교하기',
    '나라면 어떤 선택을 할까 쓰기',
    '인물에게 응원 쪽지 쓰기',
    '책 속 핵심 키워드 3개 뽑기',
    '가장 궁금한 장면 포스트잇 붙이기',
    '교과 수업 내용과 연결해 보기',
    '다른 결말 한 문장 상상하기',
    '추천 한 줄 서평 쓰기',
    '친구와 인상 깊은 장면 나누기',
    '책 속 갈등 원인 정리하기',
    `『${bookTitle}』 별점과 이유 쓰기`,
  ];

  const normalized = cells.slice(0, targetCount);
  let idx = 0;
  while (normalized.length < targetCount) {
    normalized.push(fallbackPool[idx % fallbackPool.length]);
    idx += 1;
  }
  return normalized;
}

export async function generateOneBookPackage(
  apiKey: string,
  book: BookInputRow,
  review: BookReviewResult | undefined,
  targetGrade: TargetGradeGroup,
  sessionCount: 4 | 6,
  bingoSize: 3 | 4,
): Promise<OneBookPackage> {
  const prompt = buildOneBookPackagePrompt(book, review, targetGrade, sessionCount, bingoSize);
  const payload = await runStage2BOneBookGeneration(apiKey, prompt);
  const targetCellCount = bingoSize * bingoSize;

  return {
    bookId: book.id,
    targetGrade,
    sessionCount,
    unitTitle: payload.unitTitle,
    overview: payload.overview,
    sessions: payload.sessions.slice(0, sessionCount).map((s, idx) => ({
      ...s,
      sessionNo: idx + 1,
    })),
    quizItems: payload.quizItems.map((q) => ({
      ...q,
      options: q.type === 'OX' ? ['O', 'X'] : q.options && q.options.length > 0 ? q.options : [],
    })),
    bingoBoard: {
      size: bingoSize,
      title: payload.bingoBoard.title,
      instruction: payload.bingoBoard.instruction,
      cells: padBingoCells(payload.bingoBoard.cells, targetCellCount, book.title),
    },
    generatedAt: new Date().toISOString(),
  };
}

/**
 * API 키 없이도 온책읽기 차시표 · 퀴즈 · 빙고판 편집 및 .hwpx/A4 출력을 즉시 체험할 수 있는 로컬 템플릿 생성기
 */
export function buildOfflineFallbackOneBookPackage(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  targetGrade: TargetGradeGroup,
  sessionCount: 4 | 6,
  bingoSize: 3 | 4,
): OneBookPackage {
  const primaryLink = review?.curriculumLinks?.[0];
  const subj = primaryLink ? `${primaryLink.subject}(${primaryLink.gradeUnit})` : '국어 · 온책읽기';

  const base4Sessions: OneBookSession[] = [
    {
      sessionNo: 1,
      phase: '읽기 전',
      title: '표지 탐색 & 책 속으로 첫걸음',
      objective: `『${book.title}』의 표지·제목·차례를 살펴보고 이야기의 배경과 핵심 질문을 예상할 수 있다.`,
      mainActivity:
        '짝과 함께 책 표지의 시각적 단서를 찾아 메모하고, "이 책에서 꼭 확인하고 싶은 질문 1가지"를 칠판 질문 보드에 붙입니다.',
      materials: '도서, 포스트잇, 질문 보드',
    },
    {
      sessionNo: 2,
      phase: '읽기 중',
      title: '함께 읽기 & 생각 흔적 남기기',
      objective: '핵심 사건과 인물의 감정 변화가 드러나는 구절을 찾으며 깊이 읽을 수 있다.',
      mainActivity:
        '교사 낭독과 개별 묵독을 번갈아 진행하며, 마음이 움직인 문장·궁금한 장면·교과 개념과 연결되는 부분에 색깔별 포스트잇을 붙입니다.',
      materials: '도서, 3색 포스트잇, 읽기 메모지',
    },
    {
      sessionNo: 3,
      phase: '읽기 후',
      title: '하브루타 질문 토론 & 독서 골든벨',
      objective: '모둠 토의와 독서 퀴즈를 통해 작품의 주제와 인물의 선택을 다각도로 해석할 수 있다.',
      mainActivity:
        '읽기 중 만든 질문으로 모둠 토의를 진행한 뒤, 학급 전체 독서 골든벨 퀴즈로 핵심 내용을 즐겁게 정리합니다.',
      materials: '화이트보드, 골든벨 퀴즈지',
    },
    {
      sessionNo: 4,
      phase: '표현·나눔',
      title: '창의 표현 활동 & 도서관 추천 카드 전시',
      objective: '책의 메시지를 삶과 연결해 창의적으로 표현하고 친구들과 감상을 나눌 수 있다.',
      mainActivity:
        '주인공에게 편지 쓰기·대안 결말 창작·한 줄 서평 카드 제작 중 하나를 선택해 완성하고 학급 독서 게시판에 전시합니다.',
      materials: '독후활동지, 색연필, 전시용 집게',
    },
  ];

  const extra2Sessions: OneBookSession[] = [
    {
      sessionNo: 3,
      phase: '읽기 중',
      title: '인물 관계도 & 갈등 지도 그리기',
      objective: '중반부 핵심 갈등의 원인과 인물 간의 관계를 시각적으로 정리할 수 있다.',
      mainActivity:
        '모둠별로 인물 관계도와 감정 곡선을 큰 도화지에 그려 보며, 각 인물의 입장을 1분 역할 인터뷰로 발표합니다.',
      materials: '도서, 4절 도화지, 사인펜',
    },
    {
      sessionNo: 5,
      phase: '읽기 후',
      title: `${primaryLink?.subject ?? '교과'} 연계 프로젝트 탐구`,
      objective: `${subj} 단원의 핵심 개념을 책 속 사례와 연결해 실천 방안을 제안할 수 있다.`,
      mainActivity:
        '책이 던지는 사회적·과학적·도덕적 질문을 교과서 내용과 비교 탐구하고, 우리 반 실천 약속 포스터를 만듭니다.',
      materials: '교과서, 태블릿(자료조사), 프로젝트 활동지',
    },
  ];

  const sessions: OneBookSession[] =
    sessionCount === 6
      ? [
          base4Sessions[0],
          base4Sessions[1],
          extra2Sessions[0],
          { ...base4Sessions[2], sessionNo: 4 },
          extra2Sessions[1],
          { ...base4Sessions[3], sessionNo: 6 },
        ]
      : base4Sessions;

  const quizItems: ReadingQuizItem[] = [
    {
      type: 'OX',
      question: `『${book.title}』은(는) ${book.author || '작가'}이(가) 쓰고 ${book.publisher || '출판사'}에서 펴낸 책이다.`,
      options: ['O', 'X'],
      answer: 'O',
      explanation: '책의 표지와 판권 면에서 저자와 출판사 정보를 확인하는 기초 문항입니다.',
    },
    {
      type: 'OX',
      question: `이 책의 주인공은 처음부터 끝까지 아무런 갈등이나 어려움 없이 목표를 이룬다.`,
      options: ['O', 'X'],
      answer: 'X',
      explanation: '인물이 겪는 갈등과 이를 극복하는 과정이 작품의 핵심 서사를 이룹니다.',
    },
    {
      type: 'OX',
      question: `『${book.title}』에서 다루는 주제는 우리 학교의 ${primaryLink?.subject ?? '국어'} 수업 내용과 연결해 탐구할 수 있다.`,
      options: ['O', 'X'],
      answer: 'O',
      explanation: `${subj} 단원과 연계해 독서 토론 및 프로젝트 활동으로 확장할 수 있습니다.`,
    },
    {
      type: 'MCQ',
      question: `『${book.title}』을(를) 읽기 전에 책 표지와 제목을 살피는 활동의 가장 큰 목적은 무엇인가요?`,
      options: [
        '① 책의 쪽수를 정확히 외우기 위해서',
        '② 배경지식을 떠올리고 읽고 싶은 질문을 만들기 위해서',
        '③ 책의 결말을 미리 맞혀서 읽지 않기 위해서',
        '④ 출판사 주소를 암기하기 위해서',
      ],
      answer: '② 배경지식을 떠올리고 읽고 싶은 질문을 만들기 위해서',
      explanation: '읽기 전 예측하기 활동은 능동적인 독서 태도와 집중력을 높여 줍니다.',
    },
    {
      type: 'MCQ',
      question: `이 책을 읽으며 모둠 토론 주제로 삼기에 가장 알맞은 질문은 무엇인가요?`,
      options: [
        '① 책 표지는 모두 몇 가지 색깔로 인쇄되었나요?',
        '② 책 속 인물의 선택이 옳았는지 근거를 들어 이야기해 볼까요?',
        '③ 이 책의 글자 크기는 몇 포인트인가요?',
        '④ 첫 번째 문장에 들어간 낱말은 모두 몇 개인가요?',
      ],
      answer: '② 책 속 인물의 선택이 옳았는지 근거를 들어 이야기해 볼까요?',
      explanation: '답이 하나로 정해지지 않은 열린 질문(비판적·가치 판단 질문)이 좋은 토론을 이끕니다.',
    },
    {
      type: 'MCQ',
      question: `『${book.title}』을(를) 다 읽은 뒤 친구에게 추천할 때 꼭 포함하면 좋은 내용은 무엇인가요?`,
      options: [
        '① 책의 모든 결말을 처음부터 끝까지 스포일러하기',
        '② 인상 깊었던 장면과 내가 추천하는 이유 한두 가지',
        '③ 책의 무게와 종이 두께만 적기',
        '④ 책과 상관없는 좋아하는 음식 이야기',
      ],
      answer: '② 인상 깊었던 장면과 내가 추천하는 이유 한두 가지',
      explanation: '핵심 매력과 독자의 진솔한 감상을 담되 결말을 가려 주면 좋은 추천사가 됩니다.',
    },
  ];

  const bingoCellsPool = [
    '표지 보고 내용 예상하기',
    '가장 울림 있던 문장 필사',
    '주인공 감정 변화 3단계',
    '인물에게 응원 편지 쓰기',
    '궁금한 질문 2개 만들기',
    '새로 배운 어휘 뜻 찾기',
    '가장 용기 있던 장면 찾기',
    `${primaryLink?.subject ?? '교과'} 수업과 연결 포인트`,
    '친구와 인상 깊은 장면 나누기',
    '내가 주인공이라면? 선택 쓰기',
    '책 속 갈등 원인 한 줄 정리',
    '또 다른 결말 상상해 쓰기',
    '핵심 키워드 3개 마인드맵',
    '장면 하나 정해 4컷 만화',
    '도서관 게시판 한 줄 서평',
    '책 속 인물을 인터뷰한다면?',
  ];

  const targetCount = bingoSize * bingoSize;

  return {
    bookId: book.id,
    targetGrade,
    sessionCount,
    unitTitle: `『${book.title}』 한 학기 한 권 읽기(${sessionCount}차시) 프로젝트`,
    overview: `${targetGrade} 학생이 『${book.title}』을(를) 온전히 읽고 ${subj} 성취기준과 연결해 질문·토론·창의 표현까지 완주하도록 설계된 ${sessionCount}차시 온책읽기 패키지입니다.`,
    sessions,
    quizItems,
    bingoBoard: {
      size: bingoSize,
      title: `『${book.title}』 학급 독서 빙고 (${bingoSize}×${bingoSize})`,
      instruction: `책을 읽고 칸에 적힌 독서 미션을 완료할 때마다 색칠하거나 서명을 받으세요. 가로·세로·대각선으로 ${bingoSize === 3 ? '2줄' : '3줄'} 빙고를 완성해 봅시다!`,
      cells: bingoCellsPool.slice(0, targetCount),
    },
    generatedAt: new Date().toISOString(),
  };
}
