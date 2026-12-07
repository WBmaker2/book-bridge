/**
 * XML 1.0 사양에 맞게 특수문자(&, <, >, ", ')를 이스케이프하고
 * 허용되지 않는 제어문자(NUL 등)를 제거합니다.
 */
export function xmlEscape(input: string | number | undefined | null): string {
  if (input === undefined || input === null) return '';
  const str = String(input)
    // XML 1.0 invalid control characters (keep TAB 0x09, LF 0x0A, CR 0x0D)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');

  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 다운로드 파일명에 사용할 수 없는 문자를 안전하게 치환합니다.
 */
export function sanitizeFilename(name: string, maxLength = 60): string {
  const cleaned = name
    .normalize('NFC')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || 'book_worksheet').slice(0, maxLength);
}
