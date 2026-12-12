import { GoogleGenAI } from '@google/genai';
import {
  bookBatchReviewJsonSchema,
  bookBatchReviewZodSchema,
  oneBookPackageJsonSchema,
  oneBookPackageZodSchema,
  readingWorksheetJsonSchema,
  readingWorksheetZodSchema,
  type Stage2BOneBookPayload,
  type Stage2WorksheetPayload,
} from '../../schemas/bookSchemas';
import type {
  BookInputRow,
  BookReviewResult,
  ReviewConfig,
  UrlCitation,
} from '../../types/bookBridge';
import { getKdcMeta, resolveBookKdc } from '../kdc/kdcClassifier';
import type { PublicCatalogMetadata } from '../catalog/publicCatalogClient';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

export interface InteractionLike {
  output_text?: string | null;
  steps?: Array<{
    type?: string;
    arguments?: { queries?: string[] };
    content?: Array<{
      type?: string;
      text?: string;
      annotations?: Array<{
        type?: string;
        title?: string;
        url?: string;
        start_index?: number;
        end_index?: number;
        startIndex?: number;
        endIndex?: number;
      }>;
    }>;
  }>;
}

export interface CitationSpan extends UrlCitation {
  startIndex?: number;
  endIndex?: number;
  citedSnippet?: string;
}

export interface Stage1BatchApiResult {
  reviews: BookReviewResult[];
  searchQueryCount: number;
  rawCitations: UrlCitation[];
}

export function isRateLimitError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as { status?: number; statusCode?: number; code?: number; message?: string };
  if (anyErr.status === 429 || anyErr.statusCode === 429 || anyErr.code === 429) {
    return true;
  }
  const msg = String(anyErr.message ?? err).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('quota')
  );
}

export function formatGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('401')) {
    return 'Google AI Studio API 키가 유효하지 않습니다. 상단 [API 키 설정]에서 키를 다시 확인해 주세요.';
  }
  if (isRateLimitError(err)) {
    return '무료 호출 한도(429)에 일시적으로 도달했습니다. 잠시 후 순차 모드로 자동 재시도하거나 이어서 실행해 주세요.';
  }
  if (lower.includes('403') || lower.includes('permission')) {
    return 'API 키 권한 오류(403)가 발생했습니다. Google AI Studio에서 키 활성화 상태를 확인해 주세요.';
  }
  return `Gemini API 호출 오류: ${msg}`;
}

/**
 * Interactions API 응답에서 최종 텍스트 본문을 안전하게 추출합니다.
 */
export function extractInteractionText(interaction: InteractionLike): string {
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim().length > 0) {
    return interaction.output_text.trim();
  }

  const chunks: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text' && typeof block.text === 'string') {
          chunks.push(block.text);
        }
      }
    }
  }
  return chunks.join('\n').trim();
}

/**
 * Interactions API 응답 steps에서 url_citation 주석(출처 링크)을 모두 추출합니다.
 */
export function extractUrlCitations(interaction: InteractionLike): CitationSpan[] {
  const spans: CitationSpan[] = [];
  const seen = new Set<string>();

  for (const step of interaction.steps ?? []) {
    if (step.type !== 'model_output') continue;
    for (const block of step.content ?? []) {
      if (block.type !== 'text' || !Array.isArray(block.annotations)) continue;
      const text = block.text ?? '';
      for (const ann of block.annotations) {
        if (ann.type !== 'url_citation' || !ann.url) continue;
        const url = ann.url.trim();
        if (!/^https?:\/\//i.test(url)) continue;

        const start = ann.start_index ?? ann.startIndex;
        const end = ann.end_index ?? ann.endIndex;
        const citedSnippet =
          typeof start === 'number' &&
          typeof end === 'number' &&
          start >= 0 &&
          end <= text.length &&
          start < end
            ? text.slice(start, end)
            : undefined;

        const key = `${url}::${start ?? ''}::${end ?? ''}`;
        if (seen.has(key)) continue;
        seen.add(key);

        let fallbackTitle = '출처 보기';
        try {
          fallbackTitle = new URL(url).hostname.replace(/^www\./, '');
        } catch {
          // ignore malformed URL host
        }

        spans.push({
          title: (ann.title ?? '').trim() || fallbackTitle,
          url,
          startIndex: start,
          endIndex: end,
          citedSnippet,
        });
      }
    }
  }

  return spans;
}

/**
 * 응답 내 google_search_call 스텝에서 실제 실행된 검색 쿼리 수를 집계합니다.
 */
export function countGoogleSearchQueries(interaction: InteractionLike): number {
  let count = 0;
  for (const step of interaction.steps ?? []) {
    if (step.type === 'google_search_call') {
      const queries = step.arguments?.queries;
      count += Array.isArray(queries) && queries.length > 0 ? queries.length : 1;
    }
  }
  return Math.max(count, 1);
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

function isValidHttpUrl(url: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(url.trim());
}

/**
 * 배치 전체 텍스트의 byte/char 위치 및 도서명 매칭을 이용해 url_citation을 각 도서에 매핑합니다.
 */
function resolveCitationsForBook(
  book: BookInputRow,
  rawJsonText: string,
  modelReferenceUrls: Array<{ title: string; url: string }>,
  allAnnotations: CitationSpan[],
  verificationStatus: BookReviewResult['verificationStatus'],
): UrlCitation[] {
  if (verificationStatus === 'NOT_FOUND') {
    return [];
  }

  const deduped = new Map<string, UrlCitation>();
  const add = (title: string, url: string) => {
    const cleanUrl = url.trim();
    if (!isValidHttpUrl(cleanUrl)) return;
    if (!deduped.has(cleanUrl)) {
      let safeTitle = title.trim();
      if (!safeTitle) {
        try {
          safeTitle = new URL(cleanUrl).hostname.replace(/^www\./, '');
        } catch {
          safeTitle = '출처';
        }
      }
      deduped.set(cleanUrl, { title: safeTitle, url: cleanUrl });
    }
  };

  // 1) JSON 문자열 내에서 해당 bookId가 등장하는 구간을 찾아 범위가 겹치는 url_citation 우선 매핑
  const idToken = `"${book.id}"`;
  const idIndex = rawJsonText.indexOf(idToken);
  if (idIndex >= 0 && allAnnotations.length > 0) {
    const nextBookIndex = rawJsonText.indexOf('"bookId"', idIndex + idToken.length);
    const segmentEnd = nextBookIndex > idIndex ? nextBookIndex : rawJsonText.length;

    for (const span of allAnnotations) {
      if (
        typeof span.startIndex === 'number' &&
        typeof span.endIndex === 'number' &&
        span.endIndex >= idIndex &&
        span.startIndex <= segmentEnd
      ) {
        add(span.title, span.url);
      }
    }
  }

  // 2) 인용 텍스트/제목에 도서명 핵심 단어가 포함된 경우 추가 매핑
  const titleKeyword = book.title.trim().split(/[:\-(]/)[0].trim();
  if (titleKeyword.length >= 2) {
    for (const span of allAnnotations) {
      const hay = `${span.title} ${span.citedSnippet ?? ''}`;
      if (hay.includes(titleKeyword)) {
        add(span.title, span.url);
      }
    }
  }

  // 3) 모델이 referenceUrls로 정리해 준 실제 검색 URL 보조 병합
  for (const ref of modelReferenceUrls) {
    add(ref.title, ref.url);
  }

  // 4) 여전히 비어있고 배치에 확인된 url_citation이 존재할 때, VERIFIED/PARTIAL 도서에 한해 상위 출처 보완
  if (deduped.size === 0 && allAnnotations.length > 0) {
    for (const span of allAnnotations.slice(0, 2)) {
      add(span.title, span.url);
    }
  }

  return Array.from(deduped.values()).slice(0, 4);
}

export function buildStage1BatchPrompt(
  batch: BookInputRow[],
  config: ReviewConfig,
  catalogMap: Record<string, PublicCatalogMetadata> = {},
): string {
  const gradeText =
    config.targetGrades.length > 0 ? config.targetGrades.join(', ') : `${config.schoolLevel} 전체`;

  const bookLines = batch
    .map((b, i) => {
      const cat = catalogMap[b.id];
      const catHint = cat
        ? ` | [공공서지확인: ${cat.source}${cat.classNoRaw ? ` KDC:${cat.classNoRaw}` : ''}${cat.publicationYear ? ` (${cat.publicationYear})` : ''}]`
        : '';
      return `${i + 1}. [${b.id}] 도서명: ${b.title} / 저자: ${b.author || cat?.author || '미상'} / 출판사: ${b.publisher || cat?.publisher || '미상'} / ISBN: ${b.normalizedIsbn || b.isbn || '없음'}${catHint}`;
    })
    .join('\n');

  return `당신은 대한민국 학교 도서관 도서선정위원회를 지원하는 베테랑 사서교사입니다.
대상 학교급: ${config.schoolLevel} (${gradeText})

아래 ${batch.length}권의 신간 희망 도서에 대해 반드시 Google Search로 실제 출판 정보(서점·국립중앙도서관·출판사 소개)를 확인하고 JSON 스키마에 맞춰 정리해 주세요.

[필수 원칙]
1. verificationStatus: 실제 도서 출판 정보와 내용을 확인했으면 "VERIFIED", 서지 정보 일부만 확인되면 "PARTIAL", 실제 존재하지 않거나 검색으로 도서 정보를 전혀 확인할 수 없으면 반드시 "NOT_FOUND"로 표기하세요.
2. 환각 절대 금지: "NOT_FOUND"인 도서의 줄거리나 교과 연계를 절대로 지어내지 마세요. summary에는 "검색으로 실제 출판 정보를 확인할 수 없어 선정위원회에서 도서명·ISBN을 직접 확인해야 합니다."라고 적고, curriculumLinks는 빈 배열 [], reviewFlag는 "NOT_FOUND"로 반환하세요.
3. summary: 교사와 학부모가 한눈에 파악할 수 있는 2~3줄 핵심 소개를 한국어로 작성하세요.
4. recommendedGrades: 권장 학년군 (예: "초등 1~2학년", "초등 5~6학년", "중등 1~3학년").
5. curriculumLinks: 2022 개정 교육과정 연계 교과(국어/수학/사회/과학/도덕/실과/예체능/창체 등)와 단원 키워드를 최대 2개 제시하세요.
6. kdcCode: 한국십진분류법(KDC) 대분류 코드("000" 총류, "100" 철학, "200" 종교, "300" 사회과학, "400" 자연과학, "500" 기술과학, "600" 예술, "700" 언어, "800" 문학, "900" 역사 중 택 1)를 지정하세요.
7. reviewFlag: 대상 학교급(${config.schoolLevel})과 권장 학년군이 맞지 않으면 "CHECK_AGE_FIT", 폭력성·선정성·공포·사실오류·편향 등 사전 확인이 필요하면 "CHECK_SENSITIVE_CONTENT", 확인 불가면 "NOT_FOUND", 적합하면 "OK"를 지정하고 reviewReason에 구체적 사유를 적으세요.
8. 입력된 모든 ${batch.length}권의 bookId를 빠짐없이 books 배열에 포함해 응답하세요.

[검토 도서 목록]
${bookLines}`;
}

export async function runStage1BatchReview(
  apiKey: string,
  batch: BookInputRow[],
  config: ReviewConfig,
  catalogMap: Record<string, PublicCatalogMetadata> = {},
): Promise<Stage1BatchApiResult> {
  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildStage1BatchPrompt(batch, config, catalogMap);

  const interaction = (await ai.interactions.create({
    model: GEMINI_MODEL,
    input: prompt,
    tools: [{ type: 'google_search' }],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: bookBatchReviewJsonSchema as unknown as Record<string, unknown>,
    },
    generation_config: {
      thinking_level: 'minimal',
    },
  })) as unknown as InteractionLike;

  const rawText = extractInteractionText(interaction);
  if (!rawText) {
    throw new Error('모델이 빈 응답을 반환했습니다.');
  }

  const parsedJson = JSON.parse(stripJsonFences(rawText));
  const validated = bookBatchReviewZodSchema.parse(parsedJson);
  const allAnnotations = extractUrlCitations(interaction);
  const searchQueryCount = countGoogleSearchQueries(interaction);

  const resultMap = new Map(validated.books.map((item) => [item.bookId, item]));
  const reviews: BookReviewResult[] = batch.map((book) => {
    const matched = resultMap.get(book.id);
    if (!matched) {
      return {
        bookId: book.id,
        verificationStatus: 'NOT_FOUND',
        summary: '배치 응답에서 누락되어 도서 정보를 확인할 수 없습니다. 개별 재검토가 필요합니다.',
        recommendedGrades: '확인 불가',
        curriculumLinks: [],
        reviewFlag: 'NOT_FOUND',
        reviewReason: 'API 응답 누락 — 도서명 및 ISBN 확인 필요',
        sourceCitations: [],
      };
    }

    const isNotFound = matched.verificationStatus === 'NOT_FOUND';
    const citations = resolveCitationsForBook(
      book,
      rawText,
      matched.referenceUrls ?? [],
      allAnnotations,
      matched.verificationStatus,
    );

    const catalogMeta = catalogMap[book.id];
    const kdcMeta = isNotFound
      ? undefined
      : catalogMeta?.kdcCode
        ? getKdcMeta(catalogMeta.kdcCode)
        : matched.kdcCode
          ? getKdcMeta(matched.kdcCode)
          : resolveBookKdc(book, {
              summary: matched.summary,
              curriculumLinks: matched.curriculumLinks,
            });

    return {
      bookId: book.id,
      verificationStatus: matched.verificationStatus,
      summary: isNotFound
        ? matched.summary || '검색 결과에서 실제 도서 출판 정보를 확인할 수 없습니다.'
        : matched.summary,
      recommendedGrades: isNotFound ? '확인 불가' : matched.recommendedGrades,
      curriculumLinks: isNotFound ? [] : matched.curriculumLinks.slice(0, 2),
      reviewFlag: isNotFound ? 'NOT_FOUND' : matched.reviewFlag,
      reviewReason: matched.reviewReason,
      sourceCitations: citations,
      kdcCode: kdcMeta?.code,
      kdcLabel: kdcMeta?.shortLabel,
      coverImageUrl: isNotFound ? undefined : catalogMeta?.coverImageUrl,
      catalogEnriched: Boolean(catalogMeta),
      fromCache: false,
    };
  });

  return {
    reviews,
    searchQueryCount,
    rawCitations: allAnnotations.map(({ title, url }) => ({ title, url })),
  };
}

export async function runStage2WorksheetGeneration(
  apiKey: string,
  prompt: string,
): Promise<Stage2WorksheetPayload> {
  const ai = new GoogleGenAI({ apiKey });

  const interaction = (await ai.interactions.create({
    model: GEMINI_MODEL,
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: readingWorksheetJsonSchema as unknown as Record<string, unknown>,
    },
    generation_config: {
      thinking_level: 'medium',
    },
  })) as unknown as InteractionLike;

  const rawText = extractInteractionText(interaction);
  if (!rawText) {
    throw new Error('활동지 생성 응답이 비어 있습니다.');
  }

  const parsedJson = JSON.parse(stripJsonFences(rawText));
  return readingWorksheetZodSchema.parse(parsedJson);
}

export async function runStage2BOneBookGeneration(
  apiKey: string,
  prompt: string,
): Promise<Stage2BOneBookPayload> {
  const ai = new GoogleGenAI({ apiKey });

  const interaction = (await ai.interactions.create({
    model: GEMINI_MODEL,
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: oneBookPackageJsonSchema as unknown as Record<string, unknown>,
    },
    generation_config: {
      thinking_level: 'medium',
    },
  })) as unknown as InteractionLike;

  const rawText = extractInteractionText(interaction);
  if (!rawText) {
    throw new Error('온책읽기 수업 패키지 응답이 비어 있습니다.');
  }

  const parsedJson = JSON.parse(stripJsonFences(rawText));
  return oneBookPackageZodSchema.parse(parsedJson);
}
