export interface LabCatalogTest {
  id: string;
  code: string;
  name: string;
  category: string;
  subCategory: string;
  aliases: string;
  price: number;
  vial: string;
  tat: string;
}

export interface CategorySummaryItem {
  name: string;
  count: number;
  subCategories: { name: string; count: number }[];
}

export function getCategoryIcon(category: string): string {
  const c = category.toLowerCase();
  if (c.includes('hematology') || c.includes('haematology')) return '🩸';
  if (c.includes('biochemistry')) return '🧪';
  if (c.includes('hormone') || c.includes('endocrinol')) return '🦋';
  if (c.includes('serology') || c.includes('immunology')) return '🦠';
  if (c.includes('clinical')) return '🔬';
  if (c.includes('microbiology')) return '🧫';
  if (c.includes('histopath') || c.includes('cytology')) return '🔎';
  if (c.includes('package')) return '📦';
  return '📋';
}

/**
 * Ranks tests cleanly so short codes/aliases like "hb", "cbc", "lft", "kft",
 * "sugar", "tsh", "uric" appear immediately at the top of search results.
 */
export function rankCatalogTests(
  tests: LabCatalogTest[],
  query: string,
  category = 'All',
  subCategory = 'All'
): LabCatalogTest[] {
  let list = tests;
  if (category && category !== 'All') {
    list = list.filter((t) => t.category === category);
  }
  if (subCategory && subCategory !== 'All') {
    list = list.filter((t) => t.subCategory === subCategory);
  }

  const q = (query || '').trim().toLowerCase();
  if (!q) return list;

  const qAlnum = q.replace(/[^a-z0-9]/g, '');
  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: { test: LabCatalogTest; score: number }[] = [];

  for (const t of list) {
    const codeLower = (t.code || '').toLowerCase();
    const codeAlnum = codeLower.replace(/[^a-z0-9]/g, '');
    const nameLower = (t.name || '').toLowerCase();
    const aliasList = (t.aliases || '')
      .split(',')
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean);
    const subLower = (t.subCategory || '').toLowerCase();
    const catLower = (t.category || '').toLowerCase();

    let score = 0;
    const aliasIdx = aliasList.findIndex((a) => a === q || (qAlnum && a === qAlnum));

    if (codeLower === q || (qAlnum && codeAlnum === qAlnum)) {
      score = 1000;
    } else if (aliasIdx !== -1 && (nameLower.startsWith(q) || aliasIdx <= 1)) {
      score = 940;
    } else if (aliasIdx !== -1) {
      score = 900;
    } else if (codeLower.startsWith(q) || (qAlnum && codeAlnum.startsWith(qAlnum))) {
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
