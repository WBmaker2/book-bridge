import { describe, expect, it } from 'vitest';
import {
  buildBookCacheKey,
  deduplicateBooks,
  normalizeBookTitle,
  normalizeIsbn,
} from '../services/csv/bookDeduplicator';

describe('bookDeduplicator', () => {
  it('하이픈·공백·접두사가 포함된 ISBN-13과 ISBN-10을 일관되게 정규화한다', () => {
    expect(normalizeIsbn('978-89-546-7715-8')).toBe('9788954677158');
    expect(normalizeIsbn('ISBN 978 89 546 7715 8')).toBe('9788954677158');
    expect(normalizeIsbn('9788954677158')).toBe('9788954677158');
    // ISBN-10 -> ISBN-13 변환 검증 (8958286415 -> 9788958286417)
    expect(normalizeIsbn('89-5828-641-5')).toBe('9788958286417');
  });

  it('공백·판본 괄호 표기·부제가 다른 동일 도서명을 같은 정규화 키로 변환한다', () => {
    expect(normalizeBookTitle('마당을 나온 암탉')).toBe(
      normalizeBookTitle('마당을  나온 암탉 (개정판)'),
    );
    expect(normalizeBookTitle('어린 왕자 : 생텍쥐페리 완역본')).toBe(
      normalizeBookTitle('어린왕자 (양장본)'),
    );
    // 권수가 다른 시리즈 도서는 구분되어야 함
    expect(normalizeBookTitle('이상한 과자 가게 전천당 1')).not.toBe(
      normalizeBookTitle('이상한 과자 가게 전천당 2'),
    );
  });

  it('목록 내 중복(ISBN 변형 / 제목 공백 변형)과 기존 소장 도서 중복을 100% 검출한다', () => {
    const rawBooks = [
      {
        id: 'book-1',
        title: '긴긴밤',
        author: '루리',
        publisher: '문학동네',
        isbn: '978-89-546-7715-8',
      },
      {
        id: 'book-2',
        title: '긴긴밤',
        author: '루리',
        publisher: '문학동네',
        isbn: '9788954677158', // 하이픈 없는 동일 ISBN -> IN_LIST_DUP
      },
      {
        id: 'book-3',
        title: '마당을 나온 암탉',
        author: '황선미',
        publisher: '사계절',
        isbn: '',
      },
      {
        id: 'book-4',
        title: '마당을  나온 암탉 (개정판)',
        author: '황선미 지음',
        publisher: '사계절',
        isbn: '', // 공백·판본 변형 동일 제목 -> IN_LIST_DUP
      },
      {
        id: 'book-5',
        title: '만복이네 떡집',
        author: '김리리',
        publisher: '비룡소',
        isbn: '978-89-491-6140-2', // 기존 소장 목록 일치 -> OWNED_DUP
      },
      {
        id: 'book-6',
        title: '푸른 사자 와니니',
        author: '이현',
        publisher: '창비',
        isbn: '978-89-364-4280-4', // 신규 -> UNIQUE
      },
    ];

    const ownedBooks = [
      {
        title: '만복이네 떡집',
        author: '김리리',
        publisher: '비룡소',
        isbn: '9788949161402',
        normalizedIsbn: '9788949161402',
      },
    ];

    const result = deduplicateBooks(rawBooks, ownedBooks);

    expect(result.stats).toEqual({
      total: 6,
      unique: 3,
      inListDuplicates: 2,
      ownedDuplicates: 1,
    });

    expect(result.books.find((b) => b.id === 'book-1')?.duplicateStatus).toBe('UNIQUE');
    expect(result.books.find((b) => b.id === 'book-2')?.duplicateStatus).toBe('IN_LIST_DUP');
    expect(result.books.find((b) => b.id === 'book-3')?.duplicateStatus).toBe('UNIQUE');
    expect(result.books.find((b) => b.id === 'book-4')?.duplicateStatus).toBe('IN_LIST_DUP');
    expect(result.books.find((b) => b.id === 'book-5')?.duplicateStatus).toBe('OWNED_DUP');
    expect(result.books.find((b) => b.id === 'book-6')?.duplicateStatus).toBe('UNIQUE');
  });

  it('캐시 키는 ISBN을 우선 사용하고 ISBN이 없으면 정규화 제목+저자 키를 생성한다', () => {
    expect(
      buildBookCacheKey({
        title: '긴긴밤',
        author: '루리',
        isbn: '978-89-546-7715-8',
      }),
    ).toBe('isbn:9788954677158');

    expect(
      buildBookCacheKey({
        title: '마당을  나온 암탉 (개정판)',
        author: '황선미 지음',
        isbn: '',
      }),
    ).toBe('title:마당을나온암탉::황선미');
  });
});
