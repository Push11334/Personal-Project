// Date helpers that work on plain calendar dates ("YYYY-MM-DD").
// All arithmetic is done in UTC so a deadline never shifts with time zones.

export type ISODate = string;

const DAY_MS = 24 * 60 * 60 * 1000;

export function parseDate(d: ISODate): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function formatISO(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: ISODate, days: number): ISODate {
  return formatISO(new Date(parseDate(d).getTime() + days * DAY_MS));
}

export function addYears(d: ISODate, years: number): ISODate {
  const p = parseDate(d);
  const y = p.getUTCFullYear() + years;
  const m = p.getUTCMonth();
  // Feb 29 anniversaries fall on Feb 28 in non-leap years.
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return formatISO(new Date(Date.UTC(y, m, Math.min(p.getUTCDate(), lastDay))));
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / DAY_MS);
}

export function minDate(...dates: (ISODate | null | undefined)[]): ISODate | null {
  const real = dates.filter((d): d is ISODate => !!d);
  if (real.length === 0) return null;
  return real.sort()[0];
}

/** Today's date in Ontario (America/Toronto), as YYYY-MM-DD. */
export function todayInOntario(now: Date = new Date()): ISODate {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function prettyDate(d: ISODate, withYear = true): string {
  return parseDate(d).toLocaleDateString("en-CA", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

export function relativeDays(n: number): string {
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  if (n > 0) return `in ${n} days`;
  return `${-n} days ago`;
}
