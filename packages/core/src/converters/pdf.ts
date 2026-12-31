export interface PdfPage {
  /** In points of paper. */
  readonly width: number;
  readonly height: number;
  /** What to draw, in the words of PDF. */
  readonly drawing: string;
  /** What else to say of the page, for example that it lies on its side. */
  readonly more?: string;
}

/** The shortest PDF with these pages, to try our programs with. "more": what its last part says besides. */
export function pdfOf(pages: readonly PdfPage[], more = ''): Buffer {
  const numbers = pages.map((_, place) => 4 + 2 * place);
  const parts = [
    '<</Type/Catalog/Pages 2 0 R>>',
    `<</Type/Pages/Count ${String(pages.length)}/Kids[${numbers.map((number) => `${String(number)} 0 R`).join(' ')}]>>`,
    '<</Type/Font/Subtype/Type1/BaseFont/Times-Roman>>',
    ...pages.flatMap((page, place) => [
      `<</Type/Page/Parent 2 0 R/Resources<</Font<</F 3 0 R>>>>/Contents ${String(5 + 2 * place)} 0 R` +
        `/MediaBox[0 0 ${String(page.width)} ${String(page.height)}]${page.more ?? ''}>>`,
      `<</Length ${String(page.drawing.length)}>>stream\n${page.drawing}\nendstream`,
    ]),
  ];
  const places: string[] = [];
  let text = '%PDF-1.4\n';
  for (const [place, part] of parts.entries()) {
    places.push(`${String(text.length).padStart(10, '0')} 00000 n \n`);
    text += `${String(place + 1)} 0 obj${part}endobj\n`;
  }
  const size = String(parts.length + 1);
  const index = `xref\n0 ${size}\n0000000000 65535 f \n${places.join('')}`;
  const end = `trailer<</Size ${size}/Root 1 0 R${more}>>\nstartxref\n${String(text.length)}\n%%EOF\n`;
  return Buffer.from(text + index + end);
}

/** The upper half of a page in one colour and the lower half in another, each as three shares of one. */
export function flagPage(
  { width, height }: Pick<PdfPage, 'width' | 'height'>,
  above: string,
  below: string,
): PdfPage {
  const half = (from: number) => `0 ${String(from)} ${String(width)} ${String(height / 2)} re f`;
  return { width, height, drawing: `${above} rg ${half(height / 2)} ${below} rg ${half(0)}` };
}
