import JSZip from 'jszip';
import { xmlEscape } from '../hwpx/xmlEscape';

export interface ExcelSheetData {
  name: string;
  matrix: string[][];
}

export interface ExcelParseResult {
  format: 'XLSX' | 'XLS_HTML' | 'XLS_XML';
  sheets: ExcelSheetData[];
  warnings: string[];
}

function xmlUnescape(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function stripTags(html: string): string {
  return xmlUnescape(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).trim();
}

/**
 * Excel 열 문자("A", "B", ..., "AA")를 0-based 인덱스로 변환합니다.
 */
export function excelColLettersToIndex(letters: string): number {
  let idx = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    const code = upper.charCodeAt(i) - 64; // 'A' = 1
    if (code >= 1 && code <= 26) {
      idx = idx * 26 + code;
    }
  }
  return Math.max(0, idx - 1);
}

/**
 * 지수 표기법으로 저장된 13자리 ISBN 숫자(예: 9.788954677158E12)를 정수 문자열로 복원합니다.
 */
function normalizeExcelCellNumber(rawVal: string): string {
  const trimmed = rawVal.trim();
  if (/^\d+(?:\.\d+)?[eE][+-]?\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num) && Math.abs(num) >= 1e9 && Math.abs(num) < 1e15) {
      return Math.round(num).toString();
    }
  }
  return trimmed;
}

function parseSharedStringsXml(xml: string): string[] {
  const strings: string[] = [];
  const siRegex = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/gi;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const block = siMatch[1];
    // <rPh> 발음기호 태그 제거 후 <t> 텍스트만 결합
    const cleaned = block.replace(/<rPh[\s\S]*?<\/rPh>/gi, '');
    const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
    let combined = '';
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(cleaned)) !== null) {
      combined += xmlUnescape(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function parseWorksheetXml(xml: string, sharedStrings: string[]): string[][] {
  const matrix: string[][] = [];
  const rowRegex = /<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/gi;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(xml)) !== null) {
    const rowContent = rowMatch[1];
    const rowCells: string[] = [];
    let fallbackCol = 0;

    // self-closing 셀(<c .../>)과 일반 셀(<c ...>...</c>) 모두 처리
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/gi;
    let cellMatch: RegExpExecArray | null;

    while ((cellMatch = cellRegex.exec(rowContent)) !== null) {
      const attrs = cellMatch[1] ?? '';
      const inner = cellMatch[2] ?? '';

      const refMatch = /\br=["']([A-Z]+)\d+["']/i.exec(attrs);
      const colIdx = refMatch ? excelColLettersToIndex(refMatch[1]) : fallbackCol;
      fallbackCol = colIdx + 1;

      const typeMatch = /\bt=["']([^"']+)["']/i.exec(attrs);
      const cellType = typeMatch ? typeMatch[1] : '';

      let value = '';
      if (cellType === 'inlineStr') {
        const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(inner)) !== null) {
          value += xmlUnescape(tMatch[1]);
        }
      } else {
        const vMatch = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/i.exec(inner);
        const rawV = vMatch ? xmlUnescape(vMatch[1]) : '';
        if (cellType === 's') {
          const sIdx = parseInt(rawV, 10);
          value = Number.isFinite(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : '';
        } else if (cellType === 'str' || cellType === 'b') {
          value = rawV;
        } else {
          value = normalizeExcelCellNumber(rawV);
        }
      }

      while (rowCells.length <= colIdx) {
        rowCells.push('');
      }
      rowCells[colIdx] = value.trim();
    }

    if (rowCells.some((cell) => cell.length > 0)) {
      matrix.push(rowCells);
    }
  }

  return matrix;
}

function parseWorkbookSheetsMeta(
  workbookXml: string,
  relsXml: string,
): Array<{ name: string; targetPath: string }> {
  const relMap = new Map<string, string>();
  const relRegex = /<Relationship\b([^>]*?)\/?>/gi;
  let relMatch: RegExpExecArray | null;
  while ((relMatch = relRegex.exec(relsXml)) !== null) {
    const attrs = relMatch[1];
    const id = /\bId=["']([^"']+)["']/i.exec(attrs)?.[1];
    const target = /\bTarget=["']([^"']+)["']/i.exec(attrs)?.[1];
    if (id && target) {
      const normalizedTarget = target.startsWith('/')
        ? target.slice(1)
        : target.startsWith('xl/')
          ? target
          : `xl/${target.replace(/^\.\//, '')}`;
      relMap.set(id, normalizedTarget);
    }
  }

  const sheets: Array<{ name: string; targetPath: string }> = [];
  const sheetRegex = /<sheet\b([^>]*?)\/?>/gi;
  let sheetMatch: RegExpExecArray | null;
  let idx = 1;
  while ((sheetMatch = sheetRegex.exec(workbookXml)) !== null) {
    const attrs = sheetMatch[1];
    const name = xmlUnescape(/\bname=["']([^"']+)["']/i.exec(attrs)?.[1] ?? `Sheet${idx}`);
    const rId =
      /\br:id=["']([^"']+)["']/i.exec(attrs)?.[1] ??
      /\bid=["']([^"']+)["']/i.exec(attrs)?.[1];
    const targetPath = (rId && relMap.get(rId)) || `xl/worksheets/sheet${idx}.xml`;
    sheets.push({ name, targetPath });
    idx += 1;
  }
  return sheets;
}

/**
 * 독서로(DLS)·나이스 등에서 .xls 확장자로 내려받는 HTML 테이블 형식 파서
 */
function parseHtmlTableXls(htmlText: string): ExcelSheetData[] {
  const matrix: string[][] = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;

  while ((trMatch = trRegex.exec(htmlText)) !== null) {
    const rowContent = trMatch[1];
    const cells: string[] = [];
    const tdRegex = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
    let tdMatch: RegExpExecArray | null;
    while ((tdMatch = tdRegex.exec(rowContent)) !== null) {
      cells.push(stripTags(tdMatch[1]));
    }
    if (cells.some((c) => c.length > 0)) {
      matrix.push(cells);
    }
  }

  return matrix.length > 0 ? [{ name: 'Sheet1', matrix }] : [];
}

/**
 * SpreadsheetML 2003 XML(.xls) 형식 파서
 */
function parseSpreadsheetMlXml(xmlText: string): ExcelSheetData[] {
  const sheets: ExcelSheetData[] = [];
  const wsRegex = /<Worksheet\b([^>]*)>([\s\S]*?)<\/Worksheet>/gi;
  let wsMatch: RegExpExecArray | null;
  let seq = 1;

  while ((wsMatch = wsRegex.exec(xmlText)) !== null) {
    const wsName = xmlUnescape(
      /ss:Name=["']([^"']+)["']/i.exec(wsMatch[1] ?? '')?.[1] ?? `Sheet${seq}`,
    );
    const body = wsMatch[2] ?? '';
    const matrix: string[][] = [];
    const rowRegex = /<Row\b[^>]*>([\s\S]*?)<\/Row>/gi;
    let rowMatch: RegExpExecArray | null;

    while ((rowMatch = rowRegex.exec(body)) !== null) {
      const cells: string[] = [];
      let colIdx = 0;
      const cellRegex = /<Cell\b([^>]*)>([\s\S]*?)<\/Cell>/gi;
      let cellMatch: RegExpExecArray | null;
      while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
        const idxAttr = /ss:Index=["'](\d+)["']/i.exec(cellMatch[1] ?? '')?.[1];
        if (idxAttr) {
          colIdx = Math.max(0, parseInt(idxAttr, 10) - 1);
        }
        const dataMatch = /<Data\b[^>]*>([\s\S]*?)<\/Data>/i.exec(cellMatch[2] ?? '');
        const val = dataMatch ? normalizeExcelCellNumber(xmlUnescape(dataMatch[1]).trim()) : '';
        while (cells.length <= colIdx) {
          cells.push('');
        }
        cells[colIdx] = val;
        colIdx += 1;
      }
      if (cells.some((c) => c.length > 0)) {
        matrix.push(cells);
      }
    }

    if (matrix.length > 0) {
      sheets.push({ name: wsName, matrix });
    }
    seq += 1;
  }

  return sheets;
}

function decodeTextWithKoreanFallback(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes);
  }
}

/**
 * 엑셀 파일(.xlsx / HTML .xls / SpreadsheetML .xls)을 파싱해 시트별 2차원 문자열 배열로 반환합니다.
 */
export async function parseExcelArrayBuffer(buffer: ArrayBuffer): Promise<ExcelParseResult> {
  const bytes = new Uint8Array(buffer);
  const warnings: string[] = [];

  // 1) ZIP 시그니처(PK\x03\x04) -> 표준 OOXML .xlsx
  const isZip =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;

  if (isZip) {
    const zip = await JSZip.loadAsync(buffer);
    const sharedStringsFile = zip.file('xl/sharedStrings.xml');
    const sharedStrings = sharedStringsFile
      ? parseSharedStringsXml(await sharedStringsFile.async('string'))
      : [];

    const workbookFile = zip.file('xl/workbook.xml');
    const relsFile = zip.file('xl/_rels/workbook.xml.rels');

    let sheetTargets: Array<{ name: string; targetPath: string }> = [];
    if (workbookFile && relsFile) {
      sheetTargets = parseWorkbookSheetsMeta(
        await workbookFile.async('string'),
        await relsFile.async('string'),
      );
    }

    if (sheetTargets.length === 0) {
      // fallback: xl/worksheets/sheet*.xml 스캔
      const fallbackPaths = Object.keys(zip.files)
        .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
        .sort();
      sheetTargets = fallbackPaths.map((p, i) => ({ name: `Sheet${i + 1}`, targetPath: p }));
    }

    const sheets: ExcelSheetData[] = [];
    for (const meta of sheetTargets) {
      const sheetFile = zip.file(meta.targetPath);
      if (!sheetFile) continue;
      const sheetXml = await sheetFile.async('string');
      const matrix = parseWorksheetXml(sheetXml, sharedStrings);
      if (matrix.length > 0) {
        sheets.push({ name: meta.name, matrix });
      }
    }

    if (sheets.length === 0) {
      warnings.push('엑셀 파일에서 읽을 수 있는 도서 데이터 행을 찾지 못했습니다.');
    }

    return { format: 'XLSX', sheets, warnings };
  }

  // 2) 구형 바이너리 BIFF .xls (OLE2 매직 바이트 D0 CF 11 E0) 감지
  const isLegacyOle2 =
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0;

  if (isLegacyOle2) {
    throw new Error(
      '구형 바이너리 .xls(Excel 97-2003) 형식입니다. 엑셀에서 [.xlsx] 또는 [CSV UTF-8]로 저장한 뒤 다시 올려 주세요.',
    );
  }

  // 3) 독서로(DLS)·나이스 HTML 테이블 .xls 또는 SpreadsheetML XML .xls
  const text = decodeTextWithKoreanFallback(buffer);
  if (/<Workbook\b/i.test(text) && /<Worksheet\b/i.test(text)) {
    const sheets = parseSpreadsheetMlXml(text);
    return { format: 'XLS_XML', sheets, warnings };
  }

  if (/<table\b/i.test(text) && /<tr\b/i.test(text)) {
    const sheets = parseHtmlTableXls(text);
    return { format: 'XLS_HTML', sheets, warnings };
  }

  throw new Error(
    '지원하지 않는 엑셀 파일 구조입니다. 표준 .xlsx 또는 CSV/TSV 파일로 업로드해 주세요.',
  );
}

function indexToExcelColLetters(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

/**
 * 표준 OOXML(.xlsx) 신간 도서 입력 양식 파일을 클라이언트에서 직접 생성합니다.
 */
export async function buildExcelWorkbookBlob(
  sheets: Array<{ name: string; rows: string[][] }>,
): Promise<{ filename: string; data: Uint8Array; blob: Blob }> {
  const zip = new JSZip();

  const contentTypesOverrides = sheets
    .map(
      (_, i) =>
        `  <Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('\n');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${contentTypesOverrides}
</Types>`,
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
  );

  const sheetsXml = sheets
    .map(
      (s, i) =>
        `    <sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join('\n');

  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
${sheetsXml}
  </sheets>
</workbook>`,
  );

  const relsEntries = sheets
    .map(
      (_, i) =>
        `  <Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join('\n');

  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${relsEntries}
</Relationships>`,
  );

  sheets.forEach((sheet, idx) => {
    const rowsXml = sheet.rows
      .map((row, rIdx) => {
        const rNum = rIdx + 1;
        const cellsXml = row
          .map((cell, cIdx) => {
            const ref = `${indexToExcelColLetters(cIdx)}${rNum}`;
            return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(cell)}</t></is></c>`;
          })
          .join('');
        return `    <row r="${rNum}">${cellsXml}</row>`;
      })
      .join('\n');

    zip.file(
      `xl/worksheets/sheet${idx + 1}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
${rowsXml}
  </sheetData>
</worksheet>`,
    );
  });

  const data = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
  });
  const blob = new Blob([data.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  return {
    filename: 'BookBridge_신간도서_입력양식.xlsx',
    data,
    blob,
  };
}

export async function downloadSampleExcelTemplate(): Promise<void> {
  const sample = await buildExcelWorkbookBlob([
    {
      name: '신간희망도서',
      rows: [
        ['도서명', '저자', '출판사', 'ISBN', '정가'],
        ['긴긴밤', '루리', '문학동네', '978-89-546-7715-8', '12500'],
        ['푸른 사자 와니니', '이현', '창비', '978-89-364-4280-4', '11800'],
        ['고양이 해결사 깜냥 1', '홍민정', '창비', '978-89-364-4787-8', '11000'],
      ],
    },
  ]);

  const url = URL.createObjectURL(sample.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sample.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
