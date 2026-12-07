/**
 * OWPML (KS X 6101) Contents/header.xml 생성기
 *
 * CharPr IDs:
 *  0: 기본 본문 (10pt, 맑은 고딕/함초롬돋움)
 *  1: 문서 대제목 (17pt Bold, 딥 포레스트 그린 #1B5E4B)
 *  2: 부제/안내 (9.5pt, 슬레이트 #545B56)
 *  3: 섹션 소제목 (11.5pt Bold, #1F2421)
 *  4: 표 헤더 셀 (10pt Bold, #1B5E4B)
 *  5: 힌트/보조 안내 (9pt, #5C635E)
 *  6: 저학년 본문 (12pt, #1F2421)
 *  7: 저학년 질문 제목 (12.5pt Bold, #1F2421)
 *  8: 고학년/중등 질문 제목 (10.5pt Bold, #1F2421)
 *
 * ParaPr IDs:
 *  0: 좌측 정렬 기본 (줄간격 155%)
 *  1: 가운데 정렬 제목 (줄간격 140%)
 *  2: 섹션 헤더 (위 6pt, 아래 3pt)
 *  3: 표 셀 중앙 정렬
 *  4: 표 셀 좌측 정렬 (여유 줄간격 150%)
 *
 * BorderFill IDs:
 *  1: 테두리 없음 (기본)
 *  2: 기본 실선 표 테두리 (흰 배경)
 *  3: 헤더 음영 셀 (연한 세이지 크림 #EEF4F1 + 실선 테두리)
 *  4: 학생 기입 빈칸 박스 (진한 외곽선 #475569 + 흰 배경)
 *  5: 안내/도입 박스 (연한 미색 #FAF8F3 + 부드러운 실선)
 *  6: 창의 활동 대형 박스 (점선/긴선 강조 테두리 #1B5E4B + 흰 배경)
 */
export function buildHeaderXml(): string {
  const fontLangs = ['HANGUL', 'LATIN', 'HANJA', 'JAPANESE', 'OTHER', 'SYMBOL', 'USER'];

  const fontfacesXml = fontLangs
    .map(
      (lang) => `      <hh:fontface lang="${lang}" fontCnt="2">
        <hh:font id="0" face="함초롬돋움" type="TTF" isEmbedded="0"/>
        <hh:font id="1" face="함초롬바탕" type="TTF" isEmbedded="0"/>
      </hh:fontface>`,
    )
    .join('\n');

  const makeCharPr = (
    id: number,
    height: number,
    color: string,
    bold = false,
    fontRef = 0,
  ): string => `      <hh:charPr id="${id}" height="${height}" textColor="${color}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1">
        <hh:fontRef hangul="${fontRef}" latin="${fontRef}" hanja="${fontRef}" japanese="${fontRef}" other="${fontRef}" symbol="${fontRef}" user="${fontRef}"/>
        <hh:ratio hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>
        <hh:spacing hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>
        <hh:relSz hangul="100" latin="100" hanja="100" japanese="100" other="100" symbol="100" user="100"/>
        <hh:offset hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/>
        ${bold ? '<hh:bold/>' : ''}
        <hh:underline type="NONE" shape="SOLID" color="#000000"/>
        <hh:strikeout shape="NONE" color="#000000"/>
        <hh:outline type="NONE"/>
        <hh:shadow type="NONE" color="#C0C0C0" offsetX="10" offsetY="10"/>
      </hh:charPr>`;

  const makeBorderFill = (
    id: number,
    borderType: 'NONE' | 'SOLID' | 'DASH',
    borderColor: string,
    borderWidth: string,
    fillColor?: string,
  ): string => `      <hh:borderFill id="${id}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">
        <hh:slash type="NONE" Crooked="0" isCounter="0"/>
        <hh:backSlash type="NONE" Crooked="0" isCounter="0"/>
        <hh:leftBorder type="${borderType}" width="${borderWidth}" color="${borderColor}"/>
        <hh:rightBorder type="${borderType}" width="${borderWidth}" color="${borderColor}"/>
        <hh:topBorder type="${borderType}" width="${borderWidth}" color="${borderColor}"/>
        <hh:bottomBorder type="${borderType}" width="${borderWidth}" color="${borderColor}"/>
        <hh:diagonal type="NONE" width="0.1 mm" color="#000000"/>
        ${
          fillColor
            ? `<hc:fillBrush>
          <hc:winBrush faceColor="${fillColor}" hatchColor="#999999" alpha="0"/>
        </hc:fillBrush>`
            : ''
        }
      </hh:borderFill>`;

  const makeParaPr = (
    id: number,
    align: 'LEFT' | 'CENTER' | 'JUSTIFY',
    lineSpacing: number,
    marginPrev = 0,
    marginNext = 200,
  ): string => `      <hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0">
        <hh:align horizontal="${align}" vertical="BASELINE"/>
        <hh:heading type="NONE" idRef="0" level="0"/>
        <hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="0" keepWithNext="0" keepLines="0" pageBreakBefore="0" lineWrap="BREAK"/>
        <hh:autoSpacing eAsianEng="0" eAsianNum="0"/>
        <hh:margin>
          <hc:intent value="0" unit="HWPUNIT"/>
          <hc:left value="0" unit="HWPUNIT"/>
          <hc:right value="0" unit="HWPUNIT"/>
          <hc:prev value="${marginPrev}" unit="HWPUNIT"/>
          <hc:next value="${marginNext}" unit="HWPUNIT"/>
        </hh:margin>
        <hh:lineSpacing type="PERCENT" value="${lineSpacing}" unit="HWPUNIT"/>
        <hh:border borderFillIDRef="1" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="0" connect="0" ignoreMargin="0"/>
      </hh:paraPr>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hh:head xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" version="1.5" secCnt="1">
  <hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>
  <hh:refList>
    <hh:fontfaces itemCnt="7">
${fontfacesXml}
    </hh:fontfaces>
    <hh:borderFills itemCnt="6">
${makeBorderFill(1, 'NONE', '#000000', '0.1 mm')}
${makeBorderFill(2, 'SOLID', '#CBD5E1', '0.15 mm', '#FFFFFF')}
${makeBorderFill(3, 'SOLID', '#CBD5E1', '0.15 mm', '#EEF4F1')}
${makeBorderFill(4, 'SOLID', '#64748B', '0.2 mm', '#FFFFFF')}
${makeBorderFill(5, 'SOLID', '#D6D0C4', '0.15 mm', '#FAF8F3')}
${makeBorderFill(6, 'DASH', '#1B5E4B', '0.25 mm', '#FFFFFF')}
    </hh:borderFills>
    <hh:charProperties itemCnt="9">
${makeCharPr(0, 1000, '#1F2421', false, 0)}
${makeCharPr(1, 1700, '#1B5E4B', true, 1)}
${makeCharPr(2, 950, '#545B56', false, 0)}
${makeCharPr(3, 1150, '#1B5E4B', true, 0)}
${makeCharPr(4, 1000, '#1B5E4B', true, 0)}
${makeCharPr(5, 900, '#5C635E', false, 0)}
${makeCharPr(6, 1200, '#1F2421', false, 0)}
${makeCharPr(7, 1250, '#1F2421', true, 0)}
${makeCharPr(8, 1050, '#1F2421', true, 0)}
    </hh:charProperties>
    <hh:tabProperties itemCnt="1">
      <hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/>
    </hh:tabProperties>
    <hh:numberings itemCnt="1">
      <hh:numbering id="1" start="0">
        <hh:paraHead start="1" level="1" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="DIGIT" charPrIDRef="0" checkable="0">^1.</hh:paraHead>
      </hh:numbering>
    </hh:numberings>
    <hh:paraProperties itemCnt="5">
${makeParaPr(0, 'LEFT', 155, 0, 180)}
${makeParaPr(1, 'CENTER', 140, 0, 220)}
${makeParaPr(2, 'LEFT', 145, 500, 160)}
${makeParaPr(3, 'CENTER', 140, 60, 60)}
${makeParaPr(4, 'LEFT', 150, 80, 80)}
    </hh:paraProperties>
    <hh:styles itemCnt="1">
      <hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/>
    </hh:styles>
  </hh:refList>
  <hh:compatibleDocument targetProgram="HWP201X">
    <hh:layoutCompatibility/>
  </hh:compatibleDocument>
  <hh:docOption>
    <hh:linkinfo path="" pageInherit="0" footnoteInherit="0"/>
  </hh:docOption>
</hh:head>`;
}
