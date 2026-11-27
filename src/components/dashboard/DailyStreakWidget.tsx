"use client";

import Link from "next/link";
import { type DayStreakItem } from "@/lib/quran/streak";

interface DailyStreakWidgetProps {
  streak: number;
  longestStreak: number;
  days: DayStreakItem[];
}

export function DailyStreakWidget({
  streak,
  longestStreak,
  days,
}: DailyStreakWidgetProps) {
  return (
    <Link
      href="/streak"
      className="animate-habit-enter block group relative overflow-hidden rounded-3xl bg-gradient-to-br from-white via-[#fdfcf8] to-[#f4efe1]/70 border border-[#dfd5be] hover:border-[#c5a059] p-4 sm:p-5 transition-all duration-300 shadow-xs hover:shadow-md cursor-pointer"
      title="View weekly streak details"
    >
      <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-emerald-500/5 blur-2xl pointer-events-none" />

      {/* Top Header: Flame Badge, Streak Number, and Weekly Report Button */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {/* Circular Glowing Blue Flame Badge */}
          <div className="relative flex items-center justify-center shrink-0">
            <div className="absolute -inset-1.5 rounded-full bg-gradient-to-tr from-blue-500/35 via-sky-400/25 to-blue-600/30 blur-[8px] group-hover:blur-[11px] transition-all opacity-90 animate-pulse" />
            <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full p-[2px] bg-gradient-to-b from-sky-400 via-blue-500 to-indigo-600 shadow-[0_3px_12px_rgba(2,132,199,0.25)] group-hover:scale-105 transition-transform duration-300">
              <div className="w-full h-full rounded-full bg-white flex items-center justify-center overflow-hidden p-1.5 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.9)]">
                <img
                  src="/icons/streak-flame.png?v=2"
                  alt="Daily Streak Flame"
                  className="w-full h-full object-contain drop-shadow-[0_2px_6px_rgba(2,132,199,0.3)] transition-transform duration-300 group-hover:scale-110"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#112a1d] tracking-tight leading-none">
                {streak}
              </span>
              <span className="font-display text-sm sm:text-base font-bold text-[#25523b] tracking-tight leading-none">
                {streak === 1 ? "Day Streak" : "Days Streak"}
              </span>
            </div>
            <div className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] text-[#527060] font-medium bg-white/90 border border-[#e5dec9] px-2.5 py-0.5 rounded-full whitespace-nowrap">
              <span>Best:</span>
              <span className="font-bold text-[#112a1d]">{longestStreak} {longestStreak === 1 ? "day" : "days"}</span>
            </div>
          </div>
        </div>

        {/* Right: Weekly Report Button */}
        <div className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-semibold tracking-wide text-white bg-gradient-to-r from-emerald-800 to-teal-800 group-hover:from-emerald-900 group-hover:to-teal-900 shadow-sm group-hover:shadow-md active:scale-95 transition-all duration-200 shrink-0 whitespace-nowrap">
          <svg className="w-3.5 h-3.5 text-emerald-200" fill="none" stroke="currentColor" strokeWidth="2.3" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
          </svg>
          <span>Weekly Report</span>
          <svg className="w-3 h-3 text-emerald-200 group-hover:translate-x-0.5 transition-transform duration-200" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
          </svg>
        </div>
      </div>

      {/* 7-Day Modern Pill Strip */}
      <div className="mt-4 pt-3.5 border-t border-[#e8e0cc]">
        <div className="grid grid-cols-7 gap-1.5">
          {days.map((item, idx) => (
            <div
              key={item.date}
              style={{ animationDelay: `${idx * 35}ms` }}
              className={`animate-habit-enter py-2 px-1 rounded-2xl border flex flex-col items-center justify-between text-center transition-all duration-200 ${
                item.isToday
                  ? "bg-emerald-50/90 border-emerald-500/60 ring-1 ring-emerald-300/60 shadow-2xs"
                  : item.hasRecited
                  ? "bg-white/90 border-[#e5dec9]"
                  : "bg-[#faf8f2]/70 border-[#ede7d8]"
              }`}
            >
              <span
                className={`text-[10px] sm:text-[11px] font-bold mb-1.5 select-none ${
                  item.isToday ? "text-emerald-900" : "text-[#527060]"
                }`}
              >
                {item.dayLabel}
              </span>

              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center">
                {item.hasRecited ? (
                  <div className="animate-check-pop w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-emerald-600 to-emerald-700 text-white flex items-center justify-center shadow-xs">
                    <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                ) : item.isToday ? (
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-amber-500 bg-amber-50 flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  </div>
                ) : item.isPast ? (
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#efe9da] border border-[#dcd2bc] flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#b5a98c]" />
                  </div>
                ) : (
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-[#e5ded0] bg-white/60" />
                )}
              </div>

              <span
                className={`text-[9px] font-bold uppercase tracking-wider mt-1.5 select-none ${
                  item.isToday ? "text-emerald-800" : "text-transparent"
                }`}
              >
                {item.isToday ? "Today" : "·"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Link>
  );
}
