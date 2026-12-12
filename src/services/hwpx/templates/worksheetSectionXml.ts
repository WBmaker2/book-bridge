import type {
  BookInputRow,
  BookReviewResult,
  CreativeBoxType,
  ReadingWorksheet,
} from '../../../types/bookBridge';
import { isLowerElementaryGrade } from '../../gemini/worksheetGenerator';
import { xmlEscape } from '../xmlEscape';

// A4 세로 (210mm x 297mm) = 59528 x 84188 HWPUNIT
// 좌우 여백 각 16mm (4535 HWPUNIT) -> 본문 가용 너비 = 50458 HWPUNIT
const PAGE_WIDTH = 59528;
const PAGE_HEIGHT = 84188;
const MARGIN_LR = 4535;
const MARGIN_TOP = 3968; // 14mm
const MARGIN_BOTTOM = 3968;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LR * 2; // 50458

const BOX_TYPE_GUIDE: Record<CreativeBoxType, string> = {
  DRAW_AND_WRITE: '그림 그리기 & 짧은 이야기 쓰기 공간',
  LETTER: '마음을 전하는 편지 쓰기 공간',
  ALT_ENDING: '새로운 결말 상상해 쓰기 공간',
  MINDMAP: '핵심 생각 연결(마인드맵) 공간',
  ESSAY: '비판적 서평 · 논술 작성 공간',
};

let paraIdSeq = 100;
let tblIdSeq = 1000;

function resetIdCounters() {
  paraIdSeq = 100;
  tblIdSeq = 1000;
}

function nextParaId(): number {
  paraIdSeq += 1;
  return paraIdSeq;
}

function nextTblId(): number {
  tblIdSeq += 1;
  return tblIdSeq;
}

function buildTextParagraph(
  text: string,
  paraPrIDRef: number,
  charPrIDRef: number,
): string {
  return `  <hp:p id="${nextParaId()}" paraPrIDRef="${paraPrIDRef}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="${charPrIDRef}">
      <hp:t>${xmlEscape(text)}</hp:t>
    </hp:run>
  </hp:p>`;
}

function buildEmptyParagraphs(count: number, charPrIDRef = 0): string {
  const safeCount = Math.max(1, count);
  const lines: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    lines.push(
      `  <hp:p id="${nextParaId()}" paraPrIDRef="4" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="${charPrIDRef}">
      <hp:t></hp:t>
    </hp:run>
  </hp:p>`,
    );
  }
  return lines.join('\n');
}

interface TableCellSpec {
  colAddr: number;
  rowAddr: number;
  colSpan?: number;
  rowSpan?: number;
  width: number;
  height: number;
  borderFillIDRef: number;
  paragraphsXml: string;
}

function buildTableParagraph(
  rows: TableCellSpec[][],
  colCount: number,
  totalHeight: number,
): string {
  const tblId = nextTblId();
  const rowsXml = rows
    .map((cells) => {
      const cellsXml = cells
        .map(
          (cell) => `        <hp:tc name="" header="0" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${cell.borderFillIDRef}">
          <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
${cell.paragraphsXml}
          </hp:subList>
          <hp:cellAddr colAddr="${cell.colAddr}" rowAddr="${cell.rowAddr}"/>
          <hp:cellSpan colSpan="${cell.colSpan ?? 1}" rowSpan="${cell.rowSpan ?? 1}"/>
          <hp:cellSz width="${cell.width}" height="${cell.height}"/>
          <hp:cellMargin left="340" right="340" top="220" bottom="220"/>
        </hp:tc>`,
        )
        .join('\n');
      return `      <hp:tr>\n${cellsXml}\n      </hp:tr>`;
    })
    .join('\n');

  return `  <hp:p id="${nextParaId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="${tblId}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="${rows.length}" colCnt="${colCount}" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
        <hp:sz width="${CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${totalHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="120" bottom="220"/>
        <hp:inMargin left="283" right="283" top="180" bottom="180"/>
${rowsXml}
      </hp:tbl>
    </hp:run>
  </hp:p>`;
}

function buildSectionOpeningPara(): string {
  return `  <hp:p id="${nextParaId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
        <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
        <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
        <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
        <hp:pagePr landscape="WIDELY" width="${PAGE_WIDTH}" height="${PAGE_HEIGHT}" gutterType="LEFT_ONLY">
          <hp:margin header="2834" footer="2834" gutter="0" left="${MARGIN_LR}" right="${MARGIN_LR}" top="${MARGIN_TOP}" bottom="${MARGIN_BOTTOM}"/>
        </hp:pagePr>
        <hp:footNotePr>
          <hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/>
          <hp:noteLine length="-1" type="SOLID" width="0.12 mm" color="#000000"/>
          <hp:noteSpacing betweenNotes="283" belowLine="567" aboveLine="850"/>
          <hp:numbering type="CONTINUOUS" newNum="1"/>
          <hp:placement place="EACH_COLUMN" beneathText="0"/>
        </hp:footNotePr>
        <hp:endNotePr>
          <hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/>
          <hp:noteLine length="14692344" type="SOLID" width="0.12 mm" color="#000000"/>
          <hp:noteSpacing betweenNotes="0" belowLine="567" aboveLine="850"/>
          <hp:numbering type="CONTINUOUS" newNum="1"/>
          <hp:placement place="END_OF_DOCUMENT" beneathText="0"/>
        </hp:endNotePr>
        <hp:pageBorderFill type="BOTH" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER">
          <hp:offset left="1417" right="1417" top="1417" bottom="1417"/>
        </hp:pageBorderFill>
      </hp:secPr>
      <hp:ctrl>
        <hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/>
      </hp:ctrl>
    </hp:run>
  </hp:p>`;
}

function wrapSectionXml(paragraphs: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf">
${paragraphs.join('\n')}
</hs:sec>`;
}

/**
 * 학생용 독후활동지 section0.xml 생성
 * 저학년(초 1~2)은 큰 글꼴(charPr 6, 7)과 넓은 그림/짧은 글 박스,
 * 고학년·중등은 논술·비판적 질문 위주 템플릿으로 자동 전환됩니다.
 */
export function buildStudentWorksheetSectionXml(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  worksheet: ReadingWorksheet,
): string {
  resetIdCounters();
  const lower = isLowerElementaryGrade(worksheet.targetGrade);
  const bodyChar = lower ? 6 : 0;
  const questionChar = lower ? 7 : 8;

  const parts: string[] = [buildSectionOpeningPara()];

  // 1. 제목 및 학년군/교과 연계 부제
  parts.push(buildTextParagraph(worksheet.worksheetTitle, 1, 1));
  const curriculumBadge =
    review?.curriculumLinks && review.curriculumLinks.length > 0
      ? review.curriculumLinks.map((c) => `${c.subject}(${c.gradeUnit})`).join(' · ')
      : '학교 도서관 맞춤 독서활동';
  parts.push(
    buildTextParagraph(
      `대상: ${worksheet.targetGrade}  |  연계 교과: ${curriculumBadge}`,
      1,
      2,
    ),
  );

  // 2. 상단 메타 정보 헤더 표 (도서명 / 저자·출판사 / 학년·반·번호·이름 / 읽은 날짜)
  const colLabelW = 8400;
  const colValLeftW = 19800;
  const colLabelRightW = 8400;
  const colValRightW = CONTENT_WIDTH - colLabelW - colValLeftW - colLabelRightW;
  const metaRowH = 2200;

  const metaRows: TableCellSpec[][] = [
    [
      {
        colAddr: 0,
        rowAddr: 0,
        width: colLabelW,
        height: metaRowH,
        borderFillIDRef: 3,
        paragraphsXml: buildTextParagraph('도서명', 3, 4),
      },
      {
        colAddr: 1,
        rowAddr: 0,
        width: colValLeftW,
        height: metaRowH,
        borderFillIDRef: 2,
        paragraphsXml: buildTextParagraph(book.title, 4, bodyChar),
      },
      {
        colAddr: 2,
        rowAddr: 0,
        width: colLabelRightW,
        height: metaRowH,
        borderFillIDRef: 3,
        paragraphsXml: buildTextParagraph('저자 · 출판사', 3, 4),
      },
      {
        colAddr: 3,
        rowAddr: 0,
        width: colValRightW,
        height: metaRowH,
        borderFillIDRef: 2,
        paragraphsXml: buildTextParagraph(
          `${book.author || '-'} / ${book.publisher || '-'}`,
          4,
          0,
        ),
      },
    ],
    [
      {
        colAddr: 0,
        rowAddr: 1,
        width: colLabelW,
        height: metaRowH,
        borderFillIDRef: 3,
        paragraphsXml: buildTextParagraph('학년 · 반 · 이름', 3, 4),
      },
      {
        colAddr: 1,
        rowAddr: 1,
        width: colValLeftW,
        height: metaRowH,
        borderFillIDRef: 2,
        paragraphsXml: buildTextParagraph('     학년      반      번   이름:', 4, bodyChar),
      },
      {
        colAddr: 2,
        rowAddr: 1,
        width: colLabelRightW,
        height: metaRowH,
        borderFillIDRef: 3,
        paragraphsXml: buildTextParagraph('읽은 날짜', 3, 4),
      },
      {
        colAddr: 3,
        rowAddr: 1,
        width: colValRightW,
        height: metaRowH,
        borderFillIDRef: 2,
        paragraphsXml: buildTextParagraph('202   년     월     일', 4, 0),
      },
    ],
  ];

  parts.push(buildTableParagraph(metaRows, 4, metaRowH * 2));

  // 3. 읽기 전 예상하기
  parts.push(buildTextParagraph('1. 읽기 전 생각 열기', 2, 3));
  parts.push(buildTextParagraph(worksheet.beforeReadingPrompt, 0, questionChar));
  if (worksheet.beforeReadingTranslation) {
    parts.push(buildTextParagraph(`   ${worksheet.beforeReadingTranslation}`, 0, 5));
  }
  const beforeBoxH = lower ? 4200 : 3800;
  parts.push(
    buildTableParagraph(
      [
        [
          {
            colAddr: 0,
            rowAddr: 0,
            width: CONTENT_WIDTH,
            height: beforeBoxH,
            borderFillIDRef: 4,
            paragraphsXml: buildEmptyParagraphs(lower ? 3 : 3, bodyChar),
          },
        ],
      ],
      1,
      beforeBoxH,
    ),
  );

  // 4. 읽으며 살펴볼 포인트 (안내 박스)
  if (worksheet.duringReadingPrompts.length > 0) {
    parts.push(buildTextParagraph('2. 읽으며 표시해 둘 포인트', 2, 3));
    const duringParas = worksheet.duringReadingPrompts
      .map((p, idx) => buildTextParagraph(`□ ${idx + 1}. ${p}`, 4, bodyChar))
      .join('\n');
    const duringH = Math.max(2400, worksheet.duringReadingPrompts.length * 1400);
    parts.push(
      buildTableParagraph(
        [
          [
            {
              colAddr: 0,
              rowAddr: 0,
              width: CONTENT_WIDTH,
              height: duringH,
              borderFillIDRef: 5,
              paragraphsXml: duringParas,
            },
          ],
        ],
        1,
        duringH,
      ),
    );
  }

  // 5. 읽기 후 핵심 질문 (넓은 줄글 기입 빈칸 박스)
  parts.push(buildTextParagraph('3. 읽은 뒤 깊이 생각하는 질문', 2, 3));
  worksheet.afterReadingQuestions.forEach((q, idx) => {
    parts.push(buildTextParagraph(`Q${idx + 1}. ${q.question}`, 0, questionChar));
    if (q.translatedQuestion) {
      parts.push(buildTextParagraph(`   ${q.translatedQuestion}`, 0, 5));
    }
    if (q.guidanceHint) {
      parts.push(buildTextParagraph(`   도움말: ${q.guidanceHint}`, 0, 5));
    }
    const lineCount = Math.max(lower ? 3 : 4, Math.min(8, q.boxHeightLines || (lower ? 3 : 5)));
    const boxHeight = lineCount * (lower ? 1500 : 1350);
    parts.push(
      buildTableParagraph(
        [
          [
            {
              colAddr: 0,
              rowAddr: 0,
              width: CONTENT_WIDTH,
              height: boxHeight,
              borderFillIDRef: 4,
              paragraphsXml: buildEmptyParagraphs(lineCount, bodyChar),
            },
          ],
        ],
        1,
        boxHeight,
      ),
    );
  });

  // 6. 창의 표현 활동 대형 박스
  parts.push(buildTextParagraph(`4. 창의 표현 활동 — ${worksheet.creativeActivity.title}`, 2, 3));
  parts.push(buildTextParagraph(worksheet.creativeActivity.instruction, 0, bodyChar));
  if (worksheet.creativeActivity.translatedInstruction) {
    parts.push(buildTextParagraph(`   ${worksheet.creativeActivity.translatedInstruction}`, 0, 5));
  }
  const creativeLabel = BOX_TYPE_GUIDE[worksheet.creativeActivity.boxType] ?? '창의 표현 활동 공간';
  const creativeHeight = lower ? 15000 : 12500;
  parts.push(
    buildTableParagraph(
      [
        [
          {
            colAddr: 0,
            rowAddr: 0,
            width: CONTENT_WIDTH,
            height: creativeHeight,
            borderFillIDRef: 6,
            paragraphsXml: [
              buildTextParagraph(`[ ${creativeLabel} ]`, 3, 5),
              buildEmptyParagraphs(lower ? 8 : 7, bodyChar),
            ].join('\n'),
          },
        ],
      ],
      1,
      creativeHeight,
    ),
  );

  return wrapSectionXml(parts);
}

/**
 * 교사용 독서 수업 지도안 section0.xml 생성
 */
export function buildTeacherGuideSectionXml(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  worksheet: ReadingWorksheet,
): string {
  resetIdCounters();
  const parts: string[] = [buildSectionOpeningPara()];

  parts.push(buildTextParagraph(`[교사용 독서 지도안] ${book.title}`, 1, 1));
  parts.push(
    buildTextParagraph(
      `대상 학년군: ${worksheet.targetGrade}  |  활동 유형: ${worksheet.activityStyle}  |  생성: BookBridge`,
      1,
      2,
    ),
  );

  // 도서 및 교육과정 개요 표
  const labelW = 11000;
  const valW = CONTENT_WIDTH - labelW;
  const rowH = 2600;

  const curriculumText =
    review?.curriculumLinks && review.curriculumLinks.length > 0
      ? review.curriculumLinks
          .map((c) => `[${c.subject}] ${c.gradeUnit} — ${c.connectionNote}`)
          .join(' / ')
      : '범교과 독서 · 인문소양 교육';

  const overviewRows: TableCellSpec[][] = [
    [
      {
        colAddr: 0,
        rowAddr: 0,
        width: labelW,
        height: rowH,
        borderFillIDRef: 3,
        paragraphsXml: buildTextParagraph('서지 정보', 3, 4),
      },
      {
        colAddr: 1,
        rowAddr: 0,
        width: valW,
        height: rowH,
        borderFillIDRef: 2,
        paragraphsXml: buildTextParagraph(
          `${book.title} / ${book.author || '미상'} / ${book.publisher || '미상'} (ISBN: ${book.normalizedIsbn || book.isbn || '미기재'})`,
          4,
          0,
        ),
      },
    ],
    [
      {
        colAddr: 0,
        rowAddr: 1,
        width: labelW,
        height: rowH + 800,
        borderFillIDRef: 3,
        paragraphsXml: buildTextParagraph('핵심 줄거리', 3, 4),
      },
      {
        colAddr: 1,
        rowAddr: 1,
        width: valW,
        height: rowH + 800,
        borderFillIDRef: 2,
        paragraphsXml: buildTextParagraph(
          review?.summary || '도서 주요 줄거리 및 주제 안내',
          4,
          0,
        ),
      },
    ],
    [
      {
        colAddr: 0,
        rowAddr: 2,
        width: labelW,
        height: rowH + 600,
        borderFillIDRef: 3,
        paragraphsXml: buildTextParagraph('2022 교육과정 연계', 3, 4),
      },
      {
        colAddr: 1,
        rowAddr: 2,
        width: valW,
        height: rowH + 600,
        borderFillIDRef: 2,
        paragraphsXml: buildTextParagraph(curriculumText, 4, 0),
      },
    ],
    [
      {
        colAddr: 0,
        rowAddr: 3,
        width: labelW,
        height: rowH + 600,
        borderFillIDRef: 3,
        paragraphsXml: buildTextParagraph('수업 목표', 3, 4),
      },
      {
        colAddr: 1,
        rowAddr: 3,
        width: valW,
        height: rowH + 600,
        borderFillIDRef: 2,
        paragraphsXml: buildTextParagraph(worksheet.teacherGuide.curriculumGoal, 4, 0),
      },
    ],
  ];

  parts.push(buildTableParagraph(overviewRows, 2, rowH * 4 + 2000));

  // 학급 토론·토의 심화 발문
  parts.push(buildTextParagraph('1. 학급 토론 및 모둠 토의 발문 가이드', 2, 3));
  const discussionParas = worksheet.teacherGuide.discussionPoints
    .map((pt, idx) => buildTextParagraph(`${idx + 1}. ${pt}`, 4, 0))
    .join('\n');
  parts.push(
    buildTableParagraph(
      [
        [
          {
            colAddr: 0,
            rowAddr: 0,
            width: CONTENT_WIDTH,
            height: Math.max(4500, worksheet.teacherGuide.discussionPoints.length * 1900),
            borderFillIDRef: 5,
            paragraphsXml: discussionParas,
          },
        ],
      ],
      1,
      Math.max(4500, worksheet.teacherGuide.discussionPoints.length * 1900),
    ),
  );

  // 학생 활동지 문항별 지도 포인트
  parts.push(buildTextParagraph('2. 학생 활동지 문항 구성 및 스캐폴딩 안내', 2, 3));
  parts.push(buildTextParagraph(`• 읽기 전 발문: ${worksheet.beforeReadingPrompt}`, 0, 0));
  worksheet.afterReadingQuestions.forEach((q, idx) => {
    parts.push(buildTextParagraph(`• 핵심 문항 ${idx + 1}: ${q.question}`, 0, 8));
    if (q.guidanceHint) {
      parts.push(buildTextParagraph(`  → 지도 힌트: ${q.guidanceHint}`, 0, 5));
    }
  });
  parts.push(
    buildTextParagraph(
      `• 창의 표현 활동(${worksheet.creativeActivity.title}): ${worksheet.creativeActivity.instruction}`,
      0,
      0,
    ),
  );

  // 지도 유의사항 및 선정위원회 참고사항
  parts.push(buildTextParagraph('3. 수업 운영 팁 및 도서 선정 검토 메모', 2, 3));
  const tipsText = [
    worksheet.teacherGuide.teachingTips
      ? `• 지도 팁: ${worksheet.teacherGuide.teachingTips}`
      : '• 지도 팁: 학생의 독서 속도 차이를 고려해 읽기 중 메모를 모둠별로 먼저 나눈 뒤 글쓰기로 연결하세요.',
    review?.reviewReason ? `• 선정 검토 참고: ${review.reviewReason}` : '',
  ]
    .filter(Boolean)
    .map((line) => buildTextParagraph(line, 4, 0))
    .join('\n');

  parts.push(
    buildTableParagraph(
      [
        [
          {
            colAddr: 0,
            rowAddr: 0,
            width: CONTENT_WIDTH,
            height: 4500,
            borderFillIDRef: 4,
            paragraphsXml: tipsText,
          },
        ],
      ],
      1,
      4500,
    ),
  );

  return wrapSectionXml(parts);
}
