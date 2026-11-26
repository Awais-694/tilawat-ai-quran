import { SURAHS_META, loadSurah } from "@/lib/quran/data";
import { normalizeArabic } from "@/lib/quran/normalize";
import type { SurahMeta } from "@/types/quran";

export function normalizeEnglishSearch(str: string): string {
  return str
    .toLowerCase()
    .replace(/\b(surah|surath|surat|sura|soorah|sorah|suarh)\b/gi, "")
    .replace(/^(al|an|ar|as|ash|at|az|ad|adh|aj|akh|al-|an-|ar-|as-|ash-|at-|az-|ad-)\s*/i, "")
    .replace(/h\b/g, "")
    .replace(/[^a-z0-9]/g, "")
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/ii/g, "i")
    .replace(/uu/g, "u")
    .replace(/yaseen/g, "yasin");
}

function normalizeDigits(str: string): string {
  return str
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

export function parseSurahAndAyahQuery(rawQuery: string): {
  surahQuery: string;
  ayahNumber: number | null;
} {
  const trimmed = normalizeDigits(rawQuery).trim();
  if (!trimmed) return { surahQuery: "", ayahNumber: null };

  // 1. Check "36:33" or "36/33" or "36-33"
  const colonMatch = trimmed.match(/^(\d{1,3})\s*[:/-]\s*(\d{1,3})$/);
  if (colonMatch) {
    return {
      surahQuery: colonMatch[1],
      ayahNumber: parseInt(colonMatch[2], 10),
    };
  }

  // 2. Check explicit "ayat/ayah/verse/آية [no/number/#] N" anywhere in the string
  const explicitAyahMatch = trimmed.match(
    /(?:\b(?:ayat|ayah|aayat|aya|verse|ayat\s*no\.?|ayah\s*no\.?|ayat\s*number|ayah\s*number|no\.?|number|#)|(?:آية|آيت|اية|ايات|آيات)\s*(?:رقم|نمبر)?)\s*(?:no\.?|number|#|:|-)?\s*(\d{1,3})\b/i
  );
  if (explicitAyahMatch) {
    const ayahNum = parseInt(explicitAyahMatch[1], 10);
    const cleanedSurah = trimmed
      .replace(explicitAyahMatch[0], " ")
      .replace(/\b(surah|surath|surat|sura|soorah|sorah|suarh|ayat|ayah|aayat|aya|verse|no|number)\b/gi, " ")
      .replace(/(?:سورة|سوره|آية|آيت|اية|رقم|نمبر)/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (cleanedSurah) {
      return {
        surahQuery: cleanedSurah,
        ayahNumber: ayahNum,
      };
    }
  }

  // 3. Check "<surah name or number> <ayah number>" at the end
  const cleanedTokens = trimmed
    .replace(/\b(surah|surath|surat|sura|soorah|sorah|suarh|ayat|ayah|aayat|aya|verse|no\.?|number|#)\b/gi, " ")
    .replace(/(?:سورة|سوره|آية|آيت|اية|رقم|نمبر)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const trailingNumMatch = cleanedTokens.match(/^(.+?)\s+(\d{1,3})$/);
  if (trailingNumMatch) {
    const surahPart = trailingNumMatch[1].trim();
    const ayahNum = parseInt(trailingNumMatch[2], 10);
    if (surahPart && ayahNum > 0) {
      return {
        surahQuery: surahPart,
        ayahNumber: ayahNum,
      };
    }
  }

  return { surahQuery: cleanedTokens || trimmed, ayahNumber: null };
}

export function filterSurahsByQuery(query: string): {
  filteredSurahs: SurahMeta[];
  ayahNumber: number | null;
} {
  const { surahQuery, ayahNumber } = parseSurahAndAyahQuery(query);
  const q = surahQuery.trim().toLowerCase();
  if (!q) return { filteredSurahs: SURAHS_META, ayahNumber };

  const isNum = /^\d+$/.test(q);
  const normQ = normalizeArabic(q);
  const normSearch = normalizeEnglishSearch(q);

  const filteredSurahs = SURAHS_META.filter((m) => {
    if (isNum) {
      if (m.number === parseInt(q, 10) || String(m.number).startsWith(q)) {
        return true;
      }
    }

    const cleanName = m.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const cleanQ = q.replace(/[^a-z0-9]/g, "");
    const normName = normalizeEnglishSearch(m.name);

    return (
      m.name.toLowerCase().includes(q) ||
      (cleanQ && cleanName.includes(cleanQ)) ||
      (normSearch && normName.includes(normSearch)) ||
      m.translation.toLowerCase().includes(q) ||
      (normQ && normalizeArabic(m.arabicName).includes(normQ))
    );
  });

  return { filteredSurahs, ayahNumber };
}

/**
 * Resolve the 1-based page index inside a 16-line / Tajweed Surah PDF for a given Ayah number.
 */
export async function getSurahAyahRelativePage(
  surahNumber: number,
  ayahNumber: number
): Promise<number | null> {
  const loaded = await loadSurah(surahNumber);
  if (!loaded || loaded.pages.length === 0) return null;
  const ayah = loaded.ayahs.find((a) => a.n === ayahNumber);
  if (!ayah) return null;
  const startPage = loaded.pages[0];
  return Math.max(1, ayah.page - startPage + 1);
}
