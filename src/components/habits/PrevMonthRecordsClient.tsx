'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface HabitItem {
  id: string;
  title: string;
  checks: Record<number, boolean>;
}

interface SavedMonthRecord {
  key: string;
  year: number;
  month: number; // 0..11
  daysInMonth: number;
  habits: HabitItem[];
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const TARGET_PCT = 70;

export function PrevMonthRecordsClient() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [records, setRecords] = useState<SavedMonthRecord[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [filterMode, setFilterMode] = useState<'all' | 'achieved' | 'missed'>('all');

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined') return;

    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    const byMonth = new Map<string, SavedMonthRecord>();

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;

        const match = key.match(/^tilawat_habit_tracker_v(4|3)_(\d{4})_(\d{1,2})$/);
        if (!match) continue;

        const version = Number(match[1]);
        const year = Number(match[2]);
        const month = Number(match[3]);
        if (isNaN(year) || isNaN(month) || month < 0 || month > 11) continue;

        // Only include strictly past months (before current real-world month)
        if (year > curYear || (year === curYear && month >= curMonth)) continue;

        const idKey = `${year}_${month}`;
        const existing = byMonth.get(idKey);
        if (existing && version === 3) continue; // prefer v4 over v3

        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.habits)) continue;

        const daysInMonth = new Date(year, month + 1, 0).getDate();
        byMonth.set(idKey, {
          key: idKey,
          year,
          month,
          daysInMonth,
          habits: parsed.habits,
        });
      }
    } catch (e) {
      console.error('Failed to read previous month records:', e);
    }

    const sorted = Array.from(byMonth.values()).sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return b.month - a.month;
    });

    setRecords(sorted);
    setSelectedIdx(0);
  }, []);

  const currentRecord = records[selectedIdx] ?? null;

  const stats = useMemo(() => {
    if (!currentRecord) {
      return {
        items: [] as Array<{ id: string; title: string; doneDays: number; pct: number; achieved: boolean }>,
        achievedCount: 0,
        missedCount: 0,
        overallPct: 0,
      };
    }

    let totalDone = 0;
    const items = currentRecord.habits.map((h) => {
      let doneDays = 0;
      for (let d = 1; d <= currentRecord.daysInMonth; d++) {
        if (h.checks && h.checks[d]) doneDays++;
      }
      totalDone += doneDays;
      const pct = Math.round((doneDays / currentRecord.daysInMonth) * 100);
      return {
        id: h.id,
        title: h.title,
        doneDays,
        pct,
        achieved: pct >= TARGET_PCT,
      };
    });

    const achievedCount = items.filter((it) => it.achieved).length;
    const missedCount = items.length - achievedCount;
    const totalPossible = items.length * currentRecord.daysInMonth;
    const overallPct = totalPossible > 0 ? Math.round((totalDone / totalPossible) * 100) : 0;

    return { items, achievedCount, missedCount, overallPct };
  }, [currentRecord]);

  const filteredItems = useMemo(() => {
    if (filterMode === 'achieved') return stats.items.filter((i) => i.achieved);
    if (filterMode === 'missed') return stats.items.filter((i) => !i.achieved);
    return stats.items;
  }, [stats.items, filterMode]);

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/habits');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-20 px-2 sm:px-4 pt-1 sm:pt-3">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-[#ede7d8] pb-3 px-1">
        <button
          onClick={handleBack}
          className="inline-flex items-center justify-center px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold tracking-wide text-[#193d2b] bg-white hover:bg-[#efe9d8] active:bg-[#e4dcce] border border-[#d6cbaf] shadow-xs active:scale-95 transition-all cursor-pointer min-w-[76px]"
        >
          Back
        </button>

        <div className="text-center">
          <h1 className="text-lg sm:text-2xl font-bold text-[#143323] tracking-tight">
            Previous Month Records
          </h1>
          <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full mt-0.5">
            Read-Only Archive
          </span>
        </div>

        <Link
          href="/habits"
          className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold tracking-wide text-[#193d2b] bg-white hover:bg-[#efe9d8] border border-[#d6cbaf] shadow-xs active:scale-95 transition-all cursor-pointer"
        >
          Habits
        </Link>
      </div>

      {!mounted ? (
        <div className="p-10 text-center text-sm text-[#527060] bg-white rounded-2xl border border-[#ded5c0]">
          Loading archived records...
        </div>
      ) : records.length === 0 ? (
        <div className="bg-white border border-[#ded5c0] rounded-3xl p-8 sm:p-10 text-center space-y-3 shadow-xs">
          <h2 className="text-base sm:text-lg font-bold text-[#143323]">
            No Previous Month Records Yet
          </h2>
          <p className="text-xs sm:text-sm text-[#527060] max-w-md mx-auto leading-relaxed">
            Once the current month concludes, your complete monthly habit performance and 70% goal summaries will appear here in a read-only archive.
          </p>
          <div className="pt-2">
            <Link
              href="/habits"
              className="inline-block px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold tracking-wide shadow-xs transition-all"
            >
              Back to Habit Tracker
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Month Selector Bar */}
          <div className="bg-white border border-[#ded5c0] rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#527060]">
                Saved Month
              </div>
              <div className="text-base sm:text-lg font-extrabold text-[#112a1d]">
                {MONTH_NAMES[currentRecord.month]} {currentRecord.year}
              </div>
            </div>

            {records.length > 1 && (
              <select
                value={selectedIdx}
                onChange={(e) => setSelectedIdx(Number(e.target.value))}
                className="px-3 py-2 rounded-xl border border-[#d6cbaf] bg-[#faf8f3] text-xs sm:text-sm font-bold text-[#143323] focus:outline-none focus:border-emerald-600 cursor-pointer"
              >
                {records.map((r, idx) => (
                  <option key={r.key} value={idx}>
                    {MONTH_NAMES[r.month]} {r.year}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="bg-white border border-[#ded5c0] rounded-2xl p-3 text-center shadow-2xs">
              <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#527060]">
                Overall
              </div>
              <div className="text-lg sm:text-2xl font-extrabold text-[#143323] mt-0.5">
                {stats.overallPct}%
              </div>
              <div className="text-[10px] text-[#8e8574]">
                {stats.items.length} Habits
              </div>
            </div>

            <div className="bg-emerald-50/70 border border-emerald-300 rounded-2xl p-3 text-center shadow-2xs">
              <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-emerald-800">
                70%+ Met
              </div>
              <div className="text-lg sm:text-2xl font-extrabold text-emerald-700 mt-0.5">
                {stats.achievedCount}
              </div>
              <div className="text-[10px] text-emerald-800/80">
                Completed
              </div>
            </div>

            <div className="bg-amber-50/70 border border-amber-300 rounded-2xl p-3 text-center shadow-2xs">
              <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-amber-800">
                Below 70%
              </div>
              <div className="text-lg sm:text-2xl font-extrabold text-amber-700 mt-0.5">
                {stats.missedCount}
              </div>
              <div className="text-[10px] text-amber-800/80">
                Needs Focus
              </div>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 bg-[#faf8f3] p-1 rounded-xl border border-[#ded5c0]">
            {[
              { id: 'all' as const, label: `All (${stats.items.length})` },
              { id: 'achieved' as const, label: `70%+ Met (${stats.achievedCount})` },
              { id: 'missed' as const, label: `Below 70% (${stats.missedCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-[#527060] hover:text-[#143323]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Read-Only Habits Percentage List */}
          <div className="space-y-2.5">
            {filteredItems.map((item, idx) => (
              <div
                key={item.id}
                style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
                className={`animate-habit-enter rounded-2xl border p-3.5 sm:p-4 bg-white shadow-2xs hover:shadow-sm hover:-translate-y-[1px] transition-all duration-300 space-y-2.5 ${
                  item.achieved ? 'border-emerald-300/90 border-l-4 border-l-emerald-700' : 'border-[#ded5c0]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm sm:text-base text-[#112a1d] truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-[#527060] mt-0.5">
                      {item.doneDays} of {currentRecord.daysInMonth} days completed
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                        item.achieved
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-amber-50 text-amber-800 border-amber-300'
                      }`}
                    >
                      {item.achieved ? '70%+ Goal Met' : 'Below 70%'}
                    </span>
                    <span
                      className={`text-sm sm:text-base font-extrabold min-w-[42px] text-right ${
                        item.achieved ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {item.pct}%
                    </span>
                  </div>
                </div>

                {/* Progress Bar with 70% marker */}
                <div className="relative w-full h-2.5 bg-[#ede5d1] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      item.achieved ? 'bg-emerald-600' : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, item.pct)}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#143323]/40"
                    style={{ left: '70%' }}
                    title="70% Target"
                  />
                </div>
              </div>
            ))}

            {filteredItems.length === 0 && (
              <div className="p-6 text-center text-xs text-[#527060] bg-white rounded-2xl border border-[#ded5c0]">
                No habits found in this category.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
