"use client";

import Link from "next/link";
import type { SurahMeta } from "@/types/quran";

interface DirectAyahMatchBannerProps {
  filteredSurahs: SurahMeta[];
  ayahNumber: number | null;
  buildHref: (surahNumber: number, ayahNumber: number) => string;
  subtitlePrefix?: string;
}

export function DirectAyahMatchBanner({
  filteredSurahs,
  ayahNumber,
  buildHref,
  subtitlePrefix = "Open page directly at Verse",
}: DirectAyahMatchBannerProps) {
  if (ayahNumber === null || filteredSurahs.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {filteredSurahs.slice(0, 3).map((m) => {
        const isValidAyah = ayahNumber >= 1 && ayahNumber <= m.numberOfAyahs;
        return isValidAyah ? (
          <Link
            key={`ayah_jump_${m.number}_${ayahNumber}`}
            href={buildHref(m.number, ayahNumber)}
            className="block rounded-2xl border border-[#d6cbaf] hover:border-[#c5a059] bg-white shadow-[0_6px_20px_rgba(20,50,30,0.06)] hover:shadow-[0_8px_24px_rgba(20,50,30,0.1)] overflow-hidden transition-all active:scale-[0.99] group"
          >
            {/* Top Header Strip */}
            <div className="bg-[#143323] px-3.5 sm:px-4 py-2 flex items-center justify-between gap-2 border-b border-[#c5a059]/25">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[#e6c885] shrink-0" />
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-50 truncate">
                  Direct Ayah Match
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-[#f3dca2] text-[10px] font-bold tracking-wide shrink-0">
                  {m.number}:{ayahNumber}
                </span>
              </div>
              <span
                className="font-quran text-base sm:text-lg text-[#f3dca2] whitespace-nowrap leading-none shrink-0"
                dir="rtl"
              >
                {m.arabicName}
              </span>
            </div>

            {/* Main Card Body */}
            <div className="p-3 sm:p-4 bg-gradient-to-r from-white via-[#fdfcf9] to-[#fbf8ee]/70 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#fbf8ee] border border-[#c5a059]/80 group-hover:bg-[#f5eed6] flex flex-col items-center justify-center shrink-0 shadow-xs transition-colors">
                  <span className="text-[8px] font-extrabold uppercase tracking-wider text-[#996515] leading-none">
                    Ayah
                  </span>
                  <span className="text-sm sm:text-base font-extrabold text-[#143323] leading-tight mt-0.5">
                    {ayahNumber}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm sm:text-base text-[#112a1d] group-hover:text-emerald-950 truncate">
                      Surah {m.name} — Ayah {ayahNumber}
                    </span>
                  </div>
                  <span className="block text-[11px] sm:text-xs text-[#527060] truncate mt-0.5">
                    {subtitlePrefix} {m.number}:{ayahNumber}
                  </span>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#143323] group-hover:bg-emerald-800 text-white text-xs font-semibold shrink-0 shadow-sm transition-all">
                <span>Open Ayah {ayahNumber}</span>
                <svg
                  className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </span>
            </div>
          </Link>
        ) : (
          <div
            key={`ayah_invalid_${m.number}_${ayahNumber}`}
            className="bg-[#fdf8ed] border border-[#e2c68d] rounded-xl px-4 py-3 text-xs sm:text-sm text-[#785118] flex items-center justify-between gap-2 shadow-xs"
          >
            <span>
              <strong>Surah {m.name}</strong> has <strong>{m.numberOfAyahs} Ayahs</strong> (Ayah {ayahNumber} does not exist in this Surah).
            </span>
          </div>
        );
      })}
    </div>
  );
}
