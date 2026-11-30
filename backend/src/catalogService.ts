import crypto from 'crypto';
import { PDFParse } from 'pdf-parse';
import { prisma } from './db';
import { CanonicalTestDef, DIAGNOSTIC_TEST_CATALOG } from './testCatalog';
import { classifyTestEntry } from './testClassifier';

function cryptoRandomId(): string {
  return crypto.randomBytes(4).toString('hex');
}

export interface CatalogCategorySummary {
  name: string;
  count: number;
  subCategories: { name: string; count: number }[];
}

export interface PdfImportResult {
  filename: string;
  totalExtracted: number;
  inserted: number;
  updated: number;
  categoriesCount: number;
  subCategoriesCount: number;
  breakdownByCategory: CatalogCategorySummary[];
  importedTests: CanonicalTestDef[];
}

const KNOWN_SECTION_HEADERS = [
  'HAEMATOLOGY',
  'HEMATOLOGY',
  'BIOCHEMICAL EXAMINATION',
  'BIOCHEMISTRY',
  'CYTO BIOCHEMICAL EXAMINATION',
  'CYTOLOGY EXAMINATION',
  'BACTERIOLOGY',
  'HORMONE',
  'HORMONES',
  'HISTO PATHOLOGY',
  'HISTOPATHOLOGY',
  'PARASITOLOGY',
  'PATHOLOGY REPORT',
  'SEMEN EXAMINATION',
  'SEROLOGY',
  'STOOL EXAMINATION',
  'URINE EXAMINATION',
  'CLINICAL PATHOLOGY',
  'IMMUNOLOGY',
  'BIOCHEMICAL',
  'MICROBIOLOGY',
  'SPECIAL',
  'HEALTH PACKAGES'
];

const HEADER_SET = new Set(KNOWN_SECTION_HEADERS);

class CatalogService {
  private seededTenants = new Set<string>();
  private cachedTestsByTenant = new Map<string, CanonicalTestDef[]>();

  public invalidateCache(tenantId?: string) {
    if (tenantId) {
      this.cachedTestsByTenant.delete(tenantId);
    } else {
      this.cachedTestsByTenant.clear();
    }
  }

  public getMasterCategories(): CatalogCategorySummary[] {
    return this.buildCategorySummary(DIAGNOSTIC_TEST_CATALOG);
  }

  public async ensureSeeded(tenantId: string) {
    if (!tenantId || this.seededTenants.has(tenantId)) return;
    this.seededTenants.add(tenantId);
    try {
      const existing = await prisma.labTestCatalogRecord.findMany({
        where: { tenantId },
        select: { code: true, id: true }
      });
      const existingCodes = new Set(existing.map((r) => r.code.toUpperCase()));
      const prefix = tenantId.slice(0, 8);

      const toInsert = DIAGNOSTIC_TEST_CATALOG.filter(
        (t) => !existingCodes.has(t.code.toUpperCase())
      ).map((t) => {
        const slug = t.code.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        return {
          id: `${prefix}-test-${slug || cryptoRandomId()}`,
          tenantId,
          code: t.code.toUpperCase(),
          name: t.name,
          category: t.category,
          subCategory: t.subCategory,
          aliases: t.aliases,
          price: t.price,
          vial: t.vial,
          tat: t.tat,
          source: 'SEEDED',
          isActive: true
        };
      });

      if (toInsert.length > 0) {
        await prisma.labTestCatalogRecord.createMany({
          data: toInsert,
          skipDuplicates: true
        });
        this.invalidateCache(tenantId);
        console.log(`🧪 Synced ${toInsert.length} categorized tests for Tenant ${prefix}!`);
      }
    } catch (e) {
      this.seededTenants.delete(tenantId);
      console.error('Catalog seed note:', e);
    }
  }

  public async provisionCatalogForTenant(
    tenantId: string,
    options: {
      mode: 'ALL' | 'CATEGORIES' | 'CUSTOM_PDF' | 'EMPTY';
      selectedCategories?: string[];
      pdfBuffer?: Buffer;
      pdfFilename?: string;
    }
  ): Promise<number> {
    if (options.mode === 'EMPTY') {
      return 0;
    }

    if (options.mode === 'CUSTOM_PDF' && options.pdfBuffer) {
      const res = await this.parseAndImportPdf(options.pdfBuffer, options.pdfFilename || 'catalog.pdf', tenantId);
      return res.totalExtracted;
    }

    if (options.mode === 'CATEGORIES' && Array.isArray(options.selectedCategories) && options.selectedCategories.length > 0) {
      const catSet = new Set(options.selectedCategories.map((c) => c.trim().toLowerCase()));
      const prefix = tenantId.slice(0, 8);
      const subset = DIAGNOSTIC_TEST_CATALOG.filter((t) => catSet.has(t.category.toLowerCase())).map((t) => {
        const slug = t.code.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        return {
          id: `${prefix}-test-${slug}`,
          tenantId,
          code: t.code.toUpperCase(),
          name: t.name,
          category: t.category,
          subCategory: t.subCategory,
          aliases: t.aliases,
          price: t.price,
          vial: t.vial,
          tat: t.tat,
          source: 'PROVISIONED',
          isActive: true
        };
      });
      if (subset.length > 0) {
        await prisma.labTestCatalogRecord.createMany({ data: subset, skipDuplicates: true });
      }
      this.seededTenants.add(tenantId);
      this.invalidateCache(tenantId);
      return subset.length;
    }

    await this.ensureSeeded(tenantId);
    const total = await prisma.labTestCatalogRecord.count({ where: { tenantId, isActive: true } });
    return total;
  }

  public async getAllTests(tenantId: string): Promise<CanonicalTestDef[]> {
    if (!tenantId) return [];
    const cached = this.cachedTestsByTenant.get(tenantId);
    if (cached) return cached;

    const rows = await prisma.labTestCatalogRecord.findMany({
      where: { tenantId, isActive: true },
      orderBy: [{ category: 'asc' }, { subCategory: 'asc' }, { name: 'asc' }]
    });

    const mapped = rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      category: r.category,
      subCategory: r.subCategory,
      aliases: r.aliases,
      price: r.price,
      vial: r.vial,
      tat: r.tat
    }));
    this.cachedTestsByTenant.set(tenantId, mapped);
    return mapped;
  }

  public buildCategorySummary(tests: CanonicalTestDef[]): CatalogCategorySummary[] {
    const catMap = new Map<string, Map<string, number>>();
    for (const t of tests) {
      if (!catMap.has(t.category)) {
        catMap.set(t.category, new Map());
      }
      const subMap = catMap.get(t.category)!;
      subMap.set(t.subCategory, (subMap.get(t.subCategory) || 0) + 1);
    }

    return Array.from(catMap.entries()).map(([catName, subMap]) => {
      const subCategories = Array.from(subMap.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      const count = subCategories.reduce((s, x) => s + x.count, 0);
      return { name: catName, count, subCategories };
    });
  }

  public async resolveCanonicalTestsFromDb(tenantId: string, requestedTests: any[]): Promise<CanonicalTestDef[]> {
    if (!Array.isArray(requestedTests) || requestedTests.length === 0) return [];
    const catalog = await this.getAllTests(tenantId);
    const byId = new Map(catalog.map((t) => [t.id, t]));
    const byCode = new Map(catalog.map((t) => [t.code.toUpperCase(), t]));

    const seen = new Set<string>();
    const resolved: CanonicalTestDef[] = [];

    for (const item of requestedTests) {
      if (!item || typeof item !== 'object') continue;
      const idKey = typeof item.id === 'string' ? item.id.trim() : '';
      const codeKey = typeof item.code === 'string' ? item.code.trim().toUpperCase() : '';
      const match = byId.get(idKey) || byCode.get(codeKey);
      if (match && !seen.has(match.id)) {
        seen.add(match.id);
        resolved.push(match);
      }
    }
    return resolved;
  }

  /**
   * Smart Short-Form & Keyword Search Ranking
   * Supports e.g. "hb" -> HB (HAEMOGLOBIN), "lft", "kft", "sugar", "cbc", "tsh", etc.
   */
  public filterAndRankTests(
    tests: CanonicalTestDef[],
    query?: string,
    category?: string,
    subCategory?: string
  ): CanonicalTestDef[] {
    let filtered = tests;
    if (category && category !== 'All') {
      filtered = filtered.filter((t) => t.category === category);
    }
    if (subCategory && subCategory !== 'All') {
      filtered = filtered.filter((t) => t.subCategory === subCategory);
    }

    const q = (query || '').trim().toLowerCase();
    if (!q) return filtered;

    const qAlnum = q.replace(/[^a-z0-9]/g, '');
    const tokens = q.split(/\s+/).filter(Boolean);

    const scored: { test: CanonicalTestDef; score: number }[] = [];

    for (const t of filtered) {
      const codeLower = t.code.toLowerCase();
      const codeAlnum = codeLower.replace(/[^a-z0-9]/g, '');
      const nameLower = t.name.toLowerCase();
      const aliasList = (t.aliases || '')
        .split(',')
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean);
      const subLower = t.subCategory.toLowerCase();
      const catLower = t.category.toLowerCase();

      let score = 0;

      const aliasIdx = aliasList.findIndex((a) => a === q || (qAlnum && a === qAlnum));

      if (codeLower === q || (qAlnum && codeAlnum === qAlnum)) {
        score = 1000;
      } else if (aliasIdx !== -1 && (nameLower.startsWith(q) || aliasIdx <= 1)) {
        score = 940;
      } else if (aliasIdx !== -1) {
        score = 900;
      } else if (codeLower.startsWith(q)) {
        score = 750;
      } else if (aliasList.some((a) => a.startsWith(q))) {
        score = 650;
      } else if (nameLower.startsWith(q)) {
        score = 550;
      } else if (nameLower.split(/[\s(/,-]+/).some((w) => w.startsWith(q))) {
        score = 450;
      } else {
        const haystack = `${codeLower} ${nameLower} ${aliasList.join(' ')} ${subLower} ${catLower}`;
        if (haystack.includes(q)) {
          score = 300;
        } else if (tokens.length > 1 && tokens.every((tok) => haystack.includes(tok))) {
          score = 220;
        }
      }

      if (score > 0) {
        scored.push({ test: t, score });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.test.name.length - b.test.name.length || a.test.name.localeCompare(b.test.name));
    return scored.map((s) => s.test);
  }

  /**
   * Extracts test rows from raw PDF text (supporting single & multi-column test catalogs)
   * and auto-classifies every test into Category + Subcategory + Short-Form Aliases.
   */
  public parseTextLines(rawText: string): Array<{
    code: string;
    name: string;
    category: string;
    subCategory: string;
    vial: string;
    price: number;
    tat: string;
    aliases: string;
  }> {
    const lines = rawText
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    let currentSection = '';
    const extractedMap = new Map<
      string,
      {
        code: string;
        name: string;
        category: string;
        subCategory: string;
        vial: string;
        price: number;
        tat: string;
        aliases: string;
      }
    >();

    const tryDetectSection = (cell: string): string | null => {
      const upper = cell.replace(/[:\-]+/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
      if (HEADER_SET.has(upper)) return upper;
      for (const h of KNOWN_SECTION_HEADERS) {
        if (upper === h) return h;
      }
      return null;
    };

    const tryParseCell = (cell: string) => {
      const trimmed = cell.trim();
      if (!trimmed || trimmed.length < 4) return;
      if (/^code\s+name$/i.test(trimmed) || /^page\s+\d+/i.test(trimmed)) return;

      const sec = tryDetectSection(trimmed);
      if (sec) {
        currentSection = sec;
        return;
      }

      // Check if an inline section header precedes the pair or check trailing tokens
      // Format: <CODE> <NAME> [Optional Price like ₹400 or 400]
      const m = trimmed.match(/^([A-Za-z0-9][A-Za-z0-9.\-/]{0,19})\s+(.+?)(?:\s+(?:Rs\.?|INR|₹)?\s*(\d{2,5}))?$/i);
      if (!m) return;

      const rawCode = m[1].trim().toUpperCase();
      let rawName = m[2].trim();
      let explicitPrice = m[3] ? parseInt(m[3], 10) : undefined;

      // Also detect bare trailing price when separated cleanly
      if (!explicitPrice) {
        const barePriceMatch = rawName.match(/^(.+?)\s+(\d{2,5})$/);
        if (barePriceMatch && !/\((?:1|2|3|4|24|t3|t4|ig|b-?19)/i.test(barePriceMatch[0])) {
          const maybeNum = parseInt(barePriceMatch[2], 10);
          if (maybeNum >= 30 && maybeNum <= 25000 && !/(profile|test|factor|count|panel|hiv|antigen|virus)/i.test(barePriceMatch[2])) {
            rawName = barePriceMatch[1].trim();
            explicitPrice = maybeNum;
          }
        }
      }

      // Filter table headers (e.g. "CODE Name", "CODE NameHAEMATOLOGY", "S.NO TEST") while capturing trailing section hint
      if (rawCode === 'CODE' && /^NAME/i.test(rawName)) {
        const trailing = rawName.replace(/^NAME\s*/i, '').trim();
        const trailingSec = tryDetectSection(trailing);
        if (trailingSec) currentSection = trailingSec;
        return;
      }
      if (/^(S\.?NO|SR\.?|SL\.?)$/i.test(rawCode) && /^(TEST|NAME|CODE|PARTICULAR)/i.test(rawName)) return;
      if (rawName.length < 2 || rawName.length > 140) return;
      if (/^page$/i.test(rawCode)) return;

      // Handle case where name starts with known header after splitting weirdly
      const innerSec = tryDetectSection(rawName);
      if (innerSec) {
        currentSection = innerSec;
      }

      const meta = classifyTestEntry(rawCode, rawName, currentSection, explicitPrice);
      extractedMap.set(rawCode, {
        code: rawCode,
        name: rawName,
        category: meta.category,
        subCategory: meta.subCategory,
        vial: meta.vial,
        price: meta.price,
        tat: meta.tat,
        aliases: meta.aliases
      });
    };

    for (const line of lines) {
      // Split multi-column lines separated by tab or 2+ spaces cleanly
      const cells = line.split(/\t+|\s{2,}/).map((c) => c.trim()).filter(Boolean);
      if (cells.length >= 2) {
        // Check if pairs might be alternating Code | Name columns on same row
        // e.g. ["DLC", "DIFFERENTIAL LEUCOCYTE COUNT", "TYPGM", "Typhi dot IgM"]
        const isPairColumns =
          cells.length >= 2 &&
          cells.length % 2 === 0 &&
          cells.every((c, idx) => idx % 2 !== 0 || /^[A-Za-z0-9][A-Za-z0-9.\-/]{0,19}$/.test(c));

        if (isPairColumns) {
          for (let i = 0; i < cells.length; i += 2) {
            tryParseCell(`${cells[i]} ${cells[i + 1]}`);
          }
        } else {
          for (const cell of cells) {
            tryParseCell(cell);
          }
        }
      } else {
        tryParseCell(line);
      }
    }

    return Array.from(extractedMap.values());
  }

  public async parseAndImportPdf(buffer: Buffer, filename: string, tenantId: string): Promise<PdfImportResult> {
    if (!buffer || buffer.length < 10) {
      throw new Error('Uploaded file is empty or unreadable.');
    }
    const headerSig = buffer.subarray(0, 5).toString('ascii');
    if (headerSig !== '%PDF-') {
      throw new Error('Invalid file format: Please upload a genuine .pdf file.');
    }

    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    let rawText = '';
    try {
      const result = await parser.getText();
      rawText = result.text || '';
    } finally {
      await parser.destroy().catch(() => {});
    }

    if (rawText.trim().length < 20) {
      throw new Error(
        'No readable text found inside this PDF (it may be a flat scanned image). Please upload a searchable PDF with test codes and names.'
      );
    }

    const parsed = this.parseTextLines(rawText);
    if (parsed.length === 0) {
      throw new Error(
        'Could not detect test rows in PDF. Expected format per line/column: <CODE> <TEST NAME> (optional price).'
      );
    }

    const existingRows = await prisma.labTestCatalogRecord.findMany({
      where: { tenantId },
      select: { id: true, code: true, price: true, source: true }
    });
    const existingByCode = new Map(existingRows.map((r) => [r.code.toUpperCase(), r]));
    const prefix = tenantId.slice(0, 8);

    let inserted = 0;
    let updated = 0;

    // Batch inside transaction for reliability & speed against Neon PostgreSQL
    const createPayload: any[] = [];
    const updateOps: any[] = [];

    for (const item of parsed) {
      const codeUpper = item.code.toUpperCase();
      const safeIdSlug = codeUpper.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const existing = existingByCode.get(codeUpper);

      if (!existing) {
        inserted++;
        createPayload.push({
          id: `${prefix}-test-${safeIdSlug || cryptoRandomId()}`,
          tenantId,
          code: codeUpper,
          name: item.name,
          category: item.category,
          subCategory: item.subCategory,
          aliases: item.aliases,
          price: item.price,
          vial: item.vial,
          tat: item.tat,
          source: 'PDF_UPLOAD',
          isActive: true
        });
      } else {
        updated++;
        updateOps.push(
          prisma.labTestCatalogRecord.update({
            where: { id: existing.id },
            data: {
              name: item.name,
              category: item.category,
              subCategory: item.subCategory,
              aliases: item.aliases,
              vial: item.vial,
              source: 'PDF_UPLOAD',
              isActive: true
            }
          })
        );
      }
    }

    if (createPayload.length > 0) {
      await prisma.labTestCatalogRecord.createMany({
        data: createPayload,
        skipDuplicates: true
      });
    }
    if (updateOps.length > 0) {
      // Chunk updates to avoid overwhelming connection pool
      for (let i = 0; i < updateOps.length; i += 25) {
        await Promise.all(updateOps.slice(i, i + 25));
      }
    }

    this.invalidateCache(tenantId);
    const allTests = await this.getAllTests(tenantId);
    const importedTests = parsed.map((p) => {
      const found = allTests.find((t) => t.code.toUpperCase() === p.code.toUpperCase());
      return (
        found || {
          id: `${prefix}-test-${p.code.toLowerCase()}`,
          code: p.code,
          name: p.name,
          category: p.category,
          subCategory: p.subCategory,
          aliases: p.aliases,
          price: p.price,
          vial: p.vial,
          tat: p.tat
        }
      );
    });

    const breakdownByCategory = this.buildCategorySummary(importedTests);
    const subCategoriesCount = breakdownByCategory.reduce((s, c) => s + c.subCategories.length, 0);

    return {
      filename,
      totalExtracted: parsed.length,
      inserted,
      updated,
      categoriesCount: breakdownByCategory.length,
      subCategoriesCount,
      breakdownByCategory,
      importedTests
    };
  }

  public async upsertCustomTest(
    input: {
      code: string;
      name: string;
      category?: string;
      subCategory?: string;
      aliases?: string;
      price?: number;
      vial?: string;
      tat?: string;
    },
    tenantId: string
  ): Promise<CanonicalTestDef> {
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    const classified = classifyTestEntry(code, name, input.category, input.price);

    const safeIdSlug = code.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const prefix = tenantId.slice(0, 8);
    const mergedAliases = Array.from(
      new Set([
        ...classified.aliases.split(','),
        ...(input.aliases || '').split(',').map((s) => s.trim().toLowerCase())
      ].filter(Boolean))
    ).join(',');

    const record = await prisma.labTestCatalogRecord.upsert({
      where: { tenantId_code: { tenantId, code } },
      create: {
        id: `${prefix}-test-${safeIdSlug || cryptoRandomId()}`,
        tenantId,
        code,
        name,
        category: input.category?.trim() || classified.category,
        subCategory: input.subCategory?.trim() || classified.subCategory,
        aliases: mergedAliases,
        price: input.price && input.price > 0 ? input.price : classified.price,
        vial: input.vial?.trim() || classified.vial,
        tat: input.tat?.trim() || classified.tat,
        source: 'ADMIN_CUSTOM',
        isActive: true
      },
      update: {
        name,
        category: input.category?.trim() || classified.category,
        subCategory: input.subCategory?.trim() || classified.subCategory,
        aliases: mergedAliases,
        price: input.price && input.price > 0 ? input.price : classified.price,
        vial: input.vial?.trim() || classified.vial,
        tat: input.tat?.trim() || classified.tat,
        isActive: true
      }
    });

    this.invalidateCache(tenantId);
    return {
      id: record.id,
      code: record.code,
      name: record.name,
      category: record.category,
      subCategory: record.subCategory,
      aliases: record.aliases,
      price: record.price,
      vial: record.vial,
      tat: record.tat
    };
  }

  public async updateTestById(
    id: string,
    tenantId: string,
    updates: {
      name?: string;
      category?: string;
      subCategory?: string;
      aliases?: string;
      price?: number;
      vial?: string;
    }
  ): Promise<CanonicalTestDef | null> {
    const existing = await prisma.labTestCatalogRecord.findFirst({ where: { id, tenantId } });
    if (!existing) return null;

    const record = await prisma.labTestCatalogRecord.update({
      where: { id: existing.id },
      data: {
        ...(updates.name ? { name: updates.name } : {}),
        ...(updates.category ? { category: updates.category } : {}),
        ...(updates.subCategory ? { subCategory: updates.subCategory } : {}),
        ...(updates.aliases !== undefined ? { aliases: updates.aliases } : {}),
        ...(updates.price !== undefined ? { price: updates.price } : {}),
        ...(updates.vial ? { vial: updates.vial } : {})
      }
    });

    this.invalidateCache(tenantId);
    return {
      id: record.id,
      code: record.code,
      name: record.name,
      category: record.category,
      subCategory: record.subCategory,
      aliases: record.aliases,
      price: record.price,
      vial: record.vial,
      tat: record.tat
    };
  }
}

export const catalogService = new CatalogService();
