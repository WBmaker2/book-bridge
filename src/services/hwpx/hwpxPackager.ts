import JSZip from 'jszip';
import {
  buildContainerXml,
  buildManifestXml,
  buildSettingsXml,
  buildVersionXml,
  HWPX_MIMETYPE,
} from './templates/containerXml';
import { buildContentHpf } from './templates/contentHpf';
import { buildHeaderXml } from './templates/headerXml';
import { xmlEscape } from './xmlEscape';

// A4 세로 (210mm x 297mm) = 59528 x 84188 HWPUNIT
export const HWPX_PAGE_WIDTH = 59528;
export const HWPX_PAGE_HEIGHT = 84188;
export const HWPX_MARGIN_LR = 4535; // 16mm
export const HWPX_MARGIN_TOP = 3968; // 14mm
export const HWPX_MARGIN_BOTTOM = 3968;
export const HWPX_CONTENT_WIDTH = HWPX_PAGE_WIDTH - HWPX_MARGIN_LR * 2; // 50458

export interface HwpxBuildOutput {
  filename: string;
  data: Uint8Array;
  blob: Blob;
}

export interface HwpxXmlContext {
  nextParaId: () => number;
  nextTblId: () => number;
}

export function createHwpxXmlContext(): HwpxXmlContext {
  let paraId = 100;
  let tblId = 1000;
  return {
    nextParaId: () => {
      paraId += 1;
      return paraId;
    },
    nextTblId: () => {
      tblId += 1;
      return tblId;
    },
  };
}

export function buildHwpxTextParagraph(
  ctx: HwpxXmlContext,
  text: string,
  paraPrIDRef: number,
  charPrIDRef: number,
): string {
  return `  <hp:p id="${ctx.nextParaId()}" paraPrIDRef="${paraPrIDRef}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="${charPrIDRef}">
      <hp:t>${xmlEscape(text)}</hp:t>
    </hp:run>
  </hp:p>`;
}

export function buildHwpxEmptyParagraphs(
  ctx: HwpxXmlContext,
  count: number,
  charPrIDRef = 0,
): string {
  const safeCount = Math.max(1, count);
  const lines: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    lines.push(
      `  <hp:p id="${ctx.nextParaId()}" paraPrIDRef="4" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="${charPrIDRef}">
      <hp:t></hp:t>
    </hp:run>
  </hp:p>`,
    );
  }
  return lines.join('\n');
}

export interface HwpxTableCellSpec {
  colAddr: number;
  rowAddr: number;
  colSpan?: number;
  rowSpan?: number;
  width: number;
  height: number;
  borderFillIDRef: number;
  paragraphsXml: string;
}

export function buildHwpxTableParagraph(
  ctx: HwpxXmlContext,
  rows: HwpxTableCellSpec[][],
  colCount: number,
  totalHeight: number,
): string {
  const tblId = ctx.nextTblId();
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
          <hp:cellMargin left="280" right="280" top="180" bottom="180"/>
        </hp:tc>`,
        )
        .join('\n');
      return `      <hp:tr>\n${cellsXml}\n      </hp:tr>`;
    })
    .join('\n');

  return `  <hp:p id="${ctx.nextParaId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="${tblId}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="${rows.length}" colCnt="${colCount}" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
        <hp:sz width="${HWPX_CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${totalHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="100" bottom="200"/>
        <hp:inMargin left="240" right="240" top="150" bottom="150"/>
${rowsXml}
      </hp:tbl>
    </hp:run>
  </hp:p>`;
}

export function buildHwpxSectionOpeningPara(ctx: HwpxXmlContext): string {
  return `  <hp:p id="${ctx.nextParaId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
        <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
        <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
        <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
        <hp:pagePr landscape="WIDELY" width="${HWPX_PAGE_WIDTH}" height="${HWPX_PAGE_HEIGHT}" gutterType="LEFT_ONLY">
          <hp:margin header="2834" footer="2834" gutter="0" left="${HWPX_MARGIN_LR}" right="${HWPX_MARGIN_LR}" top="${HWPX_MARGIN_TOP}" bottom="${HWPX_MARGIN_BOTTOM}"/>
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

export function wrapHwpxSectionXml(paragraphs: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf">
${paragraphs.join('\n')}
</hs:sec>`;
}

/**
 * OWPML(KS X 6101) 규격을 준수하는 .hwpx ZIP 패키지 생성기
 * - mimetype 파일을 최우선 엔트리로 무압축(STORE) 기록
 */
export async function packageHwpxDocument(
  title: string,
  section0Xml: string,
  filename: string,
): Promise<HwpxBuildOutput> {
  const zip = new JSZip();

  zip.file('mimetype', HWPX_MIMETYPE, { compression: 'STORE' });
  zip.file('version.xml', buildVersionXml(), { compression: 'DEFLATE' });
  zip.file('settings.xml', buildSettingsXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/container.xml', buildContainerXml(), { compression: 'DEFLATE' });
  zip.file('META-INF/manifest.xml', buildManifestXml(), { compression: 'DEFLATE' });
  zip.file('Contents/content.hpf', buildContentHpf(title), { compression: 'DEFLATE' });
  zip.file('Contents/header.xml', buildHeaderXml(), { compression: 'DEFLATE' });
  zip.file('Contents/section0.xml', section0Xml, { compression: 'DEFLATE' });

  const data = await zip.generateAsync({
    type: 'uint8array',
    mimeType: HWPX_MIMETYPE,
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const blob = new Blob([data.buffer as ArrayBuffer], { type: HWPX_MIMETYPE });
  return { filename, data, blob };
}

export function triggerHwpxBinaryDownload(output: HwpxBuildOutput): void {
  const url = URL.createObjectURL(output.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = output.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
