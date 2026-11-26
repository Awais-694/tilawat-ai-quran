import type { Metadata } from "next";
import { getSurahMeta, loadSurah } from "@/lib/quran/data";
import { ReadClient } from "@/components/read/ReadClient";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ surahId: string }>;
}): Promise<Metadata> {
  const { surahId } = await params;
  const meta = getSurahMeta(Number(surahId));
  if (!meta) return { title: "Read Quran — Tilawat AI" };
  return {
    title: `Read Surah ${meta.name} (${meta.arabicName}) — 16-Line Mushaf | Tilawat AI`,
    description: `Read Surah ${meta.name} in the authentic 16-line Taj Company Mushaf format with audio playback.`,
  };
}

export default async function ReadSurahPage({
  params,
  searchParams,
}: {
  params: Promise<{ surahId: string }>;
  searchParams?: Promise<{ page?: string; ayah?: string }>;
}) {
  const { surahId } = await params;
  const sp = searchParams ? await searchParams : undefined;
  const pageParam = sp?.page ? parseInt(sp.page, 10) : undefined;
  const ayahParam = sp?.ayah ? parseInt(sp.ayah, 10) : undefined;
  let initialPage = pageParam && !isNaN(pageParam) && pageParam > 0 ? pageParam : undefined;

  const meta = getSurahMeta(Number(surahId));
  if (!meta) {
    return <p className="text-center py-12 text-rose-700 font-semibold">Surah not found.</p>;
  }
  const initialSurah = await loadSurah(meta.number);

  if (!initialPage && ayahParam && !isNaN(ayahParam) && ayahParam > 0 && initialSurah?.pages.length) {
    const targetAyah = initialSurah.ayahs.find((a) => a.n === ayahParam);
    if (targetAyah) {
      initialPage = Math.max(1, targetAyah.page - initialSurah.pages[0] + 1);
    }
  }
  return (
    <ReadClient
      key={meta.number}
      surahNumber={meta.number}
      initialSurah={initialSurah}
      initialPage={initialPage}
    />
  );
}
