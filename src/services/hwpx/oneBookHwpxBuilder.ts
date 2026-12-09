import type {
  BookInputRow,
  BookReviewResult,
  OneBookPackage,
} from '../../types/bookBridge';
import { packageHwpxDocument, type HwpxBuildOutput } from './hwpxPackager';
import {
  buildOneBookUnitAndQuizSectionXml,
  buildReadingBingoSectionXml,
} from './templates/oneBookSectionXml';
import { sanitizeFilename } from './xmlEscape';

export async function buildOneBookUnitQuizHwpx(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  pkg: OneBookPackage,
): Promise<HwpxBuildOutput> {
  const section0 = buildOneBookUnitAndQuizSectionXml(book, review, pkg);
  const safeName = sanitizeFilename(`${book.title}_온책읽기_${pkg.sessionCount}차시_퀴즈`);
  return packageHwpxDocument(pkg.unitTitle, section0, `${safeName}.hwpx`);
}

export async function buildReadingBingoHwpx(
  book: BookInputRow,
  pkg: OneBookPackage,
): Promise<HwpxBuildOutput> {
  const section0 = buildReadingBingoSectionXml(book, pkg);
  const safeName = sanitizeFilename(`${book.title}_독서빙고_${pkg.bingoBoard.size}x${pkg.bingoBoard.size}`);
  return packageHwpxDocument(pkg.bingoBoard.title, section0, `${safeName}.hwpx`);
}
