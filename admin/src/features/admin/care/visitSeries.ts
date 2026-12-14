export type VisitRepeat = 'none' | 'daily' | 'weekly';

export type VisitOccurrence = {
  start: string;
  end: string;
};

type Parts = { year: number; month: number; day: number; hour: number; minute: number };

const DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_VISIT_SERIES_DAYS = 366;

function parseDateTime(value: string, label: string): Parts {
  const match = DATE_TIME_PATTERN.exec(value);
  if (!match) throw new Error(`Enter a valid ${label} date and time.`);
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const parts = {
    year: Number(yearText), month: Number(monthText), day: Number(dayText),
    hour: Number(hourText), minute: Number(minuteText),
  };
  const date = new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  if (
    date.getFullYear() !== parts.year || date.getMonth() !== parts.month - 1 ||
    date.getDate() !== parts.day || date.getHours() !== parts.hour || date.getMinutes() !== parts.minute
  ) throw new Error(`Enter a valid ${label} date and time.`);
  return parts;
}

function parseDate(value: string): { year: number; month: number; day: number } {
  const match = DATE_PATTERN.exec(value);
  if (!match) throw new Error('Choose a valid repeat-until date.');
  const [, yearText, monthText, dayText] = match;
  const parts = { year: Number(yearText), month: Number(monthText), day: Number(dayText) };
  const date = new Date(parts.year, parts.month - 1, parts.day, 12);
  if (date.getFullYear() !== parts.year || date.getMonth() !== parts.month - 1 || date.getDate() !== parts.day) {
    throw new Error('Choose a valid repeat-until date.');
  }
  return parts;
}

function dayNumber(parts: { year: number; month: number; day: number }): number {
  return Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS);
}

function localDateTime(parts: { year: number; month: number; day: number }, time: Pick<Parts, 'hour' | 'minute'>): string {
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}T${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
}

/**
 * Create local wall-clock occurrences from a datetime-local form. `repeatUntil` is inclusive.
 * Weekdays use JavaScript's 0=Sunday through 6=Saturday convention.
 */
export function buildVisitOccurrences(
  startValue: string,
  endValue: string,
  repeat: VisitRepeat,
  repeatUntil = '',
  weekdays: number[] = [],
): VisitOccurrence[] {
  const start = parseDateTime(startValue, 'start');
  const end = parseDateTime(endValue, 'end');
  const startDay = dayNumber(start);
  const endDay = dayNumber(end);
  if (endDay < startDay || (endDay === startDay && (end.hour * 60 + end.minute) <= (start.hour * 60 + start.minute))) {
    throw new Error('The end time must be after the start time.');
  }
  const endDayOffset = endDay - startDay;
  if (repeat === 'none') return [{ start: localDateTime(start, start), end: localDateTime(end, end) }];

  if (!repeatUntil) throw new Error('Choose the date when this repeat schedule should end.');
  const until = parseDate(repeatUntil);
  const span = dayNumber(until) - startDay;
  if (span < 0) throw new Error('The repeat-until date cannot be before the first visit.');
  if (span > MAX_VISIT_SERIES_DAYS) throw new Error(`A repeat schedule can cover at most ${MAX_VISIT_SERIES_DAYS} days.`);

  const weekdaySet = new Set(weekdays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6));
  if (repeat === 'weekly' && weekdaySet.size === 0) throw new Error('Choose at least one weekday for the weekly schedule.');

  const occurrences: VisitOccurrence[] = [];
  const firstDate = new Date(start.year, start.month - 1, start.day, 12);
  for (let offset = 0; offset <= span; offset += 1) {
    const date = new Date(firstDate);
    date.setDate(firstDate.getDate() + offset);
    if (repeat === 'weekly' && !weekdaySet.has(date.getDay())) continue;

    const visitStart = { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
    const visitEndDate = new Date(date);
    visitEndDate.setDate(date.getDate() + endDayOffset);
    const visitEnd = {
      year: visitEndDate.getFullYear(), month: visitEndDate.getMonth() + 1, day: visitEndDate.getDate(),
    };
    occurrences.push({ start: localDateTime(visitStart, start), end: localDateTime(visitEnd, end) });
  }

  if (occurrences.length === 0) throw new Error('No visits match the selected weekdays within this date range.');
  return occurrences;
}
