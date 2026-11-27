'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';

interface HabitItem {
  id: string;
  title: string;
  checks: Record<number, boolean>; // dayNum (1..31) -> boolean
}

interface HabitTemplate {
  id: string;
  title: string;
}

interface MonthlyData {
  habits: HabitItem[];
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DEFAULT_HABITS: string[] = [
  'Fajr Prayer on time',
  'Quran Recitation (15 mins)',
  'Morning & Evening Azkar',
  'Dhuhr, Asr, Maghrib, Isha',
  'Tarjama / Tafseer Study',
  'Dua & Istighfar (100x)',
  'Physical Exercise / Walk',
  'Sleep before 11:00 PM',
];

const QUICK_HABIT_SUGGESTIONS = [
  'Surah Al-Mulk before sleep',
  'Tahajjud / Night Prayer',
  'Daily Sadaqah / Charity',
  'Ayat-ul-Kursi after Salah',
  'Durood Sharif (100x)',
  'Drink 8 glasses of water',
];

const MASTER_HABITS_KEY = 'tilawat_habit_tracker_master_list_v4';

const INITIAL_DEFAULT_HABITS: HabitItem[] = DEFAULT_HABITS.map((title, i) => ({
  id: 'def_' + i,
  title,
  checks: {},
}));

function getSavedMasterTemplates(): HabitTemplate[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawMaster = localStorage.getItem(MASTER_HABITS_KEY);
    if (rawMaster) {
      const parsed = JSON.parse(rawMaster);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('tilawat_habit_tracker_v4_') || key.startsWith('tilawat_habit_tracker_v3_'))) {
        const rawMonth = localStorage.getItem(key);
        if (rawMonth) {
          const parsedMonth = JSON.parse(rawMonth);
          if (parsedMonth && Array.isArray(parsedMonth.habits) && parsedMonth.habits.length > 0) {
            return parsedMonth.habits.map((h: HabitItem) => ({ id: h.id, title: h.title }));
          }
        }
      }
    }
  } catch {}
  return null;
}

function saveMasterTemplates(habitsList: HabitItem[]) {
  if (typeof window === 'undefined') return;
  try {
    const templates: HabitTemplate[] = habitsList.map((h) => ({
      id: h.id,
      title: h.title,
    }));
    localStorage.setItem(MASTER_HABITS_KEY, JSON.stringify(templates));
  } catch {}
}

export default function HabitTracker() {
  const [mounted, setMounted] = useState(false);
  const [today, setToday] = useState(() => new Date());
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth()); // 0-11
  const [habits, setHabits] = useState<HabitItem[]>(INITIAL_DEFAULT_HABITS);
  const [newHabitTitle, setNewHabitTitle] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [expandedHabits, setExpandedHabits] = useState<Record<string, boolean>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const gridContainerRef = useRef<HTMLDivElement>(null);

  // Check if viewing current real-world month
  const isCurrentMonth = today.getFullYear() === selectedYear && today.getMonth() === selectedMonth;
  const currentDayNum = today.getDate();

  // Number of days in selected month (28, 29, 30, or 31)
  const daysInMonth = useMemo(() => {
    return new Date(selectedYear, selectedMonth + 1, 0).getDate();
  }, [selectedYear, selectedMonth]);

  // Array of day details: [ { day: 1, weekday: 'M' }, ... ]
  const daysArray = useMemo(() => {
    return Array.from({ length: daysInMonth }, (_, i) => {
      const d = i + 1;
      const dateObj = new Date(selectedYear, selectedMonth, d);
      const weekday = dateObj.toLocaleDateString('en-US', { weekday: 'narrow' });
      return { day: d, weekday };
    });
  }, [daysInMonth, selectedYear, selectedMonth]);

  const storageKey = `tilawat_habit_tracker_v4_${selectedYear}_${selectedMonth}`;
  const legacyStorageKey = `tilawat_habit_tracker_v3_${selectedYear}_${selectedMonth}`;

  // Load from localStorage on month/year change while preserving user's custom habits
  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem(storageKey) || localStorage.getItem(legacyStorageKey);
      const masterTemplates = getSavedMasterTemplates();

      if (saved) {
        const parsed: MonthlyData = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.habits) && parsed.habits.length > 0) {
          const loadedHabits = [...parsed.habits];
          if (masterTemplates) {
            const existingTitles = new Set(loadedHabits.map((h) => h.title.toLowerCase()));
            for (const tpl of masterTemplates) {
              if (!existingTitles.has(tpl.title.toLowerCase())) {
                loadedHabits.push({ id: tpl.id, title: tpl.title, checks: {} });
              }
            }
          }
          setHabits(loadedHabits);
          saveMasterTemplates(loadedHabits);
          return;
        }
      }

      if (masterTemplates && masterTemplates.length > 0) {
        const carriedHabits: HabitItem[] = masterTemplates.map((tpl) => ({
          id: tpl.id,
          title: tpl.title,
          checks: {},
        }));
        setHabits(carriedHabits);
        localStorage.setItem(storageKey, JSON.stringify({ habits: carriedHabits }));
      } else {
        setHabits(INITIAL_DEFAULT_HABITS);
        saveMasterTemplates(INITIAL_DEFAULT_HABITS);
      }
    } catch {
      setHabits(INITIAL_DEFAULT_HABITS);
    }
  }, [storageKey, legacyStorageKey]);

  // Real-time 12:00 AM Midnight Timer: advances active day without ever deleting user's habits
  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0, 0, 1
    );
    const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
    const timerId = setTimeout(() => {
      const freshNow = new Date();
      setToday(freshNow);
      setSelectedYear(freshNow.getFullYear());
      setSelectedMonth(freshNow.getMonth());
    }, msUntilMidnight);

    return () => clearTimeout(timerId);
  }, [today]);

  // Save to localStorage helper (also updates master habit templates so added habits are never lost)
  const saveData = (newHabits: HabitItem[]) => {
    try {
      const data: MonthlyData = {
        habits: newHabits,
      };
      localStorage.setItem(storageKey, JSON.stringify(data));
      saveMasterTemplates(newHabits);
    } catch (e) {
      console.error('Failed to save habit tracker data:', e);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  };

  // Toggle check for a specific habit and day
  const handleToggleCell = (habitId: string, day: number) => {
    setHabits((prev) => {
      const updated = prev.map((h) => {
        if (h.id !== habitId) return h;
        const currentVal = Boolean(h.checks[day]);
        const newChecks = { ...h.checks, [day]: !currentVal };
        return { ...h, checks: newChecks };
      });
      saveData(updated);
      return updated;
    });
  };

  // Add new habit
  const handleAddHabit = (e?: React.FormEvent, customTitle?: string) => {
    if (e) e.preventDefault();
    const titleToAdd = (customTitle || newHabitTitle).trim();
    if (!titleToAdd) return;

    const newHabit: HabitItem = {
      id: 'h_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      title: titleToAdd,
      checks: {},
    };
    const updated = [...habits, newHabit];
    setHabits(updated);
    saveData(updated);
    setExpandedHabits((prev) => ({ ...prev, [newHabit.id]: true }));
    setNewHabitTitle('');
    setShowAddModal(false);
    showToast('Habit added & saved');
  };

  // Delete habit immediately on click
  const handleDeleteHabit = (habitId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = habits.filter((h) => h.id !== habitId);
    setHabits(updated);
    saveData(updated);
    showToast('Habit removed');
  };

  // Auto jump to today in horizontal grid
  const handleJumpToToday = () => {
    if (!gridContainerRef.current) return;
    const dayWidth = 46;
    const scrollTarget = Math.max(0, (currentDayNum - 3) * dayWidth);
    gridContainerRef.current.scrollTo({
      left: scrollTarget,
      behavior: 'smooth',
    });
  };

  // Navigation handlers
  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  // Helper to get habits for any (year, month) for Today & Last 7 Days stats
  const getHabitsForMonth = (y: number, m: number): HabitItem[] => {
    if (y === selectedYear && m === selectedMonth) {
      return habits;
    }
    if (mounted && typeof window !== 'undefined') {
      try {
        const raw =
          localStorage.getItem(`tilawat_habit_tracker_v4_${y}_${m}`) ||
          localStorage.getItem(`tilawat_habit_tracker_v3_${y}_${m}`);
        if (raw) {
          const parsed: MonthlyData = JSON.parse(raw);
          if (parsed.habits && parsed.habits.length > 0) {
            return parsed.habits;
          }
        }
      } catch {}
    }
    return habits;
  };

  // Calculate Today's Performance
  const todayHabits = getHabitsForMonth(today.getFullYear(), today.getMonth());
  const todayTotalCount = todayHabits.length;
  const todayCompletedCount = todayHabits.filter((h) => Boolean(h.checks[currentDayNum])).length;
  const todayPercentage =
    todayTotalCount > 0 ? Math.round((todayCompletedCount / todayTotalCount) * 100) : 0;

  // Calculate Last 7 Days (Weekly Performance Breakdown)
  const last7Days = useMemo(() => {
    const list: Array<{
      date: string;
      dayLabel: string;
      dayNum: number;
      percentage: number;
      completed: number;
      total: number;
      isToday: boolean;
      hasData: boolean;
    }> = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const y = d.getFullYear();
      const m = d.getMonth();
      const dayNum = d.getDate();
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
      const isToday = i === 0;

      const dayHabits =
        y === selectedYear && m === selectedMonth ? habits : getHabitsForMonth(y, m);
      const total = dayHabits.length;
      const completed = dayHabits.filter((h) => Boolean(h.checks[dayNum])).length;
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

      list.push({
        date: iso,
        dayLabel,
        dayNum,
        percentage: pct,
        completed,
        total,
        isToday,
        hasData: isToday ? total > 0 : completed > 0,
      });
    }

    return list;
  }, [habits, selectedYear, selectedMonth, today, mounted]);

  // Calculate monthly stats
  const totalPossibleChecks = habits.length * daysInMonth;
  const totalCompletedChecks = useMemo(() => {
    let count = 0;
    habits.forEach((h) => {
      daysArray.forEach(({ day }) => {
        if (h.checks[day]) count++;
      });
    });
    return count;
  }, [habits, daysArray]);

  const monthProgressPct =
    totalPossibleChecks > 0
      ? Math.round((totalCompletedChecks / totalPossibleChecks) * 100)
      : 0;

  return (
    <section className="w-full space-y-5 select-none font-sans text-[#112a1d]">
      {/* Toast notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#143323] text-emerald-100 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 border border-emerald-500/40">
          {toastMessage}
        </div>
      )}

      {/* PERFORMANCE PERCENTAGE SECTION */}
      <div className="animate-habit-enter bg-white border border-[#ded5c0] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#ede7d8] pb-3">
          <div>
            <h2 className="font-bold text-sm sm:text-base text-[#112a1d] tracking-tight">
              Daily &amp; Weekly Performance
            </h2>
            <p className="text-[11px] text-[#527060] mt-0.5">
              Consistency overview for today and the past 7 days
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-[11px] font-bold px-3 py-1 rounded-full border transition-colors ${
              todayPercentage === 100
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : todayPercentage >= 70
                ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200'
                : todayPercentage > 0
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-[#f6f2e8] text-[#527060] border-[#e5dec9]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                todayPercentage >= 70
                  ? 'bg-emerald-600'
                  : todayPercentage > 0
                  ? 'bg-amber-500 animate-pulse'
                  : 'bg-[#8e8574]'
              }`}
            />
            {todayPercentage === 100
              ? 'Completed'
              : todayPercentage >= 70
              ? 'On Track'
              : todayPercentage > 0
              ? 'In Progress'
              : 'Not Started'}
          </span>
        </div>

        {/* Today's Performance Hero Strip with Circular Ring */}
        <div className="bg-gradient-to-br from-[#faf8f3] to-[#f4efe2]/60 border border-[#e5dec9] rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="text-[11px] font-bold text-[#527060] uppercase tracking-wider">
              Today&apos;s Completion
            </div>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="text-3xl sm:text-4xl font-extrabold text-[#112a1d] tracking-tight leading-none">
                {todayPercentage}%
              </span>
              <span className="text-xs text-[#527060] font-semibold">
                {todayCompletedCount} of {todayTotalCount} habits
              </span>
            </div>
            <div className="w-full bg-[#e8e0cc] h-2 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-emerald-700 to-emerald-500 h-full rounded-full transition-all duration-700 ease-out"
                style={{ width: `${Math.max(todayPercentage, 0)}%` }}
              />
            </div>
          </div>

          {/* Crisp Circular Progress Ring */}
          <div className="relative w-14 h-14 sm:w-16 sm:h-16 shrink-0 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 56 56">
              <circle
                cx="28"
                cy="28"
                r="23"
                fill="none"
                stroke="#e8e0cc"
                strokeWidth="5"
              />
              <circle
                cx="28"
                cy="28"
                r="23"
                fill="none"
                stroke="#047857"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 23}
                strokeDashoffset={
                  2 * Math.PI * 23 * (1 - Math.min(100, Math.max(0, todayPercentage)) / 100)
                }
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <span className="absolute text-[11px] font-extrabold text-[#143323]">
              {todayCompletedCount}/{todayTotalCount}
            </span>
          </div>
        </div>

        {/* 7-Day Day-by-Day Performance Chart */}
        <div className="pt-1">
          <div className="flex items-center justify-between mb-2 px-0.5">
            <span className="text-[11px] font-bold text-[#527060] uppercase tracking-wider">
              Last 7 Days
            </span>
            <span className="text-[10px] font-semibold text-[#8e8574]">
              Target: 70%+
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {last7Days.map((d, idx) => (
              <div
                key={d.date}
                style={{ animationDelay: `${idx * 40}ms` }}
                className={`animate-habit-enter py-2 px-1 rounded-2xl border flex flex-col items-center justify-between transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-xs ${
                  d.isToday
                    ? 'bg-emerald-50/90 border-emerald-500/70 ring-1 ring-emerald-300/70 shadow-2xs'
                    : d.hasData
                    ? 'bg-[#faf8f3] border-[#e5dec9]'
                    : 'bg-[#fcfaf5] border-[#ede7d8]'
                }`}
              >
                <div className="leading-tight">
                  <span className={`block text-[11px] font-bold ${d.isToday ? 'text-emerald-950' : 'text-[#143323]'}`}>
                    {d.dayLabel}
                  </span>
                  <span className="block text-[9px] text-[#8e8574] font-semibold mt-0.5">
                    {d.dayNum}
                  </span>
                </div>

                {/* Taller Sleek Vertical Bar */}
                <div className="relative w-3 sm:w-3.5 bg-[#ebe3d0] h-12 rounded-full overflow-hidden flex flex-col justify-end my-2">
                  <div
                    className={`w-full rounded-full transition-all duration-700 ease-out ${
                      d.percentage >= 70
                        ? 'bg-gradient-to-t from-emerald-800 to-emerald-500'
                        : d.isToday && d.percentage > 0
                        ? 'bg-gradient-to-t from-emerald-700 to-emerald-500'
                        : d.percentage > 0
                        ? 'bg-gradient-to-t from-amber-600 to-amber-400'
                        : 'bg-transparent'
                    }`}
                    style={{ height: `${d.percentage > 0 ? Math.max(d.percentage, 10) : 0}%` }}
                  />
                </div>

                <span
                  className={`text-[10px] font-extrabold leading-none ${
                    d.isToday
                      ? 'text-emerald-900'
                      : d.hasData
                      ? 'text-[#112a1d]'
                      : 'text-neutral-400'
                  }`}
                >
                  {d.hasData ? `${d.percentage}%` : '–'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ================= MAIN HABIT TRACKER CARD ================= */}
      <div className="bg-white border border-[#ded5c0] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm space-y-5">
        
        {/* Header Bar: Title, Month Selector & Actions */}
        <div className="space-y-3.5 border-b border-[#ede7d8] pb-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#112a1d] tracking-tight">
                  Habit Tracker
                </h2>
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                  {habits.length} Habits
                </span>
              </div>
              <p className="text-xs text-[#527060] mt-0.5">
                Track your daily consistency across {daysInMonth} days of {MONTH_NAMES[selectedMonth]}.
              </p>
            </div>

            {isCurrentMonth && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-200 text-[11px] font-bold whitespace-nowrap shrink-0">
                Day {currentDayNum}
              </span>
            )}
          </div>

          {/* Month Switcher & Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            {/* Month Navigator */}
            <div className="flex items-center justify-between sm:inline-flex bg-[#faf8f3] border border-[#ded5c0] rounded-xl p-1 shadow-2xs">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous Month"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#143323] hover:bg-[#efe9d8] active:scale-95 transition-all cursor-pointer font-bold"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <div className="px-4 text-center min-w-[140px]">
                <span className="text-xs sm:text-sm font-bold text-[#143323]">
                  {MONTH_NAMES[selectedMonth]} {selectedYear}
                </span>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next Month"
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#143323] hover:bg-[#efe9d8] active:scale-95 transition-all cursor-pointer font-bold"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2.5 sm:py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 active:scale-95 text-white text-xs font-semibold tracking-wide transition-all duration-200 cursor-pointer shadow-xs text-center whitespace-nowrap"
              >
                + Add Habit
              </button>

              <Link
                href="/habits/records"
                className="px-4 py-2.5 sm:py-2 rounded-xl bg-[#faf8f3] hover:bg-[#efe9d8] active:scale-95 text-[#143323] border border-[#d6cbaf] text-xs font-semibold tracking-wide transition-all duration-200 cursor-pointer shadow-2xs text-center whitespace-nowrap"
              >
                Prev Month Records
              </Link>
            </div>
          </div>
        </div>

        {/* ================= HABITS CARD + DROPDOWN LIST (NO HORIZONTAL SCROLL) ================= */}
        <div className="space-y-3">
          {habits.length > 0 && (
            <div className="flex items-center justify-between text-xs text-[#527060] font-medium px-0.5">
              <span>Select a habit to view or update its {daysInMonth}-day log</span>
              <button
                type="button"
                onClick={() => {
                  const anyOpen = habits.some((h) => expandedHabits[h.id]);
                  if (anyOpen) {
                    setExpandedHabits({});
                  } else {
                    const allOpen: Record<string, boolean> = {};
                    habits.forEach((h) => {
                      allOpen[h.id] = true;
                    });
                    setExpandedHabits(allOpen);
                  }
                }}
                className="font-semibold text-emerald-800 hover:text-emerald-950 transition-colors cursor-pointer"
              >
                {habits.some((h) => expandedHabits[h.id]) ? 'Collapse All' : 'Expand All'}
              </button>
            </div>
          )}

          {habits.map((habit, idx) => {
            const doneDaysCount = daysArray.filter(({ day }) => habit.checks[day]).length;
            const habitPct = Math.round((doneDaysCount / daysInMonth) * 100);
            const isExpanded = Boolean(expandedHabits[habit.id]);
            const isTodayChecked = isCurrentMonth && Boolean(habit.checks[currentDayNum]);

            return (
              <div
                key={habit.id}
                style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
                className={`animate-habit-enter rounded-2xl border transition-all duration-300 ease-out bg-[#fdfcf9] overflow-hidden ${
                  isExpanded
                    ? 'border-emerald-700/40 border-l-4 border-l-emerald-700 shadow-md bg-white'
                    : 'border-[#e5dec9] hover:border-[#cfc3a6] hover:-translate-y-[1px] hover:shadow-sm shadow-2xs'
                }`}
              >
                {/* Card Header (Click to toggle dropdown) */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    setExpandedHabits((prev) => ({
                      ...prev,
                      [habit.id]: !prev[habit.id],
                    }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedHabits((prev) => ({
                        ...prev,
                        [habit.id]: !prev[habit.id],
                      }));
                    }
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer select-none hover:bg-[#faf7ef]/70 transition-colors duration-200"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Quick Today Check Button */}
                    {isCurrentMonth && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleCell(habit.id, currentDayNum);
                        }}
                        title={`Mark Day ${currentDayNum}`}
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all duration-200 active:scale-90 cursor-pointer ${
                          isTodayChecked
                            ? 'bg-emerald-700 text-white shadow-xs animate-check-pop'
                            : 'border-2 border-emerald-700/60 bg-white hover:border-emerald-700 hover:bg-emerald-50/50 text-transparent'
                        }`}
                      >
                        <svg className="w-3.5 h-3.5 transition-transform duration-200" fill="none" stroke="currentColor" strokeWidth="2.8" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      </button>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="font-semibold text-sm text-[#112a1d] leading-snug break-words">
                        {habit.title}
                      </div>

                      <div className="flex items-center gap-2.5">
                        {/* Subtle inline progress bar */}
                        <div className="flex-1 h-1.5 bg-[#ede5d1] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ease-out ${
                              habitPct >= 70 ? 'bg-emerald-700' : 'bg-emerald-600/80'
                            }`}
                            style={{ width: `${Math.min(100, habitPct)}%` }}
                          />
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0 transition-colors duration-200 ${
                            habitPct >= 70
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-[#f4efe3] text-[#527060]'
                          }`}
                        >
                          {doneDaysCount}/{daysInMonth} · {habitPct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Actions: Delete & Dropdown Chevron */}
                  <div className="flex items-center gap-1.5 shrink-0 pl-1">
                    <button
                      type="button"
                      onClick={(e) => handleDeleteHabit(habit.id, e)}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[#8e8574] hover:text-rose-700 hover:bg-rose-50 transition-all duration-200 active:scale-90 cursor-pointer"
                      title="Delete habit"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>

                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-[#527060] bg-[#f6f2e8] border border-[#e5dec9] transition-all duration-300 ease-out ${
                        isExpanded ? 'rotate-180 bg-emerald-50 text-emerald-800 border-emerald-200' : ''
                      }`}
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Smooth Animated Dropdown Multi-Row Days Grid */}
                <div
                  className={`grid transition-all duration-300 ease-out ${
                    isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-4 pb-4 pt-3 border-t border-[#ede7d8] bg-[#faf8f2]">
                      <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
                        {daysArray.map(({ day }) => {
                          const isChecked = Boolean(habit.checks[day]);
                          const isTodayCell = isCurrentMonth && day === currentDayNum;

                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() => handleToggleCell(habit.id, day)}
                              title={`Day ${day}${isTodayCell ? ' (Today)' : ''}`}
                              className={`aspect-square w-full max-w-[34px] mx-auto rounded-full flex items-center justify-center text-[11px] font-semibold transition-all duration-200 hover:scale-105 active:scale-90 cursor-pointer select-none ${
                                isChecked
                                  ? 'bg-emerald-700 text-white shadow-xs animate-check-pop'
                                  : isTodayCell
                                  ? 'border-2 border-emerald-700 bg-white text-emerald-900 font-bold ring-2 ring-emerald-200/70'
                                  : 'border border-[#d8ceb4] bg-white text-[#527060] hover:border-emerald-700'
                              }`}
                            >
                              {isChecked ? (
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.8" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                              ) : (
                                day
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ================= BOTTOM MONTHLY CONSISTENCY BAR ================= */}
        <div className="pt-4 border-t border-[#ede7d8]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs sm:text-sm font-bold text-[#112a1d]">
                Overall Month Consistency: <span className="text-emerald-700 font-extrabold">{monthProgressPct}%</span>
              </div>
              <div className="text-xs text-[#527060]">
                {totalCompletedChecks} of {totalPossibleChecks} total checks completed this month
              </div>
            </div>

            <div className="w-full sm:w-64 bg-[#e8e0cc] h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-emerald-600 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, monthProgressPct)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ================= ADD HABIT MODAL ================= */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="animate-modal-in bg-white rounded-3xl border border-[#ded5c0] p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#ede7d8] pb-3">
              <h4 className="font-bold text-base text-[#112a1d] tracking-wide">
                Add New Habit
              </h4>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8e8574] hover:text-[#112a1d] hover:bg-[#faf8f3] font-bold text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={(e) => handleAddHabit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#527060] mb-1.5 uppercase tracking-wider">
                  Habit Name
                </label>
                <input
                  type="text"
                  value={newHabitTitle}
                  onChange={(e) => setNewHabitTitle(e.target.value)}
                  placeholder="e.g. Read Surah Al-Mulk before bed"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#ded5c0] bg-[#faf8f3] focus:bg-white text-sm font-semibold text-[#112a1d] focus:outline-none focus:border-emerald-600"
                  autoFocus
                />
              </div>

              <div>
                <span className="block text-[11px] font-bold text-[#527060] uppercase tracking-wider mb-2">
                  Quick Islamic Suggestions:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_HABIT_SUGGESTIONS.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => handleAddHabit(undefined, sug)}
                      className="px-2.5 py-1 rounded-lg bg-[#faf8f3] hover:bg-emerald-50 border border-[#ded5c0] text-xs font-semibold text-[#143323] transition-all cursor-pointer active:scale-95 text-left"
                    >
                      + {sug}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#ede7d8]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#d6cbaf] text-xs font-bold text-[#527060] hover:bg-[#faf8f3] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newHabitTitle.trim()}
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 transition-all cursor-pointer shadow-xs active:scale-95"
                >
                  Save Habit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
