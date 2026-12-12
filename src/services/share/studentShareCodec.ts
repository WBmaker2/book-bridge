import type {
  BookInputRow,
  OneBookPackage,
  ReadingBingoBoard,
  ReadingQuizItem,
} from '../../types/bookBridge';

export interface StudentPlayPayload {
  v: 1;
  bookTitle: string;
  author: string;
  targetGrade: string;
  unitTitle: string;
  quizItems: ReadingQuizItem[];
  bingoBoard: ReadingBingoBoard;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const outPromise = new Response(cs.readable).arrayBuffer();
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(data));
    await writer.close();
    const out = await outPromise;
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const outPromise = new Response(ds.readable).arrayBuffer();
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(data));
    await writer.close();
    const out = await outPromise;
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

export function createStudentPlayPayload(
  book: Pick<BookInputRow, 'title' | 'author'>,
  pkg: OneBookPackage,
): StudentPlayPayload {
  return {
    v: 1,
    bookTitle: book.title,
    author: book.author || '저자 미상',
    targetGrade: pkg.targetGrade,
    unitTitle: pkg.unitTitle,
    quizItems: pkg.quizItems,
    bingoBoard: pkg.bingoBoard,
  };
}

/**
 * 백엔드 없이 URL 해시(#play=...)로 공유할 수 있도록 퀴즈·빙고 페이로드를 압축 인코딩합니다.
 * - 'z.' 접두사: deflate-raw 압축 + base64url
 * - 'u.' 접두사: 비압축 UTF-8 + base64url 폴백
 */
export async function encodeStudentPlayToken(payload: StudentPlayPayload): Promise<string> {
  const rawBytes = new TextEncoder().encode(JSON.stringify(payload));
  const compressed = await compressDeflateRaw(rawBytes);
  if (compressed && compressed.length < rawBytes.length) {
    return `z.${bytesToBase64Url(compressed)}`;
  }
  return `u.${bytesToBase64Url(rawBytes)}`;
}

export async function decodeStudentPlayToken(token: string): Promise<StudentPlayPayload | null> {
  try {
    const clean = token.trim();
    if (!clean) return null;

    let bytes: Uint8Array;
    if (clean.startsWith('z.')) {
      const deflated = base64UrlToBytes(clean.slice(2));
      const restored = await decompressDeflateRaw(deflated);
      if (!restored) return null;
      bytes = restored;
    } else if (clean.startsWith('u.')) {
      bytes = base64UrlToBytes(clean.slice(2));
    } else {
      bytes = base64UrlToBytes(clean);
    }

    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as StudentPlayPayload;
    if (
      parsed?.v !== 1 ||
      typeof parsed.bookTitle !== 'string' ||
      !Array.isArray(parsed.quizItems) ||
      !parsed.bingoBoard ||
      !Array.isArray(parsed.bingoBoard.cells)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function buildStudentPlayShareUrl(
  book: Pick<BookInputRow, 'title' | 'author'>,
  pkg: OneBookPackage,
  baseUrl?: string,
): Promise<string> {
  const payload = createStudentPlayPayload(book, pkg);
  const token = await encodeStudentPlayToken(payload);
  const originBase =
    baseUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://wbmaker2.github.io/book-bridge/');
  return `${originBase}#play=${token}`;
}

export function extractPlayTokenFromHash(hash: string): string | null {
  if (!hash) return null;
  const match = /^#\/?play=(.+)$/.exec(hash.trim());
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * 3x3 또는 4x4 빙고 보드에서 완성된 가로·세로·대각선 줄 수를 계산합니다.
 */
export function countCompletedBingoLines(size: 3 | 4, checkedIndices: Set<number>): number {
  let lines = 0;

  // 가로
  for (let r = 0; r < size; r++) {
    let ok = true;
    for (let c = 0; c < size; c++) {
      if (!checkedIndices.has(r * size + c)) ok = false;
    }
    if (ok) lines += 1;
  }

  // 세로
  for (let c = 0; c < size; c++) {
    let ok = true;
    for (let r = 0; r < size; r++) {
      if (!checkedIndices.has(r * size + c)) ok = false;
    }
    if (ok) lines += 1;
  }

  // 대각선 2개
  let d1 = true;
  let d2 = true;
  for (let i = 0; i < size; i++) {
    if (!checkedIndices.has(i * size + i)) d1 = false;
    if (!checkedIndices.has(i * size + (size - 1 - i))) d2 = false;
  }
  if (d1) lines += 1;
  if (d2) lines += 1;

  return lines;
}
