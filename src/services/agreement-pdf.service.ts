import "server-only";
import fs from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { sanitizePdfText } from "@/lib/agreement";
import { formatDateTimeId, formatRupiah } from "@/lib/format";

export interface AgreementPdfInput {
  documentNumber: string;
  bookingCode: string;
  signedAt: Date;
  verificationHash: string;
  business: {
    name: string;
    address: string;
    phone: string;
    city: string;
  };
  branch: {
    name: string;
    phone: string;
    address: string | null;
    city: string | null;
  };
  customer: {
    fullNameKtp: string;
    phone: string;
    email: string;
    address: string;
  };
  rental: {
    startAt: Date;
    endAt: Date;
    totalAmount: number;
    items: Array<{
      unitCode: string;
      modelName: string;
      storageSpec: string;
      color: string;
      imei: string | null;
      serialNumber: string | null;
      quantityHours: number;
      subtotal: number;
    }>;
  };
  clauses: string[];
  signerName: string;
  signaturePngBuffer: Buffer;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 46;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const COLOR_INK = rgb(0.11, 0.11, 0.13);
const COLOR_MUTED = rgb(0.42, 0.43, 0.47);
const COLOR_BORDER = rgb(0.84, 0.85, 0.87);
const COLOR_SURFACE = rgb(0.965, 0.968, 0.975);
const COLOR_ACCENT = rgb(0.0, 0.44, 0.88);

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safe = sanitizePdfText(text);
  const paragraphs = safe.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  return lines.length > 0 ? lines : ["-"];
}

function formatFormalDateId(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatFormalDayDateId(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatDurationLabel(hours: number): string {
  if (hours >= 24 && hours % 24 === 0) {
    return `${hours / 24} hari`;
  }
  return `${hours} jam`;
}

export async function generateAgreementPdfBuffer(
  input: AgreementPdfInput
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Surat Perjanjian Sewa ${input.bookingCode}`);
  pdfDoc.setAuthor(sanitizePdfText(input.business.name));
  pdfDoc.setSubject(`Perjanjian Sewa Perangkat - ${input.documentNumber}`);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = PAGE_HEIGHT - 44;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < 66) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      cursorY = PAGE_HEIGHT - 48;
    }
  };

  let logoDrawnWidth = 0;
  const logoPath = path.join(process.cwd(), "storage", "logo", "BLACK.png");
  if (fs.existsSync(logoPath)) {
    try {
      const logoBytes = fs.readFileSync(logoPath);
      const logoImage = await pdfDoc.embedPng(logoBytes);
      const scaled = logoImage.scaleToFit(96, 30);
      page.drawImage(logoImage, {
        x: MARGIN_X,
        y: cursorY - scaled.height + 4,
        width: scaled.width,
        height: scaled.height,
      });
      logoDrawnWidth = scaled.width + 10;
    } catch {
      logoDrawnWidth = 0;
    }
  }

  const leftHeaderX = MARGIN_X + logoDrawnWidth;
  page.drawText(sanitizePdfText(input.business.name), {
    x: leftHeaderX,
    y: cursorY - 6,
    size: 13,
    font: fontBold,
    color: COLOR_INK,
  });
  const bizMetaLine = sanitizePdfText(
    `${input.business.address} | WA ${input.business.phone}`
  );
  const bizMetaLines = wrapText(
    bizMetaLine,
    fontRegular,
    7.8,
    250 - logoDrawnWidth
  );
  let leftMetaY = cursorY - 18;
  for (const line of bizMetaLines.slice(0, 2)) {
    page.drawText(line, {
      x: leftHeaderX,
      y: leftMetaY,
      size: 7.8,
      font: fontRegular,
      color: COLOR_MUTED,
    });
    leftMetaY -= 10;
  }

  const titleText = "SURAT PERJANJIAN SEWA";
  const titleWidth = fontBold.widthOfTextAtSize(titleText, 11.5);
  page.drawText(titleText, {
    x: PAGE_WIDTH - MARGIN_X - titleWidth,
    y: cursorY - 6,
    size: 11.5,
    font: fontBold,
    color: COLOR_INK,
  });
  const docNumText = sanitizePdfText(`No. ${input.documentNumber}`);
  const docNumWidth = fontBold.widthOfTextAtSize(docNumText, 8.8);
  page.drawText(docNumText, {
    x: PAGE_WIDTH - MARGIN_X - docNumWidth,
    y: cursorY - 19,
    size: 8.8,
    font: fontBold,
    color: COLOR_ACCENT,
  });
  const dateTopText = sanitizePdfText(formatFormalDateId(input.signedAt));
  const dateTopWidth = fontRegular.widthOfTextAtSize(dateTopText, 8);
  page.drawText(dateTopText, {
    x: PAGE_WIDTH - MARGIN_X - dateTopWidth,
    y: cursorY - 30,
    size: 8,
    font: fontRegular,
    color: COLOR_MUTED,
  });

  cursorY -= 42;
  page.drawLine({
    start: { x: MARGIN_X, y: cursorY },
    end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY },
    thickness: 1.2,
    color: COLOR_INK,
  });
  page.drawLine({
    start: { x: MARGIN_X, y: cursorY - 2.5 },
    end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY - 2.5 },
    thickness: 0.4,
    color: COLOR_BORDER,
  });

  cursorY -= 18;
  const introText = `Pada hari ini, ${formatFormalDayDateId(input.signedAt)}, telah disepakati perjanjian sewa perangkat elektronik untuk transaksi kode ${input.bookingCode} oleh dan antara pihak-pihak berikut:`;
  const introLines = wrapText(introText, fontRegular, 8.8, CONTENT_WIDTH);
  for (const line of introLines) {
    page.drawText(line, {
      x: MARGIN_X,
      y: cursorY,
      size: 8.8,
      font: fontRegular,
      color: COLOR_INK,
    });
    cursorY -= 12.5;
  }

  cursorY -= 6;
  const colGap = 12;
  const colWidth = (CONTENT_WIDTH - colGap) / 2;

  const p1Rows = [
    ["Usaha", input.business.name],
    ["Cabang", input.branch.name],
    ["Telepon", input.branch.phone || input.business.phone],
    ["Alamat", input.branch.address || input.business.address],
  ];
  const p2Rows = [
    ["Nama KTP", input.customer.fullNameKtp],
    ["No. HP", input.customer.phone],
    ["Email", input.customer.email],
    ["Alamat", input.customer.address],
  ];

  const measurePartyBox = (rows: string[][]): number => {
    let h = 24;
    for (const [, val] of rows) {
      const wrapped = wrapText(val, fontRegular, 8.2, colWidth - 68);
      h += Math.max(1, wrapped.length) * 11 + 3;
    }
    return h + 6;
  };

  const partyBoxHeight = Math.max(
    measurePartyBox(p1Rows),
    measurePartyBox(p2Rows)
  );
  ensureSpace(partyBoxHeight + 12);

  const drawPartyBox = (
    x: number,
    heading: string,
    rows: string[][]
  ) => {
    page.drawRectangle({
      x,
      y: cursorY - partyBoxHeight,
      width: colWidth,
      height: partyBoxHeight,
      color: COLOR_SURFACE,
      borderColor: COLOR_BORDER,
      borderWidth: 0.7,
    });
    page.drawText(heading, {
      x: x + 10,
      y: cursorY - 15,
      size: 8.2,
      font: fontBold,
      color: COLOR_INK,
    });
    let rowY = cursorY - 29;
    for (const [label, val] of rows) {
      page.drawText(sanitizePdfText(label), {
        x: x + 10,
        y: rowY,
        size: 7.8,
        font: fontRegular,
        color: COLOR_MUTED,
      });
      const wrapped = wrapText(val, fontRegular, 8.1, colWidth - 68);
      for (const wLine of wrapped) {
        page.drawText(wLine, {
          x: x + 60,
          y: rowY,
          size: 8.1,
          font: fontRegular,
          color: COLOR_INK,
        });
        rowY -= 11;
      }
      rowY -= 3;
    }
  };

  drawPartyBox(MARGIN_X, "PIHAK PERTAMA (PENYEDIA)", p1Rows);
  drawPartyBox(
    MARGIN_X + colWidth + colGap,
    "PIHAK KEDUA (PENYEWA)",
    p2Rows
  );

  cursorY -= partyBoxHeight + 16;

  ensureSpace(90);
  page.drawText("RINCIAN PERANGKAT & JADWAL SEWA", {
    x: MARGIN_X,
    y: cursorY,
    size: 8.6,
    font: fontBold,
    color: COLOR_INK,
  });
  cursorY -= 12;

  const tableHeaderH = 20;
  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - tableHeaderH,
    width: CONTENT_WIDTH,
    height: tableHeaderH,
    color: COLOR_SURFACE,
    borderColor: COLOR_BORDER,
    borderWidth: 0.7,
  });

  const col1X = MARGIN_X + 8;
  const col2X = MARGIN_X + 185;
  const col3X = MARGIN_X + 355;
  const col4RightX = PAGE_WIDTH - MARGIN_X - 8;

  page.drawText("Perangkat", {
    x: col1X,
    y: cursorY - 13,
    size: 7.8,
    font: fontBold,
    color: COLOR_MUTED,
  });
  page.drawText("Kode / Warna / IMEI-SN", {
    x: col2X,
    y: cursorY - 13,
    size: 7.8,
    font: fontBold,
    color: COLOR_MUTED,
  });
  page.drawText("Durasi", {
    x: col3X,
    y: cursorY - 13,
    size: 7.8,
    font: fontBold,
    color: COLOR_MUTED,
  });
  const subHead = "Subtotal";
  page.drawText(subHead, {
    x: col4RightX - fontBold.widthOfTextAtSize(subHead, 7.8),
    y: cursorY - 13,
    size: 7.8,
    font: fontBold,
    color: COLOR_MUTED,
  });

  cursorY -= tableHeaderH;

  for (const item of input.rental.items) {
    const idParts = [item.unitCode, item.color];
    if (item.imei) {
      idParts.push(`IMEI ${item.imei}`);
    } else if (item.serialNumber) {
      idParts.push(`SN ${item.serialNumber}`);
    }
    const nameLines = wrapText(
      `${item.modelName} (${item.storageSpec})`,
      fontBold,
      8.2,
      168
    );
    const idLines = wrapText(idParts.join(" | "), fontRegular, 7.8, 162);
    const rowLines = Math.max(nameLines.length, idLines.length);
    const rowH = rowLines * 11 + 10;

    ensureSpace(rowH + 10);
    page.drawRectangle({
      x: MARGIN_X,
      y: cursorY - rowH,
      width: CONTENT_WIDTH,
      height: rowH,
      borderColor: COLOR_BORDER,
      borderWidth: 0.6,
    });

    let ly = cursorY - 13;
    for (const ln of nameLines) {
      page.drawText(ln, {
        x: col1X,
        y: ly,
        size: 8.2,
        font: fontBold,
        color: COLOR_INK,
      });
      ly -= 11;
    }

    let ry = cursorY - 13;
    for (const ln of idLines) {
      page.drawText(ln, {
        x: col2X,
        y: ry,
        size: 7.8,
        font: fontRegular,
        color: COLOR_MUTED,
      });
      ry -= 11;
    }

    page.drawText(formatDurationLabel(item.quantityHours), {
      x: col3X,
      y: cursorY - 13,
      size: 8.1,
      font: fontRegular,
      color: COLOR_INK,
    });

    const subText = sanitizePdfText(formatRupiah(item.subtotal));
    page.drawText(subText, {
      x: col4RightX - fontBold.widthOfTextAtSize(subText, 8.2),
      y: cursorY - 13,
      size: 8.2,
      font: fontBold,
      color: COLOR_INK,
    });

    cursorY -= rowH;
  }

  const summaryBarH = 24;
  ensureSpace(summaryBarH + 10);
  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - summaryBarH,
    width: CONTENT_WIDTH,
    height: summaryBarH,
    color: COLOR_SURFACE,
    borderColor: COLOR_BORDER,
    borderWidth: 0.7,
  });
  const scheduleText = sanitizePdfText(
    `Jadwal: ${formatDateTimeId(input.rental.startAt)} s/d ${formatDateTimeId(input.rental.endAt)}`
  );
  page.drawText(scheduleText, {
    x: col1X,
    y: cursorY - 15,
    size: 8,
    font: fontRegular,
    color: COLOR_INK,
  });
  const totalLabel = sanitizePdfText(
    `Total Biaya: ${formatRupiah(input.rental.totalAmount)}`
  );
  page.drawText(totalLabel, {
    x: col4RightX - fontBold.widthOfTextAtSize(totalLabel, 8.6),
    y: cursorY - 15,
    size: 8.6,
    font: fontBold,
    color: COLOR_ACCENT,
  });

  cursorY -= summaryBarH + 18;

  ensureSpace(50);
  page.drawText("KETENTUAN PERJANJIAN SEWA", {
    x: MARGIN_X,
    y: cursorY,
    size: 8.6,
    font: fontBold,
    color: COLOR_INK,
  });
  cursorY -= 14;

  input.clauses.forEach((clause, index) => {
    const numPrefix = `${index + 1}.`;
    const lines = wrapText(clause, fontRegular, 8.4, CONTENT_WIDTH - 18);
    const blockH = lines.length * 11.8 + 5;
    ensureSpace(blockH);

    page.drawText(numPrefix, {
      x: MARGIN_X,
      y: cursorY,
      size: 8.4,
      font: fontBold,
      color: COLOR_INK,
    });
    for (const line of lines) {
      page.drawText(line, {
        x: MARGIN_X + 16,
        y: cursorY,
        size: 8.4,
        font: fontRegular,
        color: COLOR_INK,
      });
      cursorY -= 11.8;
    }
    cursorY -= 4;
  });

  cursorY -= 8;
  ensureSpace(140);
  const closingLines = wrapText(
    "Demikian surat perjanjian sewa ini dibuat dan ditandatangani secara sadar dan sah oleh Pihak Kedua sebagai bukti persetujuan atas seluruh ketentuan di atas.",
    fontRegular,
    8.4,
    CONTENT_WIDTH
  );
  for (const line of closingLines) {
    page.drawText(line, {
      x: MARGIN_X,
      y: cursorY,
      size: 8.4,
      font: fontRegular,
      color: COLOR_INK,
    });
    cursorY -= 12;
  }

  cursorY -= 10;
  const cityLabel = input.branch.city || input.business.city || "Indonesia";
  const signPlaceDate = sanitizePdfText(
    `${cityLabel}, ${formatFormalDateId(input.signedAt)}`
  );
  const signDateWidth = fontRegular.widthOfTextAtSize(signPlaceDate, 8.5);
  page.drawText(signPlaceDate, {
    x: PAGE_WIDTH - MARGIN_X - signDateWidth,
    y: cursorY,
    size: 8.5,
    font: fontRegular,
    color: COLOR_INK,
  });

  cursorY -= 18;
  const leftSignX = MARGIN_X;
  const rightSignX = PAGE_WIDTH - MARGIN_X - 205;

  page.drawText("Pihak Pertama (Penyedia),", {
    x: leftSignX,
    y: cursorY,
    size: 8.4,
    font: fontRegular,
    color: COLOR_MUTED,
  });
  page.drawText("Pihak Kedua (Penyewa),", {
    x: rightSignX,
    y: cursorY,
    size: 8.4,
    font: fontRegular,
    color: COLOR_MUTED,
  });

  const sigImage = await pdfDoc.embedPng(input.signaturePngBuffer);
  const sigDims = sigImage.scaleToFit(160, 56);
  page.drawImage(sigImage, {
    x: rightSignX + 4,
    y: cursorY - 64 + (56 - sigDims.height) / 2,
    width: sigDims.width,
    height: sigDims.height,
  });

  page.drawText(sanitizePdfText(input.business.name), {
    x: leftSignX,
    y: cursorY - 40,
    size: 9,
    font: fontBold,
    color: COLOR_INK,
  });
  page.drawText("Tercatat resmi pada sistem digital", {
    x: leftSignX,
    y: cursorY - 52,
    size: 7.5,
    font: fontRegular,
    color: COLOR_MUTED,
  });

  const nameLineY = cursorY - 72;
  page.drawLine({
    start: { x: leftSignX, y: nameLineY + 11 },
    end: { x: leftSignX + 185, y: nameLineY + 11 },
    thickness: 0.6,
    color: COLOR_BORDER,
  });
  page.drawLine({
    start: { x: rightSignX, y: nameLineY + 11 },
    end: { x: rightSignX + 205, y: nameLineY + 11 },
    thickness: 0.6,
    color: COLOR_INK,
  });

  page.drawText(sanitizePdfText(input.branch.name), {
    x: leftSignX,
    y: nameLineY,
    size: 8.5,
    font: fontBold,
    color: COLOR_INK,
  });
  page.drawText(sanitizePdfText(input.signerName), {
    x: rightSignX,
    y: nameLineY,
    size: 8.8,
    font: fontBold,
    color: COLOR_INK,
  });
  page.drawText(sanitizePdfText(`No. HP: ${input.customer.phone}`), {
    x: rightSignX,
    y: nameLineY - 11,
    size: 7.5,
    font: fontRegular,
    color: COLOR_MUTED,
  });

  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  const verifyShort = input.verificationHash.slice(0, 16).toUpperCase();
  const footerLeft = sanitizePdfText(
    `Ditandatangani elektronik oleh ${input.signerName} (${formatDateTimeId(input.signedAt)}) | Verifikasi: ${verifyShort}`
  );

  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 40 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: 40 },
      thickness: 0.5,
      color: COLOR_BORDER,
    });
    p.drawText(footerLeft, {
      x: MARGIN_X,
      y: 28,
      size: 7,
      font: fontRegular,
      color: COLOR_MUTED,
    });
    const pageTag = `Hal ${idx + 1}/${totalPages}`;
    p.drawText(pageTag, {
      x: PAGE_WIDTH - MARGIN_X - fontRegular.widthOfTextAtSize(pageTag, 7),
      y: 28,
      size: 7,
      font: fontRegular,
      color: COLOR_MUTED,
    });
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
