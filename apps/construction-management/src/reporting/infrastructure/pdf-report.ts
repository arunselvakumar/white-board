import {
  PDFDocument,
  StandardFonts,
  rgb,
  type Color,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";

import { embedNotoText } from "@/src/shared-kernel/pdf/noto-text";

import type {
  Cell,
  ReportColumn,
  ReportDocument,
  ReportTable,
} from "../domain/report-document";
import type { DprImageLoader } from "./dpr-pdf";
import { skipImage } from "./report-image-skipped";

const SIZES = {
  a4: { width: 841.89, height: 595.28 },
  a3: { width: 1190.55, height: 841.89 },
} as const;
const MARGIN = 28;
/** The header logo's box, in points. */
const LOGO_BOX = { width: 54, height: 40 };
const FOOTER = 18;
const INK = rgb(0.1, 0.1, 0.12);
const MUTED = rgb(0.4, 0.4, 0.45);
const RULE = rgb(0.82, 0.84, 0.87);
const HEAD_FILL = rgb(0.91, 0.93, 0.97);
const ZEBRA = rgb(0.97, 0.97, 0.98);
const TOTAL_FILL = rgb(0.93, 0.94, 0.95);

/**
 * Standard PDF fonts are WinAnsi: Latin-1 prints (½ included), ₹ and
 * Indian scripts do not. The Excel file keeps the original text.
 */
export function printable(value: string): string {
  return value
    .replace(/₹\s?/g, "Rs. ")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s/g, " ")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
}

function formatter(
  currency: string,
  clean: (text: string) => string = printable,
): (cell: Cell, col: ReportColumn) => string {
  const money = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const decimal = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  });
  const quantity = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 3,
  });
  return (cell, col) => {
    if (cell == null) return "";
    if (typeof cell === "string") return clean(cell);
    switch (col.kind) {
      case "money":
        return money.format(cell / 100);
      case "count":
        return String(cell);
      case "quantity":
        return quantity.format(cell);
      default:
        return decimal.format(cell);
    }
  };
}

/**
 * How the writer prints text: the standard Helvetica (WinAnsi, `printable`)
 * or embedded Noto fonts (Indian scripts and ₹ print, CM-805).
 */
type Typeface = {
  clean(text: string): string;
  width(text: string, size: number, bold?: boolean): number;
  draw(
    page: PDFPage,
    text: string,
    options: {
      x: number;
      y: number;
      size: number;
      bold?: boolean;
      color: Color;
    },
  ): void;
};

function standardFace(regular: PDFFont, bold: PDFFont): Typeface {
  const font = (heavy?: boolean) => (heavy === true ? bold : regular);
  return {
    clean: printable,
    width: (text, size, heavy) => font(heavy).widthOfTextAtSize(text, size),
    draw: (page, text, options) => {
      page.drawText(text, {
        x: options.x,
        y: options.y,
        size: options.size,
        font: font(options.bold),
        color: options.color,
      });
    },
  };
}

/** Cuts `text` to fit `width` at `size`, ending with "..". */
function fit(
  text: string,
  face: Typeface,
  size: number,
  width: number,
  bold = false,
): string {
  if (face.width(text, size, bold) <= width) return text;
  // Code points: a cut never splits a surrogate pair.
  let cut = Array.from(text);
  while (cut.length > 0 && face.width(`${cut.join("")}..`, size, bold) > width)
    cut = cut.slice(0, -1);
  return cut.length === 0 ? "" : `${cut.join("")}..`;
}

/** Splits a header label into lines no wider than `width`. */
function wrap(
  text: string,
  face: Typeface,
  size: number,
  width: number,
  bold = false,
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line.length === 0 ? word : `${line} ${word}`;
    if (face.width(next, size, bold) <= width || line.length === 0) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line.length > 0) lines.push(line);
  return lines.map((item) => fit(item, face, size, width, bold));
}

function hasMoney(document: ReportDocument): boolean {
  return document.tables.some((table) =>
    table.columns.some((col) => col.kind === "money"),
  );
}

type Layout = {
  widths: number[];
  size: number;
  rowHeight: number;
};

function layout(columns: readonly ReportColumn[], available: number): Layout {
  const units = columns.reduce((sum, col) => sum + col.width, 0);
  const perUnit = available / units;
  // A width unit is about one character; digits and capitals in Helvetica
  // run to about 0.6 em, plus the cell padding.
  const size = Math.max(4.5, Math.min(8, perUnit / 0.7));
  return {
    widths: columns.map((col) => col.width * perUnit),
    size,
    rowHeight: size + 5,
  };
}

class PdfWriter {
  private page!: PDFPage;
  private y = 0;
  readonly pages: PDFPage[] = [];

  constructor(
    private readonly pdf: PDFDocument,
    private readonly face: Typeface,
    private readonly document: ReportDocument,
    private readonly logo: PDFImage | null = null,
  ) {}

  private get size() {
    return SIZES[this.document.pageSize];
  }

  private get width() {
    return this.size.width - MARGIN * 2;
  }

  private text(
    value: string,
    x: number,
    y: number,
    options: { size: number; bold?: boolean; muted?: boolean },
  ) {
    this.face.draw(this.page, this.face.clean(value), {
      x,
      y,
      size: options.size,
      bold: options.bold,
      color: options.muted === true ? MUTED : INK,
    });
  }

  /** A new page with the report header (every page carries it). */
  newPage(): void {
    const { width, height } = this.size;
    this.page = this.pdf.addPage([width, height]);
    this.pages.push(this.page);
    const { header } = this.document;
    let y = height - MARGIN - 12;
    // The logo sits left of the header block, scaled into 54 × 40.
    let x = MARGIN;
    if (this.logo != null) {
      const scale = Math.min(
        LOGO_BOX.width / this.logo.width,
        LOGO_BOX.height / this.logo.height,
        1,
      );
      const w = this.logo.width * scale;
      const h = this.logo.height * scale;
      this.page.drawImage(this.logo, {
        x: MARGIN,
        y: height - MARGIN - (LOGO_BOX.height + h) / 2,
        width: w,
        height: h,
      });
      x = MARGIN + LOGO_BOX.width + 10;
    }
    this.text(header.company, x, y, { size: 13, bold: true });
    y -= 15;
    this.text(header.title, x, y, { size: 11, bold: true });
    y -= 13;
    const facts = [
      ...(header.project == null ? [] : [`Project: ${header.project}`]),
      ...(header.address == null ? [] : [`Address: ${header.address}`]),
      `Period: ${header.period}`,
      ...(hasMoney(this.document) ? [`Amounts in ${header.currency}`] : []),
    ].join("     ");
    this.text(
      fit(this.face.clean(facts), this.face, 8.5, width - MARGIN - x),
      x,
      y,
      {
        size: 8.5,
      },
    );
    if (this.logo != null) y = Math.min(y, height - MARGIN - LOGO_BOX.height);
    y -= 6;
    this.page.drawLine({
      start: { x: MARGIN, y },
      end: { x: width - MARGIN, y },
      thickness: 0.6,
      color: RULE,
    });
    this.y = y - 12;
  }

  notes(): void {
    for (const note of this.document.notes) {
      for (const line of wrap(
        this.face.clean(note),
        this.face,
        7.5,
        this.width,
      )) {
        this.text(line, MARGIN, this.y, { size: 7.5, muted: true });
        this.y -= 10;
      }
    }
    this.y -= 4;
  }

  private headerRow(table: ReportTable, grid: Layout): void {
    const lines = table.columns.map((col, index) =>
      wrap(
        this.face.clean(col.label),
        this.face,
        grid.size,
        (grid.widths[index] ?? 0) - 4,
        true,
      ),
    );
    const count = Math.min(3, Math.max(...lines.map((item) => item.length)));
    const height = count * (grid.size + 1.5) + 5;
    this.page.drawRectangle({
      x: MARGIN,
      y: this.y - height,
      width: this.width,
      height,
      color: HEAD_FILL,
    });
    let x = MARGIN;
    table.columns.forEach((col, index) => {
      const width = grid.widths[index] ?? 0;
      (lines[index] ?? []).slice(0, 3).forEach((line, lineIndex) => {
        const textWidth = this.face.width(line, grid.size, true);
        const lineX = col.kind === "text" ? x + 2 : x + width - 2 - textWidth;
        this.face.draw(this.page, line, {
          x: lineX,
          y: this.y - 3 - (lineIndex + 1) * (grid.size + 1.5) + 1.5,
          size: grid.size,
          bold: true,
          color: INK,
        });
      });
      x += width;
    });
    this.y -= height;
  }

  private row(
    table: ReportTable,
    grid: Layout,
    values: readonly string[],
    style: { bold?: boolean; fill?: ReturnType<typeof rgb> },
  ): void {
    const bold = style.bold === true;
    if (style.fill != null)
      this.page.drawRectangle({
        x: MARGIN,
        y: this.y - grid.rowHeight,
        width: this.width,
        height: grid.rowHeight,
        color: style.fill,
      });
    let x = MARGIN;
    table.columns.forEach((col, index) => {
      const width = grid.widths[index] ?? 0;
      const text = fit(
        values[index] ?? "",
        this.face,
        grid.size,
        width - 4,
        bold,
      );
      if (text.length > 0) {
        const textWidth = this.face.width(text, grid.size, bold);
        this.face.draw(this.page, text, {
          x: col.kind === "text" ? x + 2 : x + width - 2 - textWidth,
          y: this.y - grid.rowHeight + 3.2,
          size: grid.size,
          bold,
          color: INK,
        });
      }
      x += width;
    });
    this.y -= grid.rowHeight;
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: MARGIN + this.width, y: this.y },
      thickness: 0.3,
      color: RULE,
    });
  }

  table(table: ReportTable, first: boolean): void {
    this.newPage();
    if (first) this.notes();
    const grid = layout(table.columns, this.width);
    const format = formatter(this.document.header.currency, (text) =>
      this.face.clean(text),
    );
    const cells = (values: readonly Cell[]) =>
      table.columns.map((col, index) => format(values[index] ?? null, col));
    const bottom = MARGIN + FOOTER;

    if (this.document.tables.length > 1) {
      this.text(table.name, MARGIN, this.y, { size: 10, bold: true });
      this.y -= 8;
    }
    this.headerRow(table, grid);
    if (table.rows.length === 0) {
      this.y -= 4;
      this.text("No records in this period.", MARGIN + 2, this.y - grid.size, {
        size: grid.size + 1,
        muted: true,
      });
      this.y -= grid.rowHeight + 4;
    }
    table.rows.forEach((values, index) => {
      if (this.y - grid.rowHeight < bottom) {
        this.newPage();
        this.headerRow(table, grid);
      }
      this.row(table, grid, cells(values), {
        fill: index % 2 === 1 ? ZEBRA : undefined,
      });
    });
    if (table.totals != null) {
      if (this.y - grid.rowHeight < bottom) {
        this.newPage();
        this.headerRow(table, grid);
      }
      this.row(table, grid, cells(table.totals), {
        bold: true,
        fill: TOTAL_FILL,
      });
    }
  }

  /**
   * Every page's footer: "Generated by … on …" on the left (ADR CM-0021
   * §2), the report, Project and period and "Page x of y" on the right.
   */
  footers(): void {
    const total = this.pages.length;
    const { header } = this.document;
    const size = 7.5;
    const generated = this.face.clean(header.generated);
    const left = this.face.width(generated, size);
    this.pages.forEach((page, index) => {
      const label = `Page ${String(index + 1)} of ${String(total)}`;
      const right = fit(
        this.face.clean(
          [header.title, header.project, header.period]
            .filter((part) => part != null)
            .join(" - "),
        ),
        this.face,
        size,
        Math.max(
          0,
          page.getWidth() -
            MARGIN * 2 -
            left -
            this.face.width(label, size) -
            36,
        ),
      );
      const trail = right === "" ? label : `${right}    ${label}`;
      this.face.draw(page, trail, {
        x: page.getWidth() - MARGIN - this.face.width(trail, size),
        y: MARGIN - 6,
        size,
        color: MUTED,
      });
      this.face.draw(page, generated, {
        x: MARGIN,
        y: MARGIN - 6,
        size,
        color: MUTED,
      });
    });
  }
}

/** Noto text: whatever script a name is written in prints (CM-805). */
function notoFace(noto: Awaited<ReturnType<typeof embedNotoText>>): Typeface {
  return {
    clean: (text) => text.replace(/\s/g, " "),
    width: (text, size, bold) => noto.width(text, size, bold),
    draw: (page, text, options) => {
      noto.draw(page, text, options);
    },
  };
}

/**
 * Whether any text would lose characters in the standard fonts: a name in
 * an Indian script (the requester in the footer, a Labour, the Company)
 * prints as "?" there, so such a report uses the Noto face instead.
 */
export function needsNoto(texts: readonly string[]): boolean {
  return texts.some((text) =>
    /[^\x20-\x7e\xa0-\xff]/.test(
      text
        .replace(/₹/g, "")
        .replace(/[–—‘’“”]/g, "")
        .replace(/\s/g, " "),
    ),
  );
}

/** Every string the document prints, so the Noto fonts it needs are embedded. */
export function reportTexts(document: ReportDocument): string[] {
  const texts: string[] = [
    ...Object.values(document.header).flatMap((value) =>
      typeof value === "string" ? [value] : [],
    ),
    ...document.notes,
    "No records in this period.",
    "Page 0123456789 of",
  ];
  for (const table of document.tables) {
    texts.push(table.name, ...table.columns.map((col) => col.label));
    for (const row of [...table.rows, table.totals ?? []])
      for (const cell of row) if (typeof cell === "string") texts.push(cell);
  }
  return texts;
}

/** The header logo as a PDF image; null when there is none or it cannot be read. */
async function embedLogo(
  pdf: PDFDocument,
  document: ReportDocument,
  images: DprImageLoader | undefined,
): Promise<PDFImage | null> {
  const ref = document.header.logo;
  if (ref == null || images == null) return null;
  try {
    const image = await images(ref, "logo");
    if (image == null) return null;
    return image.format === "png"
      ? await pdf.embedPng(image.bytes)
      : await pdf.embedJpg(image.bytes);
  } catch (error) {
    return skipImage(error);
  }
}

/**
 * The document as a landscape PDF (A4, A3 for the muster roll): the
 * header on every page, each table paginated with its header row
 * repeated, a totals row, and "Page x of y" (`modules/11` conventions).
 */
export async function renderPdf(
  document: ReportDocument,
  /** Loads the header logo from storage; without it no logo prints. */
  images?: DprImageLoader,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(
    printable(
      [document.header.title, document.header.project]
        .filter((part) => part != null)
        .join(" - "),
    ),
  );
  pdf.setAuthor(printable(document.header.company));
  pdf.setCreator("Construction Management");
  const face =
    document.fonts === "noto" || needsNoto(reportTexts(document))
      ? notoFace(await embedNotoText(pdf, reportTexts(document)))
      : standardFace(
          await pdf.embedFont(StandardFonts.Helvetica),
          await pdf.embedFont(StandardFonts.HelveticaBold),
        );
  const writer = new PdfWriter(
    pdf,
    face,
    document,
    await embedLogo(pdf, document, images),
  );
  document.tables.forEach((table, index) => {
    writer.table(table, index === 0);
  });
  if (document.tables.length === 0) writer.newPage();
  writer.footers();
  return pdf.save();
}
