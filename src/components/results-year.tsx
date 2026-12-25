"use client";

import "./results-year.css";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { academicYears } from "@/lib/calendar";
import { examYearOf } from "@/lib/active-year";
import { fetchExamYears } from "@/lib/school-api";

export type YearExam = {
  id: string;
  name: string;
  start_date: string;
  status: string;
};

type ResultsYearValue = {
  /** Academic year currently selected for results/exam pages. */
  year: string;
  setYear: (year: string) => void;
  /** All years that have exams, newest first. */
  years: string[];
  activeYear: string;
  /** Non-draft exams belonging to the selected year, newest first. */
  exams: YearExam[];
  /** Number of exams per academic year. */
  examCounts: Record<string, number>;
  loading: boolean;
  onBack?: () => void;
};

const FALLBACK_YEAR = academicYears[academicYears.length - 1]?.id ?? "";

const ResultsYearContext = createContext<ResultsYearValue>({
  year: FALLBACK_YEAR,
  setYear: () => {},
  years: [],
  activeYear: FALLBACK_YEAR,
  exams: [],
  examCounts: {},
  loading: false,
  onBack: undefined,
});

export function useResultsYear(): ResultsYearValue {
  return useContext(ResultsYearContext);
}

export function formatExamDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function ResultsYearProvider({
  initialYear,
  onBack,
  children,
}: {
  initialYear?: string;
  onBack?: () => void;
  children: ReactNode;
}) {
  const [allExams, setAllExams] = useState<YearExam[]>([]);
  const [years, setYears] = useState<string[]>(initialYear ? [initialYear] : []);
  const [activeYear, setActiveYear] = useState(initialYear || FALLBACK_YEAR);
  const [year, setYear] = useState(initialYear || FALLBACK_YEAR);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchExamYears()
      .then((data) => {
        if (!active) return;
        setAllExams(data.exams);
        setYears(data.years);
        setActiveYear(data.activeYear || FALLBACK_YEAR);
        setYear((current) => {
          if (current && data.years.includes(current)) return current;
          // Prefer the active year when it has published exams; otherwise open
          // the most recent year with results so pages do not start empty.
          const activeHasExams = data.exams.some((exam) => examYearOf(exam.start_date) === data.activeYear);
          return activeHasExams ? (data.activeYear || FALLBACK_YEAR) : (data.years[0] || FALLBACK_YEAR);
        });
      })
      .catch(() => {
        // Keep the initial year so selectors still work offline.
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const examCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const exam of allExams) {
      const examYear = examYearOf(exam.start_date);
      counts[examYear] = (counts[examYear] ?? 0) + 1;
    }
    return counts;
  }, [allExams]);

  const exams = useMemo(
    () => allExams.filter((exam) => examYearOf(exam.start_date) === year),
    [allExams, year],
  );

  const value = useMemo<ResultsYearValue>(
    () => ({ year, setYear, years, activeYear, exams, examCounts, loading, onBack }),
    [year, years, activeYear, exams, examCounts, loading, onBack],
  );

  return <ResultsYearContext.Provider value={value}>{children}</ResultsYearContext.Provider>;
}

/** Shared back button + academic-year picker shown on every results-related page. */
export function ResultsToolbar({
  title,
  subtitle,
  showYear = true,
}: {
  title: string;
  subtitle?: string;
  showYear?: boolean;
}) {
  const { year, setYear, years, activeYear, exams, examCounts, loading, onBack } = useResultsYear();
  const goBack = useCallback(() => {
    if (onBack) {
      onBack();
    } else if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    }
  }, [onBack]);

  return (
    <div className="ry-bar no-print">
      <div className="ry-bar-main">
        <button type="button" className="ry-back-btn" onClick={goBack}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16" aria-hidden="true">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          Back
        </button>
        <div className="ry-bar-title">
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>

      {showYear && (
        <div className="ry-bar-controls">
          <label className="ry-year-field">
            <span>Academic year</span>
            <select
              value={year}
              disabled={loading}
              onChange={(event) => setYear(event.target.value)}
              className="ry-year-select"
            >
              {loading ? (
                <option value="">Inapakia miaka…</option>
              ) : years.length === 0 ? (
                <option value="">Hakuna miaka</option>
              ) : (
                years.map((item) => (
                  <option key={item} value={item}>
                    {item}{item === activeYear ? " (ya sasa)" : ""} · {examCounts[item] ?? 0} mitihani
                  </option>
                ))
              )}
            </select>
          </label>
          {exams.length > 0 ? (
            <div className="ry-year-dates">
              <strong>{exams.length} mitihani</strong>
              <span>
                {formatExamDate(exams[exams.length - 1].start_date)} – {formatExamDate(exams[0].start_date)}
              </span>
            </div>
          ) : (
            <div className="ry-year-dates ry-year-dates--empty">No exams for this year</div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Remounts results pages whenever the selected academic year changes so stale
 * exams, marks and selections from another year can never linger on screen.
 */
export function ResultsYearKeyed({ children }: { children: ReactNode }) {
  const { year } = useResultsYear();
  return <div key={year}>{children}</div>;
}

/** Empty state that always offers a way back and a hint to change the year. */
export function ResultsEmptyState({
  title = "No exams for this year",
  message = "Choose another academic year above, or go back.",
  backLabel = "Back",
  selectedYearLabel = "Selected year",
}: {
  title?: string;
  message?: string;
  backLabel?: string;
  selectedYearLabel?: string;
}) {
  const { year, years, onBack } = useResultsYear();
  const goBack = useCallback(() => {
    if (onBack) {
      onBack();
    } else if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    }
  }, [onBack]);

  return (
    <div className="ry-empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" width="32" height="32" aria-hidden="true">
        <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
        <path d="M14 2v4a2 2 0 0 0 2 2h4" />
        <path d="M9 15h6" />
      </svg>
      <h3>{title}</h3>
      <p>{message}</p>
      {years.length > 0 && <p className="ry-empty-year">{selectedYearLabel}: <strong>{year}</strong></p>}
      <button type="button" className="ry-back-btn" onClick={goBack}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16" aria-hidden="true">
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </svg>
        {backLabel}
      </button>
    </div>
  );
}
