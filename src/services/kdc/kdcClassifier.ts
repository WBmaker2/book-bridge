import type {
  BookInputRow,
  BookReviewResult,
  KdcMajorCode,
} from '../../types/bookBridge';

export interface KdcCategoryMeta {
  code: KdcMajorCode;
  name: string;
  shortLabel: string;
  color: string;
  bgTint: string;
}

export const KDC_CATEGORIES: KdcCategoryMeta[] = [
  { code: '000', name: '총류', shortLabel: '000 총류', color: '#475569', bgTint: '#F1F5F9' },
  { code: '100', name: '철학', shortLabel: '100 철학', color: '#7C3AED', bgTint: '#F5F3FF' },
  { code: '200', name: '종교', shortLabel: '200 종교', color: '#9333EA', bgTint: '#FAF5FF' },
  { code: '300', name: '사회과학', shortLabel: '300 사회', color: '#0369A1', bgTint: '#F0F9FF' },
  { code: '400', name: '자연과학', shortLabel: '400 과학', color: '#047857', bgTint: '#ECFDF5' },
  { code: '500', name: '기술과학', shortLabel: '500 기술', color: '#B45309', bgTint: '#FFFBEB' },
  { code: '600', name: '예술', shortLabel: '600 예술', color: '#BE185D', bgTint: '#FDF2F8' },
  { code: '700', name: '언어', shortLabel: '700 언어', color: '#0F766E', bgTint: '#F0FDFA' },
  { code: '800', name: '문학', shortLabel: '800 문학', color: '#1B5E4B', bgTint: '#E8F3EE' },
  { code: '900', name: '역사', shortLabel: '900 역사', color: '#9A3412', bgTint: '#FFF7ED' },
];

export const KDC_META_MAP: Record<KdcMajorCode, KdcCategoryMeta> = Object.fromEntries(
  KDC_CATEGORIES.map((c) => [c.code, c]),
) as Record<KdcMajorCode, KdcCategoryMeta>;

export function getKdcMeta(code: KdcMajorCode): KdcCategoryMeta {
  return KDC_META_MAP[code];
}

/**
 * 도서 서지 정보 및 Stage 1 검토 결과에서 KDC 10대 분류 코드를 결정합니다.
 * - 모델이 kdcCode를 명시한 경우 우선 사용
 * - 캐시된 구버전 데이터나 샘플 데이터는 제목/줄거리/연계 교과 키워드로 결정론적 보완
 */
export function resolveBookKdc(
  book: Pick<BookInputRow, 'title' | 'author' | 'publisher'>,
  review?: Pick<BookReviewResult, 'kdcCode' | 'summary' | 'curriculumLinks'>,
): KdcCategoryMeta {
  if (review?.kdcCode && KDC_META_MAP[review.kdcCode]) {
    return KDC_META_MAP[review.kdcCode];
  }

  const text = [
    book.title,
    review?.summary ?? '',
    ...(review?.curriculumLinks?.map((c) => `${c.subject} ${c.gradeUnit}`) ?? []),
  ].join(' ');

  // 000 총류 (AI, 코딩, 알고리즘, 도서관, 백과사전, 미디어 리터러시)
  if (/(인공지능|알고리즘|코딩|컴퓨터|프로그래밍|디지털|데이터|도서관|백과|미디어\s*리터러시|AI)/i.test(text)) {
    return KDC_META_MAP['000'];
  }
  // 400 자연과학 (기후, 우주, 수학, 물리, 화학, 생물, 지구, 생태계)
  if (/(기후\s*위기|지구\s*온난화|탄소|우주|행성|태양계|수학|확률|물리|화학|생물|공룡|과학|식물|동물\s*도감|실험)/.test(text)) {
    // 단, 동화/소설이 명시된 경우는 문학(800) 우선
    if (!/(동화|장편소설|창작\s*동화|성장\s*소설|판타지)/.test(review?.summary ?? '')) {
      return KDC_META_MAP['400'];
    }
  }
  // 900 역사 (한국사, 세계사, 조선, 삼국, 위인, 지리, 문화유산)
  if (/(역사|한국사|세계사|조선|고려|삼국|독립운동|문화유산|지리|탐험기)/.test(text)) {
    return KDC_META_MAP['900'];
  }
  // 500 기술과학 (발명, 로봇, 건축, 요리, 의학, 에너지 기술)
  if (/(발명|로봇|건축|요리|의학|기계|공학|농업|에너지\s*기술|실과)/.test(text)) {
    return KDC_META_MAP['500'];
  }
  // 300 사회과학 (경제, 법, 정치, 인권, 민주주의, 직업, 진로, 사회)
  if (/(경제|금융|법률|헌법|민주주의|인권|정치|진로|직업|교육|사회\s*교양)/.test(text)) {
    if (!/(소설|동화|그림책|시집)/.test(review?.summary ?? '')) {
      return KDC_META_MAP['300'];
    }
  }
  // 600 예술 (미술, 음악, 명화, 영화, 사진, 스포츠, 체육)
  if (/(미술|명화|음악|오케스트라|영화|사진|디자인|건축\s*예술|스포츠|체육)/.test(text)) {
    return KDC_META_MAP['600'];
  }
  // 700 언어 (한글, 맞춤법, 어휘, 속담, 영어, 국어사전, 글쓰기)
  if (/(맞춤법|어휘력|속담|고사성어|한자|영어\s*회화|문법|사전)/.test(text)) {
    return KDC_META_MAP['700'];
  }
  // 100 철학 (철학, 심리, 감정, 윤리, 생각법)
  if (/(철학|심리학|윤리학|논리학|생각\s*수업|마음\s*공부)/.test(text)) {
    return KDC_META_MAP['100'];
  }
  // 200 종교 (신화, 종교)
  if (/(종교|그리스\s*로마\s*신화|불교|기독교)/.test(text)) {
    return KDC_META_MAP['200'];
  }

  // 기본: 문학(800) 또는 교과 기반 보조
  const primarySubj = review?.curriculumLinks?.[0]?.subject ?? '';
  if (primarySubj.includes('과학') || primarySubj.includes('수학')) return KDC_META_MAP['400'];
  if (primarySubj.includes('사회')) return KDC_META_MAP['300'];
  if (primarySubj.includes('실과') || primarySubj.includes('기술')) return KDC_META_MAP['500'];
  if (primarySubj.includes('예체능') || primarySubj.includes('미술') || primarySubj.includes('음악')) {
    return KDC_META_MAP['600'];
  }

  return KDC_META_MAP['800'];
}

export interface KdcDistributionItem {
  meta: KdcCategoryMeta;
  bookCount: number;
  copyCount: number;
  ratioPercent: number;
}

export interface KdcBalanceSummary {
  totalBooks: number;
  totalCopies: number;
  items: KdcDistributionItem[];
  literatureRatioPercent: number;
  imbalanceWarning: string | null;
}

export function summarizeKdcDistribution(
  entries: Array<{
    book: BookInputRow;
    review?: BookReviewResult;
    quantity?: number;
  }>,
): KdcBalanceSummary {
  const counts = new Map<KdcMajorCode, { books: number; copies: number }>();
  let totalBooks = 0;
  let totalCopies = 0;

  for (const entry of entries) {
    const kdc = resolveBookKdc(entry.book, entry.review);
    const qty = Math.max(1, entry.quantity ?? 1);
    const cur = counts.get(kdc.code) ?? { books: 0, copies: 0 };
    cur.books += 1;
    cur.copies += qty;
    counts.set(kdc.code, cur);
    totalBooks += 1;
    totalCopies += qty;
  }

  const items: KdcDistributionItem[] = KDC_CATEGORIES.map((meta) => {
    const stat = counts.get(meta.code) ?? { books: 0, copies: 0 };
    return {
      meta,
      bookCount: stat.books,
      copyCount: stat.copies,
      ratioPercent: totalBooks > 0 ? Math.round((stat.books / totalBooks) * 100) : 0,
    };
  }).filter((item) => item.bookCount > 0);

  const litItem = items.find((i) => i.meta.code === '800');
  const literatureRatioPercent = litItem?.ratioPercent ?? 0;

  let imbalanceWarning: string | null = null;
  if (totalBooks >= 5 && literatureRatioPercent >= 65) {
    imbalanceWarning = `문학(800) 비중이 ${literatureRatioPercent}%로 높습니다. 자연과학(400)·사회과학(300)·역사(900) 교양 도서 보강을 검토해 보세요.`;
  }

  return {
    totalBooks,
    totalCopies,
    items,
    literatureRatioPercent,
    imbalanceWarning,
  };
}
