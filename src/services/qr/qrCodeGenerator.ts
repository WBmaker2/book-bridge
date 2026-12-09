import QRCode from 'qrcode';
import type { BookInputRow, BookReviewResult } from '../../types/bookBridge';

export type CardQrMode = 'BOOK_SOURCE' | 'CUSTOM_URL';

/**
 * 도서 소개 카드에 삽입할 QR 대상 URL을 결정합니다.
 * - CUSTOM_URL 모드이고 유효한 http(s) URL이 입력된 경우 공통 학급 독서록 URL 사용
 * - BOOK_SOURCE 모드에서는 검증된 원문 출처(sourceCitations[0]) 우선,
 *   없으면 국립중앙도서관 ISBN/도서명 검색 링크 생성
 */
export function resolveCardQrUrl(
  book: Pick<BookInputRow, 'title' | 'isbn' | 'normalizedIsbn'>,
  review: Pick<BookReviewResult, 'sourceCitations'> | undefined,
  mode: CardQrMode = 'BOOK_SOURCE',
  customCommonUrl = '',
): { url: string; caption: string } {
  const trimmedCustom = customCommonUrl.trim();
  if (mode === 'CUSTOM_URL' && /^https?:\/\//i.test(trimmedCustom)) {
    return {
      url: trimmedCustom,
      caption: '학급 독서록 이동',
    };
  }

  const firstCitation = review?.sourceCitations?.find((c) => /^https?:\/\//i.test(c.url));
  if (firstCitation) {
    return {
      url: firstCitation.url,
      caption: '도서 정보 보기',
    };
  }

  const keyword = book.normalizedIsbn || book.isbn || book.title;
  return {
    url: `https://www.nl.go.kr/NL/contents/search.do?srchTarget=total&kwd=${encodeURIComponent(keyword)}`,
    caption: '국립중앙도서관 검색',
  };
}

/**
 * 외부 네트워크 호출 없이 브라우저/Node에서 즉시 선명한 QR SVG 마크업을 생성합니다.
 */
export async function generateQrSvgString(
  url: string,
  darkColor = '#1F2421',
): Promise<string> {
  return QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    color: {
      dark: darkColor,
      light: '#FFFFFF',
    },
  });
}
