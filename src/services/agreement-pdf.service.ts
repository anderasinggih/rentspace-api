import "server-only";
import fs from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { sanitizePdfText } from "@/lib/agreement";
import { resolveBrandSourcePath } from "@/lib/brand-assets";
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
  firstParty: {
    name: string;
    role: string | null;
    signaturePngBuffer: Buffer | null;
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
const MARGIN_X = 50;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const COLOR_BLACK = rgb(0, 0, 0);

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
  pdfDoc.setSubject(`Surat Perjanjian Sewa - ${input.documentNumber}`);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = PAGE_HEIGHT - 36;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < 62) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      cursorY = PAGE_HEIGHT - 46;
    }
  };

  const drawCenteredText = (
    text: string,
    y: number,
    size: number,
    font: PDFFont
  ) => {
    const safe = sanitizePdfText(text);
    const w = font.widthOfTextAtSize(safe, size);
    page.drawText(safe, {
      x: (PAGE_WIDTH - w) / 2,
      y,
      size,
      font,
      color: COLOR_BLACK,
    });
  };

  let drewLogo = false;
  const logoPath = resolveBrandSourcePath("BLACK");
  if (logoPath && fs.existsSync(logoPath)) {
    try {
      const logoBytes = fs.readFileSync(logoPath);
      const logoImage = await pdfDoc.embedPng(logoBytes);
      const logoBoxSize = 156;
      const drawX = (PAGE_WIDTH - logoBoxSize) / 2;
      const drawY = cursorY - 94;
      page.drawImage(logoImage, {
        x: drawX,
        y: drawY,
        width: logoBoxSize,
        height: logoBoxSize,
      });
      drewLogo = true;
      cursorY -= 38;
    } catch {
      drewLogo = false;
    }
  }

  if (!drewLogo) {
    drawCenteredText(input.business.name.toUpperCase(), cursorY - 12, 16, fontBold);
    cursorY -= 24;
  }

  const headerSub = `${input.business.address} | WhatsApp: ${input.business.phone}`;
  const headerSubLines = wrapText(headerSub, fontRegular, 8.5, CONTENT_WIDTH - 20);
  for (const line of headerSubLines.slice(0, 2)) {
    drawCenteredText(line, cursorY, 8.5, fontRegular);
    cursorY -= 11;
  }

  cursorY -= 2;
  page.drawLine({
    start: { x: MARGIN_X, y: cursorY },
    end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY },
    thickness: 1.4,
    color: COLOR_BLACK,
  });
  page.drawLine({
    start: { x: MARGIN_X, y: cursorY - 2.6 },
    end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY - 2.6 },
    thickness: 0.5,
    color: COLOR_BLACK,
  });

  cursorY -= 22;
  drawCenteredText("SURAT PERJANJIAN SEWA", cursorY, 12, fontBold);
  cursorY -= 14;
  drawCenteredText(
    `Nomor: ${input.documentNumber}  |  Kode Booking: ${input.bookingCode}`,
    cursorY,
    8.8,
    fontRegular
  );

  cursorY -= 20;
  const introLines = wrapText(
    `Pada hari ini, ${formatFormalDayDateId(input.signedAt)}, yang bertanda tangan di bawah ini:`,
    fontRegular,
    9,
    CONTENT_WIDTH
  );
  for (const line of introLines) {
    page.drawText(line, {
      x: MARGIN_X,
      y: cursorY,
      size: 9,
      font: fontRegular,
      color: COLOR_BLACK,
    });
    cursorY -= 13;
  }

  cursorY -= 4;
  const drawPartyRows = (
    heading: string,
    rows: Array<[string, string]>
  ) => {
    ensureSpace(64);
    page.drawText(sanitizePdfText(heading), {
      x: MARGIN_X,
      y: cursorY,
      size: 9,
      font: fontBold,
      color: COLOR_BLACK,
    });
    cursorY -= 13;

    for (const [label, value] of rows) {
      const wrapped = wrapText(value, fontRegular, 8.8, CONTENT_WIDTH - 96);
      ensureSpace(wrapped.length * 12 + 4);
      page.drawText(sanitizePdfText(label), {
        x: MARGIN_X + 12,
        y: cursorY,
        size: 8.8,
        font: fontRegular,
        color: COLOR_BLACK,
      });
      page.drawText(":", {
        x: MARGIN_X + 86,
        y: cursorY,
        size: 8.8,
        font: fontRegular,
        color: COLOR_BLACK,
      });
      for (const line of wrapped) {
        page.drawText(line, {
          x: MARGIN_X + 94,
          y: cursorY,
          size: 8.8,
          font: fontRegular,
          color: COLOR_BLACK,
        });
        cursorY -= 12;
      }
    }
    cursorY -= 6;
  };

  const firstPartyDetail = input.firstParty.role
    ? `${input.firstParty.name} (${input.firstParty.role})`
    : input.firstParty.name;
  drawPartyRows("I. PIHAK PERTAMA (Penyedia Sewa)", [
    ["Nama", firstPartyDetail],
    ["Usaha / Cabang", `${input.business.name} - ${input.branch.name}`],
    ["Alamat / WA", `${input.branch.address || input.business.address} | ${input.branch.phone || input.business.phone}`],
  ]);

  drawPartyRows("II. PIHAK KEDUA (Penyewa)", [
    ["Nama (KTP)", input.customer.fullNameKtp],
    ["No. HP / Email", `${input.customer.phone} | ${input.customer.email}`],
    ["Alamat", input.customer.address],
  ]);

  ensureSpace(78);
  page.drawText("OBJEK & JADWAL SEWA", {
    x: MARGIN_X,
    y: cursorY,
    size: 9,
    font: fontBold,
    color: COLOR_BLACK,
  });
  cursorY -= 10;

  const col1X = MARGIN_X + 8;
  const col2X = MARGIN_X + 188;
  const col3X = MARGIN_X + 362;
  const col4RightX = PAGE_WIDTH - MARGIN_X - 8;

  const tableHeaderH = 20;
  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - tableHeaderH,
    width: CONTENT_WIDTH,
    height: tableHeaderH,
    borderColor: COLOR_BLACK,
    borderWidth: 0.8,
  });
  page.drawText("Perangkat", {
    x: col1X,
    y: cursorY - 13,
    size: 8.4,
    font: fontBold,
    color: COLOR_BLACK,
  });
  page.drawText("Kode / Warna / IMEI-SN", {
    x: col2X,
    y: cursorY - 13,
    size: 8.4,
    font: fontBold,
    color: COLOR_BLACK,
  });
  page.drawText("Durasi", {
    x: col3X,
    y: cursorY - 13,
    size: 8.4,
    font: fontBold,
    color: COLOR_BLACK,
  });
  const biayaLabel = "Biaya";
  page.drawText(biayaLabel, {
    x: col4RightX - fontBold.widthOfTextAtSize(biayaLabel, 8.4),
    y: cursorY - 13,
    size: 8.4,
    font: fontBold,
    color: COLOR_BLACK,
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
      8.5,
      172
    );
    const idLines = wrapText(idParts.join(" | "), fontRegular, 8.2, 166);
    const rowH = Math.max(nameLines.length, idLines.length) * 11.5 + 10;

    ensureSpace(rowH + 10);
    page.drawRectangle({
      x: MARGIN_X,
      y: cursorY - rowH,
      width: CONTENT_WIDTH,
      height: rowH,
      borderColor: COLOR_BLACK,
      borderWidth: 0.6,
    });

    let ly = cursorY - 13;
    for (const ln of nameLines) {
      page.drawText(ln, {
        x: col1X,
        y: ly,
        size: 8.5,
        font: fontBold,
        color: COLOR_BLACK,
      });
      ly -= 11.5;
    }

    let ry = cursorY - 13;
    for (const ln of idLines) {
      page.drawText(ln, {
        x: col2X,
        y: ry,
        size: 8.2,
        font: fontRegular,
        color: COLOR_BLACK,
      });
      ry -= 11.5;
    }

    page.drawText(formatDurationLabel(item.quantityHours), {
      x: col3X,
      y: cursorY - 13,
      size: 8.4,
      font: fontRegular,
      color: COLOR_BLACK,
    });

    const subText = sanitizePdfText(formatRupiah(item.subtotal));
    page.drawText(subText, {
      x: col4RightX - fontBold.widthOfTextAtSize(subText, 8.5),
      y: cursorY - 13,
      size: 8.5,
      font: fontBold,
      color: COLOR_BLACK,
    });

    cursorY -= rowH;
  }

  const summaryH = 22;
  ensureSpace(summaryH + 10);
  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - summaryH,
    width: CONTENT_WIDTH,
    height: summaryH,
    borderColor: COLOR_BLACK,
    borderWidth: 0.8,
  });
  page.drawText(
    sanitizePdfText(
      `Jadwal: ${formatDateTimeId(input.rental.startAt)} s/d ${formatDateTimeId(input.rental.endAt)}`
    ),
    {
      x: col1X,
      y: cursorY - 14,
      size: 8.4,
      font: fontRegular,
      color: COLOR_BLACK,
    }
  );
  const totalText = sanitizePdfText(
    `Total: ${formatRupiah(input.rental.totalAmount)}`
  );
  page.drawText(totalText, {
    x: col4RightX - fontBold.widthOfTextAtSize(totalText, 8.8),
    y: cursorY - 14,
    size: 8.8,
    font: fontBold,
    color: COLOR_BLACK,
  });

  cursorY -= summaryH + 18;

  ensureSpace(46);
  page.drawText("KETENTUAN PERJANJIAN", {
    x: MARGIN_X,
    y: cursorY,
    size: 9,
    font: fontBold,
    color: COLOR_BLACK,
  });
  cursorY -= 13;

  input.clauses.forEach((clause, index) => {
    const lines = wrapText(clause, fontRegular, 8.7, CONTENT_WIDTH - 18);
    const blockH = lines.length * 12 + 4;
    ensureSpace(blockH);

    page.drawText(`${index + 1}.`, {
      x: MARGIN_X,
      y: cursorY,
      size: 8.7,
      font: fontBold,
      color: COLOR_BLACK,
    });
    for (const line of lines) {
      page.drawText(line, {
        x: MARGIN_X + 16,
        y: cursorY,
        size: 8.7,
        font: fontRegular,
        color: COLOR_BLACK,
      });
      cursorY -= 12;
    }
    cursorY -= 3;
  });

  cursorY -= 8;
  ensureSpace(145);
  const closingLines = wrapText(
    "Demikian perjanjian sewa ini dibuat dan ditandatangani secara sadar oleh kedua belah pihak untuk dipatuhi sebagaimana mestinya.",
    fontRegular,
    8.7,
    CONTENT_WIDTH
  );
  for (const line of closingLines) {
    page.drawText(line, {
      x: MARGIN_X,
      y: cursorY,
      size: 8.7,
      font: fontRegular,
      color: COLOR_BLACK,
    });
    cursorY -= 12;
  }

  cursorY -= 10;
  const cityLabel = input.branch.city || input.business.city || "Indonesia";
  const signDateText = sanitizePdfText(
    `${cityLabel}, ${formatFormalDateId(input.signedAt)}`
  );
  page.drawText(signDateText, {
    x: PAGE_WIDTH - MARGIN_X - fontRegular.widthOfTextAtSize(signDateText, 8.8),
    y: cursorY,
    size: 8.8,
    font: fontRegular,
    color: COLOR_BLACK,
  });

  cursorY -= 18;
  const leftSignX = MARGIN_X;
  const rightSignX = PAGE_WIDTH - MARGIN_X - 200;

  page.drawText("Pihak Pertama,", {
    x: leftSignX,
    y: cursorY,
    size: 8.8,
    font: fontRegular,
    color: COLOR_BLACK,
  });
  page.drawText("Pihak Kedua (Penyewa),", {
    x: rightSignX,
    y: cursorY,
    size: 8.8,
    font: fontRegular,
    color: COLOR_BLACK,
  });

  if (input.firstParty.signaturePngBuffer) {
    try {
      const fpSig = await pdfDoc.embedPng(input.firstParty.signaturePngBuffer);
      const fpDims = fpSig.scaleToFit(155, 54);
      page.drawImage(fpSig, {
        x: leftSignX + 4,
        y: cursorY - 62 + (54 - fpDims.height) / 2,
        width: fpDims.width,
        height: fpDims.height,
      });
    } catch {
      page.drawText(sanitizePdfText(input.business.name), {
        x: leftSignX,
        y: cursorY - 38,
        size: 9,
        font: fontBold,
        color: COLOR_BLACK,
      });
    }
  }

  const custSig = await pdfDoc.embedPng(input.signaturePngBuffer);
  const custDims = custSig.scaleToFit(155, 54);
  page.drawImage(custSig, {
    x: rightSignX + 4,
    y: cursorY - 62 + (54 - custDims.height) / 2,
    width: custDims.width,
    height: custDims.height,
  });

  const nameLineY = cursorY - 70;
  page.drawLine({
    start: { x: leftSignX, y: nameLineY + 11 },
    end: { x: leftSignX + 190, y: nameLineY + 11 },
    thickness: 0.7,
    color: COLOR_BLACK,
  });
  page.drawLine({
    start: { x: rightSignX, y: nameLineY + 11 },
    end: { x: rightSignX + 200, y: nameLineY + 11 },
    thickness: 0.7,
    color: COLOR_BLACK,
  });

  page.drawText(sanitizePdfText(input.firstParty.name), {
    x: leftSignX,
    y: nameLineY,
    size: 9,
    font: fontBold,
    color: COLOR_BLACK,
  });
  page.drawText(
    sanitizePdfText(input.firstParty.role || input.business.name),
    {
      x: leftSignX,
      y: nameLineY - 11,
      size: 7.8,
      font: fontRegular,
      color: COLOR_BLACK,
    }
  );

  page.drawText(sanitizePdfText(input.signerName), {
    x: rightSignX,
    y: nameLineY,
    size: 9,
    font: fontBold,
    color: COLOR_BLACK,
  });
  page.drawText(sanitizePdfText(`No. HP: ${input.customer.phone}`), {
    x: rightSignX,
    y: nameLineY - 11,
    size: 7.8,
    font: fontRegular,
    color: COLOR_BLACK,
  });

  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  const verifyShort = input.verificationHash.slice(0, 16).toUpperCase();
  const footerLeft = sanitizePdfText(
    `Ditandatangani elektronik pada ${formatDateTimeId(input.signedAt)} | Kode Verifikasi: ${verifyShort}`
  );

  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 38 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: 38 },
      thickness: 0.6,
      color: COLOR_BLACK,
    });
    p.drawText(footerLeft, {
      x: MARGIN_X,
      y: 26,
      size: 7.4,
      font: fontRegular,
      color: COLOR_BLACK,
    });
    const pageTag = `Hal ${idx + 1}/${totalPages}`;
    p.drawText(pageTag, {
      x: PAGE_WIDTH - MARGIN_X - fontRegular.widthOfTextAtSize(pageTag, 7.4),
      y: 26,
      size: 7.4,
      font: fontRegular,
      color: COLOR_BLACK,
    });
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
