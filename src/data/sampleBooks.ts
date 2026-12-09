import type { BookReviewResult } from '../types/bookBridge';

/**
 * 초·중등 학교 도서관 신간 도서 신청 샘플 CSV
 * - 실존 한국 아동·청소년 인기 도서
 * - 기존 소장 도서 중복 테스트용 2권
 * - 신청 목록 내 중복(하이픈 변형 ISBN & 공백/판본 변형) 2권
 * - 가상의 미존재 도서 1권 (NOT_FOUND 환각 방지 시연용)
 */
export const SAMPLE_WISHLIST_CSV = `도서명,저자,출판사,ISBN,정가
긴긴밤,루리,문학동네,978-89-546-7715-8,12500
불편한 편의점,김호연,나무옆의자,978-89-97780-34-1,14000
이상한 과자 가게 전천당 1,히로시마 레이코,길벗스쿨,978-89-6222-941-7,12000
푸른 사자 와니니,이현,창비,978-89-364-4280-4,11800
"기후 위기, 지구를 구하는 101가지 방법",김현정,다림,978-89-6177-245-7,13500
마당을 나온 암탉,황선미,사계절,978-89-5828-641-7,11000
마당을  나온 암탉 (개정판),황선미,사계절,9788958286417,11000
아몬드,손원평,창비,978-89-364-3426-7,14000
어린이를 위한 AI와 알고리즘 이야기,박지훈,주니어김영사,978-89-349-9112-0,14500
고양이 해결사 깜냥 1,홍민정,창비,978-89-364-4787-8,11000
만복이네 떡집,김리리,비룡소,978-89-491-6140-2,10500
긴긴밤,루리,문학동네,9788954677158,12500
시간을 파는 상점,김선영,자음과모음,978-89-5707-657-6,13000
은하수 비밀 토끼의 우주 방정식 9999,가상작가,미존재출판사,979-11-99999-99-9,15000`;

export const SAMPLE_OWNED_CSV = `도서명,저자,출판사,ISBN
만복이네 떡집,김리리,비룡소,978-89-491-6140-2
시간을 파는 상점,김선영,자음과모음,9788957076576`;

/**
 * API 키 없이도 3-Tab 워크스페이스(선정 검토 테이블, 교과 큐레이션, 독후활동지 .hwpx/ZIP)를
 * 즉시 체험해 볼 수 있는 사전 검토 데모 결과 (샘플 도서 ID 기준)
 */
export const SAMPLE_DEMO_REVIEWS: Record<string, BookReviewResult> = {
  'book-1': {
    bookId: 'book-1',
    verificationStatus: 'VERIFIED',
    kdcCode: '800',
    kdcLabel: '800 문학',
    summary:
      '세상에 마지막 하나 남은 흰바위코뿔소 노든과 버려진 알에서 태어난 어린 펭귄이 바다를 향해 함께 걸어가는 연대와 성장의 동화입니다. 상실의 아픔을 딛고 서로의 빛이 되어 주는 깊은 울림을 전합니다.',
    recommendedGrades: '초등 4~6학년',
    curriculumLinks: [
      {
        subject: '국어',
        gradeUnit: '5학년 1학기 · 작품을 감상하고 인물의 삶 이해하기',
        connectionNote: '노든과 펭귄의 관계 변화와 대화를 중심으로 인물의 가치관을 깊이 탐구할 수 있습니다.',
      },
      {
        subject: '도덕',
        gradeUnit: '5학년 · 생명 존중과 공감하는 삶',
        connectionNote: '멸종 위기 동물과 서로 다른 존재 간의 연대를 통해 생명의 존엄성을 성찰합니다.',
      },
    ],
    reviewFlag: 'OK',
    reviewReason: '제21회 문학동네어린이문학상 대상 수상작으로, 초등 중·고학년 학급 온책읽기에 매우 적합합니다.',
    sourceCitations: [
      { title: '문학동네 도서 정보', url: 'https://www.munhak.com/' },
      { title: '알라딘 — 긴긴밤', url: 'https://www.aladin.co.kr/' },
    ],
  },
  'book-2': {
    bookId: 'book-2',
    verificationStatus: 'VERIFIED',
    summary:
      '청파동 골목의 작은 편의점에서 기억을 잃은 노숙인 독고가 야간 아르바이트를 시작하며, 저마다의 사연을 안고 살아가는 이웃들의 마음을 어루만지는 따뜻한 힐링 장편소설입니다.',
    recommendedGrades: '초등 6학년 ~ 중등 3학년',
    curriculumLinks: [
      {
        subject: '사회',
        gradeUnit: '중등 사회 · 지역 공동체와 더불어 사는 삶',
        connectionNote: '도시 골목 공동체 속 소외된 이웃과의 소통 및 사회적 연대의 의미를 토론하기 좋습니다.',
      },
      {
        subject: '국어',
        gradeUnit: '6학년 2학기 · 이야기 속 갈등 해결과 소통',
        connectionNote: '여러 인물의 시점에서 펼쳐지는 에피소드를 통해 공감적 듣기와 대화의 힘을 배웁니다.',
      },
    ],
    reviewFlag: 'CHECK_AGE_FIT',
    reviewReason: '초등 저·중학년보다는 초등 고학년~중학생 권장 도서입니다. 학교급 비치 서가 구분을 권장합니다.',
    sourceCitations: [
      { title: '교보문고 — 불편한 편의점', url: 'https://product.kyobobook.co.kr/' },
    ],
  },
  'book-3': {
    bookId: 'book-3',
    verificationStatus: 'VERIFIED',
    summary:
      '행운의 손님에게만 열리는 신비한 과자 가게 전천당에서 소원을 들어주는 과자를 둘러싸고 벌어지는 기묘하고 흥미진진한 판타지 동화입니다. 욕심과 책임의 경계를 재치 있게 풀어냅니다.',
    recommendedGrades: '초등 3~5학년',
    curriculumLinks: [
      {
        subject: '도덕',
        gradeUnit: '3~4학년 · 정직한 선택과 결과에 책임지기',
        connectionNote: '과자 사용 설명서를 지키지 않았을 때의 결과를 통해 절제와 책임의 가치를 익힙니다.',
      },
      {
        subject: '국어',
        gradeUnit: '4학년 1학기 · 이야기의 흐름 파악하고 이어 쓰기',
        connectionNote: '에피소드별 반전 구조를 활용해 새로운 과자 상상하기·대안 결말 쓰기 활동에 적합합니다.',
      },
    ],
    reviewFlag: 'OK',
    reviewReason: '초등 독서 입문자의 몰입도가 매우 높은 인기 시리즈 1권으로 학급문고 활용도가 높습니다.',
    sourceCitations: [
      { title: '길벗스쿨 — 전천당', url: 'https://www.gilbut.co.kr/' },
    ],
  },
  'book-4': {
    bookId: 'book-4',
    verificationStatus: 'VERIFIED',
    summary:
      '아프리카 초원에서 쫓겨난 작고 약한 암사자 와니니가 자신만의 무리를 이루고 스스로의 힘으로 살아가는 법을 배우는 모험 성장 동화입니다.',
    recommendedGrades: '초등 3~6학년',
    curriculumLinks: [
      {
        subject: '과학',
        gradeUnit: '5학년 2학기 · 생물과 환경 (먹이그물과 생태계)',
        connectionNote: '세렝게티 초원의 동식물 생태계와 먹이사슬을 생생한 이야기 속에서 이해할 수 있습니다.',
      },
      {
        subject: '도덕',
        gradeUnit: '4학년 · 어려움을 이겨 내는 용기와 협력',
        connectionNote: '약함을 인정하고 친구들과 협력하며 성장하는 리더십을 배울 수 있습니다.',
      },
    ],
    reviewFlag: 'OK',
    reviewReason: '문학적 완성도와 생태적 사실성이 균형을 이루며, 초등 중·고학년 필독서로 검증되었습니다.',
    sourceCitations: [
      { title: '창비 — 푸른 사자 와니니', url: 'https://www.changbi.com/' },
    ],
  },
  'book-5': {
    bookId: 'book-5',
    verificationStatus: 'VERIFIED',
    kdcCode: '400',
    kdcLabel: '400 과학',
    summary:
      '지구 온난화와 이상 기후의 원인을 어린이·청소년 눈높이에서 쉽게 설명하고, 일상·학교·지역사회에서 실천할 수 있는 탄소 중립 행동 수칙을 정리한 환경 교양서입니다.',
    recommendedGrades: '초등 4~6학년',
    curriculumLinks: [
      {
        subject: '과학',
        gradeUnit: '6학년 · 기후 변화와 지속 가능한 환경',
        connectionNote: '온실효과와 에너지 전환 개념을 생활 실천 프로젝트와 연결할 수 있습니다.',
      },
      {
        subject: '사회',
        gradeUnit: '5~6학년 · 환경 문제와 세계 시민의 역할',
        connectionNote: '기후 위기 대응을 위한 국제 협력과 학급 생태전환 활동의 참고 자료로 적합합니다.',
      },
    ],
    reviewFlag: 'OK',
    reviewReason: '생태전환교육 및 환경 프로젝트 수업의 참고 도서로 활용 가치가 높습니다.',
    sourceCitations: [
      { title: '예스24 도서 정보', url: 'https://www.yes24.com/' },
    ],
  },
  'book-6': {
    bookId: 'book-6',
    verificationStatus: 'VERIFIED',
    summary:
      '양계장 우리에서 벗어나 마당으로 나온 암탉 잎싹이 청둥오리 알을 품어 초록머리를 키워 내며 자유와 모성, 존재의 의미를 찾아가는 대한민국 대표 창작 동화입니다.',
    recommendedGrades: '초등 4~6학년',
    curriculumLinks: [
      {
        subject: '국어',
        gradeUnit: '5학년 2학기 · 인물의 성격과 주제 파악하기',
        connectionNote: '잎싹의 꿈과 선택이 불러온 갈등을 분석하며 주체적 삶의 의미를 탐구합니다.',
      },
      {
        subject: '도덕',
        gradeUnit: '5~6학년 · 다름의 존중과 진정한 용기',
        connectionNote: '다르다는 이유로 소외되는 존재를 포용하는 태도를 기를 수 있습니다.',
      },
    ],
    reviewFlag: 'OK',
    reviewReason: '장기간 검증된 교과 수록 명작으로, 도서관 복본 구비 및 학급문고에 적합합니다.',
    sourceCitations: [
      { title: '사계절출판사 — 마당을 나온 암탉', url: 'https://www.sakyejul.net/' },
    ],
  },
  'book-8': {
    bookId: 'book-8',
    verificationStatus: 'VERIFIED',
    summary:
      '감정을 느끼지 못하는 소년 윤재가 거친 상처를 지닌 소년 곤이와 만나 우정을 쌓으며, 타인의 아픔과 사랑이라는 감정을 배워 가는 청소년 성장 소설입니다.',
    recommendedGrades: '중등 1~3학년 · 고등',
    curriculumLinks: [
      {
        subject: '국어',
        gradeUnit: '중등 국어 · 현대 소설의 인물 형상화와 성장 서사',
        connectionNote: '편도체 크기라는 의학적 설정과 인물의 내면 변화를 문학적으로 분석합니다.',
      },
      {
        subject: '도덕',
        gradeUnit: '중등 도덕 · 타인에 대한 공감과 폭력 예방',
        connectionNote: '편견과 낙인이 한 사람에게 미치는 영향을 성찰하고 공감의 윤리를 토론합니다.',
      },
    ],
    reviewFlag: 'CHECK_SENSITIVE_CONTENT',
    reviewReason:
      '초반부에 묻지마 폭력 사건 등 충격적인 장면이 포함되어 있습니다. 초등학교보다는 중·고등 도서관 비치를 권장하며, 초등 고학년 열람 시 교사의 사전 안내가 필요합니다.',
    sourceCitations: [
      { title: '창비 — 아몬드', url: 'https://www.changbi.com/' },
    ],
  },
  'book-9': {
    bookId: 'book-9',
    verificationStatus: 'PARTIAL',
    kdcCode: '000',
    kdcLabel: '000 총류',
    summary:
      '생활 속 추천 시스템과 길 찾기 사례를 통해 인공지능과 알고리즘의 기본 원리를 어린이 눈높이로 풀어낸 디지털 리터러시 교양 도서입니다.',
    recommendedGrades: '초등 4~6학년',
    curriculumLinks: [
      {
        subject: '실과',
        gradeUnit: '5~6학년 실과 · 디지털 사회와 인공지능의 이해',
        connectionNote: '알고리즘 절차와 AI 윤리 단원의 도입 읽기 자료로 연결하기 좋습니다.',
      },
      {
        subject: '수학',
        gradeUnit: '5~6학년 수학 · 규칙 찾기 및 자료의 정리',
        connectionNote: '데이터 패턴 분류와 논리적 문제 해결 사고력을 키우는 데 도움이 됩니다.',
      },
    ],
    reviewFlag: 'OK',
    reviewReason: '디지털·AI 기초소양 교육과정과 직결되는 교양서입니다. 출판 최신판 여부만 최종 확인하세요.',
    sourceCitations: [
      { title: '국립중앙도서관 서지정보', url: 'https://www.nl.go.kr/' },
    ],
  },
  'book-10': {
    bookId: 'book-10',
    verificationStatus: 'VERIFIED',
    summary:
      '아파트 경비실에 머물게 된 당찬 길고양이 깜냥이 주민들의 크고 작은 고민을 유쾌하게 해결해 나가는 저학년 창작 동화입니다.',
    recommendedGrades: '초등 1~3학년',
    curriculumLinks: [
      {
        subject: '국어',
        gradeUnit: '2학년 1학기 · 인물의 마음을 짐작하며 읽기',
        connectionNote: '짧은 호흡의 재미있는 사건과 대화로 초등 저학년의 독서 자신감을 높여 줍니다.',
      },
      {
        subject: '창체',
        gradeUnit: '초등 저학년 · 이웃과 더불어 사는 배려 실천',
        connectionNote: '아파트 이웃과 경비 아저씨의 역할을 이해하고 감사하는 마음을 기릅니다.',
      },
    ],
    reviewFlag: 'OK',
    reviewReason: '초등 1~2학년 그림책에서 읽기책으로 넘어가는 징검다리 도서로 매우 적합합니다.',
    sourceCitations: [
      { title: '창비 — 고양이 해결사 깜냥', url: 'https://www.changbi.com/' },
    ],
  },
  'book-14': {
    bookId: 'book-14',
    verificationStatus: 'NOT_FOUND',
    summary:
      '검색 결과에서 실제 출판 정보 및 ISBN을 확인할 수 없습니다. 절판·미출간 도서이거나 오기된 도서명일 가능성이 있어 선정위원회의 직접 확인이 필요합니다.',
    recommendedGrades: '확인 불가',
    curriculumLinks: [],
    reviewFlag: 'NOT_FOUND',
    reviewReason: 'Google Search 및 서지 정보 미확인 — 줄거리 추정 생성을 차단하고 확인 필요로 표시했습니다.',
    sourceCitations: [],
  },
};
