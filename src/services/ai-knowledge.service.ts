import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiKnowledgeDocs } from "@/db/schema";
import {
  extractMarkdownTitle,
  slugifyKnowledgeTitle,
} from "@/lib/ai-failover";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

export interface KnowledgeDocView {
  id: number;
  slug: string;
  title: string;
  contentMd: string;
  version: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

function serializeDoc(
  row: typeof aiKnowledgeDocs.$inferSelect
): KnowledgeDocView {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    contentMd: row.contentMd,
    version: row.version,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function resolveUniqueSlug(baseSlug: string): Promise<string> {
  const existing = await db
    .select({ slug: aiKnowledgeDocs.slug })
    .from(aiKnowledgeDocs);
  const taken = new Set(existing.map((row) => row.slug));
  if (!taken.has(baseSlug)) {
    return baseSlug;
  }

  for (let suffix = 2; suffix <= 999; suffix += 1) {
    const candidate = `${baseSlug.slice(0, 110)}-${suffix}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  throw new Error("Gagal membuat slug unik untuk dokumen knowledge.");
}

export async function listKnowledgeDocs(): Promise<KnowledgeDocView[]> {
  const rows = await db
    .select()
    .from(aiKnowledgeDocs)
    .orderBy(desc(aiKnowledgeDocs.isActive), asc(aiKnowledgeDocs.id));

  return rows.map(serializeDoc);
}

export async function createKnowledgeDoc(input: {
  title: string;
  slug?: string | null;
  contentMd: string;
  isActive?: boolean;
}): Promise<KnowledgeDocView> {
  const title = assertNonEmpty(input.title, "Judul dokumen");
  const contentMd = assertNonEmpty(input.contentMd, "Isi dokumen Markdown");
  const rawSlug =
    input.slug && input.slug.trim().length > 0
      ? slugifyKnowledgeTitle(input.slug)
      : slugifyKnowledgeTitle(title);
  const slug = await resolveUniqueSlug(rawSlug);
  const now = new Date();

  const [inserted] = await db
    .insert(aiKnowledgeDocs)
    .values({
      slug,
      title,
      contentMd,
      version: 1,
      isActive: input.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    })
    .$returningId();

  const [row] = await db
    .select()
    .from(aiKnowledgeDocs)
    .where(eq(aiKnowledgeDocs.id, inserted.id))
    .limit(1);

  if (!row) {
    throw new Error("Dokumen knowledge gagal dimuat setelah dibuat.");
  }
  return serializeDoc(row);
}

export async function updateKnowledgeDoc(input: {
  id: number;
  title: string;
  contentMd: string;
  isActive: boolean;
}): Promise<KnowledgeDocView> {
  const id = assertPositiveInt(input.id, "ID dokumen");
  const title = assertNonEmpty(input.title, "Judul dokumen");
  const contentMd = assertNonEmpty(input.contentMd, "Isi dokumen Markdown");

  const [existing] = await db
    .select({ id: aiKnowledgeDocs.id })
    .from(aiKnowledgeDocs)
    .where(eq(aiKnowledgeDocs.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Dokumen knowledge tidak ditemukan.");
  }

  await db
    .update(aiKnowledgeDocs)
    .set({
      title,
      contentMd,
      isActive: input.isActive,
      version: sql`${aiKnowledgeDocs.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(aiKnowledgeDocs.id, id));

  const [updated] = await db
    .select()
    .from(aiKnowledgeDocs)
    .where(eq(aiKnowledgeDocs.id, id))
    .limit(1);

  if (!updated) {
    throw new Error("Dokumen knowledge gagal dimuat setelah diperbarui.");
  }
  return serializeDoc(updated);
}

export async function deleteKnowledgeDoc(id: number): Promise<void> {
  const docId = assertPositiveInt(id, "ID dokumen");
  const [existing] = await db
    .select({ id: aiKnowledgeDocs.id })
    .from(aiKnowledgeDocs)
    .where(eq(aiKnowledgeDocs.id, docId))
    .limit(1);

  if (!existing) {
    throw new Error("Dokumen knowledge tidak ditemukan.");
  }

  await db.delete(aiKnowledgeDocs).where(eq(aiKnowledgeDocs.id, docId));
}

export async function importMarkdownKnowledge(input: {
  filename: string;
  contentMd: string;
  replaceDocId?: number | null;
}): Promise<KnowledgeDocView> {
  const filename = assertNonEmpty(input.filename, "Nama file .md");
  const contentMd = assertNonEmpty(input.contentMd, "Isi file Markdown");

  if (!filename.toLowerCase().endsWith(".md")) {
    throw new Error("Hanya file berformat .md (Markdown) yang diizinkan.");
  }

  const title = extractMarkdownTitle(contentMd, filename);

  if (input.replaceDocId) {
    return updateKnowledgeDoc({
      id: input.replaceDocId,
      title,
      contentMd,
      isActive: true,
    });
  }

  return createKnowledgeDoc({
    title,
    slug: slugifyKnowledgeTitle(filename),
    contentMd,
    isActive: true,
  });
}

export async function exportKnowledgeMarkdown(
  idOrAll: string
): Promise<{ filename: string; contentMd: string }> {
  if (idOrAll === "all") {
    const activeDocs = await db
      .select()
      .from(aiKnowledgeDocs)
      .where(eq(aiKnowledgeDocs.isActive, true))
      .orderBy(asc(aiKnowledgeDocs.id));

    if (activeDocs.length === 0) {
      throw new Error("Belum ada dokumen knowledge aktif untuk diekspor.");
    }

    const combined = activeDocs
      .map(
        (doc) =>
          `# ${doc.title}\n\n${doc.contentMd.trim()}`
      )
      .join("\n\n---\n\n");

    return {
      filename: "rentalplus-knowledge-all.md",
      contentMd: `${combined}\n`,
    };
  }

  const docId = assertPositiveInt(idOrAll, "ID dokumen");
  const [doc] = await db
    .select()
    .from(aiKnowledgeDocs)
    .where(eq(aiKnowledgeDocs.id, docId))
    .limit(1);

  if (!doc) {
    throw new Error("Dokumen knowledge tidak ditemukan.");
  }

  return {
    filename: `${doc.slug}.md`,
    contentMd: `${doc.contentMd.trim()}\n`,
  };
}
