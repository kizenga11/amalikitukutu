// Automatic Christmas / New Year greeting window, evaluated in Tanzania time (EAT).
// Switches on 15 December every year and switches off on 10 January every year
// (active from 15 Dec 00:00 through 9 Jan 23:59:59, EAT).
const TIME_ZONE = "Africa/Dar_es_Salaam";
const START_MONTH = 12;
const START_DAY = 15;
const END_MONTH = 1;
const END_DAY = 10;

function localDate(now: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

export function isGreetingSeasonActive(now: Date = new Date()): boolean {
  const { month, day } = localDate(now);
  return (month === START_MONTH && day >= START_DAY) || (month === END_MONTH && day < END_DAY);
}

// The New Year being celebrated in the current season (e.g. 2027 for Dec 2026 - Jan 2027).
export function getGreetingSeasonYear(now: Date = new Date()): number {
  const { year, month } = localDate(now);
  return month === END_MONTH ? year : year + 1;
}
