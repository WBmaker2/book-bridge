import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { parseBookMatrix } from '../services/csv/bookCsvParser';
import {
  buildExcelWorkbookBlob,
  excelColLettersToIndex,
  parseExcelArrayBuffer,
} from '../services/csv/bookExcelParser';

describe('bookExcelParser', () => {
  it('Excel 열 문자(A, Z, AA, AB)를 0-based 인덱스로 정확히 변환한다', () => {
    expect(excelColLettersToIndex('A')).toBe(0);
    expect(excelColLettersToIndex('E')).toBe(4);
    expect(excelColLettersToIndex('Z')).toBe(25);
    expect(excelColLettersToIndex('AA')).toBe(26);
    expect(excelColLettersToIndex('AB')).toBe(27);
  });

  it('다중 시트 OOXML(.xlsx) 파일을 생성하고 시트별 한글·특수문자 데이터를 손실 없이 파싱한다', async () => {
    const built = await buildExcelWorkbookBlob([
      {
        name: '신간희망도서',
        rows: [
          ['2026학년도 1학기 학교 도서관 신간 구입 희망 목록'],
          ['도서명', '저자', '출판사', 'ISBN', '정가'],
          ['지구 & 우주 <비밀>', '김별', '푸른별', '978-89-546-7715-8', '13500'],
          ['푸른 사자 와니니', '이현', '창비', '978-89-364-4280-4', '11800'],
          ['합계', '', '', '', '25300'],
        ],
      },
      {
        name: '학급문고추가',
        rows: [
          ['서명', '지은이', '발행처', 'ISBN'],
          ['고양이 해결사 깜냥 1', '홍민정', '창비', '978-89-364-4787-8'],
        ],
      },
    ]);

    const parsed = await parseExcelArrayBuffer(built.data.buffer as ArrayBuffer);
    expect(parsed.format).toBe('XLSX');
    expect(parsed.sheets).toHaveLength(2);
    expect(parsed.sheets[0].name).toBe('신간희망도서');
    expect(parsed.sheets[1].name).toBe('학급문고추가');

    // 상단 제목 행(1행) 자동 건너뛰기 및 합계 행 제외 확인
    const sheet1Books = parseBookMatrix(parsed.sheets[0].matrix);
    expect(sheet1Books.rows).toHaveLength(2);
    expect(sheet1Books.rows[0].title).toBe('지구 & 우주 <비밀>');
    expect(sheet1Books.rows[0].price).toBe(13500);
    expect(sheet1Books.rows[1].title).toBe('푸른 사자 와니니');

    const sheet2Books = parseBookMatrix(parsed.sheets[1].matrix);
    expect(sheet2Books.rows).toHaveLength(1);
    expect(sheet2Books.rows[0].title).toBe('고양이 해결사 깜냥 1');
  });

  it('sharedStrings.xml과 지수 표기 숫자 ISBN(9.788954677158E12)이 포함된 .xlsx를 정확히 복원한다', async () => {
    const zip = new JSZip();
    zip.file(
      'xl/workbook.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="독서로내보내기" sheetId="1" r:id="rId1"/></sheets>
</workbook>`,
    );
    zip.file(
      'xl/_rels/workbook.xml.rels',
      `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`,
    );
    zip.file(
      'xl/sharedStrings.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <si><t>도서명</t></si>
  <si><t>저자</t></si>
  <si><t>ISBN</t></si>
  <si><t>긴긴</t><t>밤</t></si>
  <si><t>루리</t></si>
</sst>`,
    );
    zip.file(
      'xl/worksheets/sheet1.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>0</v></c>
      <c r="B1" t="s"><v>1</v></c>
      <c r="D1" t="s"><v>2</v></c>
    </row>
    <row r="2">
      <c r="A2" t="s"><v>3</v></c>
      <c r="B2" t="s"><v>4</v></c>
      <c r="D2"><v>9.788954677158E12</v></c>
    </row>
  </sheetData>
</worksheet>`,
    );

    const buf = await zip.generateAsync({ type: 'arraybuffer' });
    const parsed = await parseExcelArrayBuffer(buf);
    const books = parseBookMatrix(parsed.sheets[0].matrix);

    expect(books.rows).toHaveLength(1);
    expect(books.rows[0].title).toBe('긴긴밤');
    expect(books.rows[0].author).toBe('루리');
    expect(books.rows[0].isbn).toBe('9788954677158');
  });

  it('독서로(DLS) 스타일 HTML 테이블 .xls와 SpreadsheetML XML .xls를 파싱한다', async () => {
    const htmlXls = `<html><body><table>
      <tr><th>도서명</th><th>저자</th><th>출판사</th><th>ISBN</th></tr>
      <tr><td>만복이네 떡집</td><td>김리리</td><td>비룡소</td><td>978-89-491-6140-2</td></tr>
    </table></body></html>`;
    const htmlParsed = await parseExcelArrayBuffer(new TextEncoder().encode(htmlXls).buffer);
    expect(htmlParsed.format).toBe('XLS_HTML');
    const htmlBooks = parseBookMatrix(htmlParsed.sheets[0].matrix);
    expect(htmlBooks.rows[0].title).toBe('만복이네 떡집');

    const xmlXls = `<?xml version="1.0"?>
<Workbook xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="소장목록">
    <Table>
      <Row><Cell><Data ss:Type="String">서명</Data></Cell><Cell><Data ss:Type="String">저자</Data></Cell></Row>
      <Row><Cell><Data ss:Type="String">아몬드</Data></Cell><Cell><Data ss:Type="String">손원평</Data></Cell></Row>
    </Table>
  </Worksheet>
</Workbook>`;
    const xmlParsed = await parseExcelArrayBuffer(new TextEncoder().encode(xmlXls).buffer);
    expect(xmlParsed.format).toBe('XLS_XML');
    expect(xmlParsed.sheets[0].name).toBe('소장목록');
    const xmlBooks = parseBookMatrix(xmlParsed.sheets[0].matrix);
    expect(xmlBooks.rows[0].title).toBe('아몬드');
  });
});
