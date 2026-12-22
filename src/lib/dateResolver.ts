import type { Tense } from "@/types/vachan";

export interface DateSuggestion {
  label: string;
  dateIst: string;
}

export interface DateResolutionResult {
  dateIst: string | null;
  needsClarification: boolean;
  reason: string;
  trace: string;
  suggestedDates?: DateSuggestion[];
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const MONTH_SHORT = [
  "",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// ISO weekday: Monday = 1 .. Sunday = 7 (English + Hinglish + Marathish + Telgish + Tamilish + Kannadish + Benglish + Gujlish + Manglish)
const WEEKDAY_MAP: Record<string, { iso: number; short: string }> = {
  // Monday
  mon: { iso: 1, short: "Mon" },
  monday: { iso: 1, short: "Mon" },
  somwar: { iso: 1, short: "Mon" },
  somvar: { iso: 1, short: "Mon" },
  somavaram: { iso: 1, short: "Mon" },
  somavaara: { iso: 1, short: "Mon" },
  sombar: { iso: 1, short: "Mon" },
  thingal: { iso: 1, short: "Mon" },
  thinkal: { iso: 1, short: "Mon" },
  // Tuesday
  tue: { iso: 2, short: "Tue" },
  tues: { iso: 2, short: "Tue" },
  tuesday: { iso: 2, short: "Tue" },
  mangalwar: { iso: 2, short: "Tue" },
  mangalvar: { iso: 2, short: "Tue" },
  mangalavaram: { iso: 2, short: "Tue" },
  mangalavaara: { iso: 2, short: "Tue" },
  mongolbar: { iso: 2, short: "Tue" },
  sevvaai: { iso: 2, short: "Tue" },
  chovva: { iso: 2, short: "Tue" },
  // Wednesday
  wed: { iso: 3, short: "Wed" },
  wednesday: { iso: 3, short: "Wed" },
  budhwar: { iso: 3, short: "Wed" },
  budhvar: { iso: 3, short: "Wed" },
  budhavaram: { iso: 3, short: "Wed" },
  budhavaara: { iso: 3, short: "Wed" },
  budhbar: { iso: 3, short: "Wed" },
  budhan: { iso: 3, short: "Wed" },
  // Thursday
  thu: { iso: 4, short: "Thu" },
  thur: { iso: 4, short: "Thu" },
  thurs: { iso: 4, short: "Thu" },
  thursday: { iso: 4, short: "Thu" },
  guruwar: { iso: 4, short: "Thu" },
  guruvar: { iso: 4, short: "Thu" },
  guruvaram: { iso: 4, short: "Thu" },
  guruvaara: { iso: 4, short: "Thu" },
  brihospotibar: { iso: 4, short: "Thu" },
  viyazhan: { iso: 4, short: "Thu" },
  vyazham: { iso: 4, short: "Thu" },
  // Friday
  fri: { iso: 5, short: "Fri" },
  friday: { iso: 5, short: "Fri" },
  shukrawar: { iso: 5, short: "Fri" },
  shukravar: { iso: 5, short: "Fri" },
  shukravaram: { iso: 5, short: "Fri" },
  shukravaara: { iso: 5, short: "Fri" },
  shukrobar: { iso: 5, short: "Fri" },
  velli: { iso: 5, short: "Fri" },
  // Saturday
  sat: { iso: 6, short: "Sat" },
  saturday: { iso: 6, short: "Sat" },
  shaniwar: { iso: 6, short: "Sat" },
  shanivar: { iso: 6, short: "Sat" },
  shanivaram: { iso: 6, short: "Sat" },
  shanivaara: { iso: 6, short: "Sat" },
  shonibar: { iso: 6, short: "Sat" },
  sani: { iso: 6, short: "Sat" },
  shani: { iso: 6, short: "Sat" },
  // Sunday
  sun: { iso: 7, short: "Sun" },
  sunday: { iso: 7, short: "Sun" },
  raviwar: { iso: 7, short: "Sun" },
  ravivar: { iso: 7, short: "Sun" },
  adivaram: { iso: 7, short: "Sun" },
  bhanuvaara: { iso: 7, short: "Sun" },
  robibar: { iso: 7, short: "Sun" },
  nyayiru: { iso: 7, short: "Sun" },
  njayar: { iso: 7, short: "Sun" },
};

const WEEKDAY_PATTERN = Object.keys(WEEKDAY_MAP).join("|");

export function parseYmdParts(
  dateStr: string
): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
  };
}

/**
 * Validates calendar date via Date.UTC round-trip (rejects 2026-02-30, 2026-13-01, etc.).
 */
export function isValidCalendarDate(
  year: number,
  month: number,
  day: number
): boolean {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function isValidDateIst(dateStr: string): boolean {
  const parts = parseYmdParts(dateStr);
  if (!parts) return false;
  return isValidCalendarDate(parts.year, parts.month, parts.day);
}

export function formatYmd(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, "0");
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIst(dateIst: string, days: number): string {
  const parts = parseYmdParts(dateIst);
  if (!parts || !isValidCalendarDate(parts.year, parts.month, parts.day)) {
    throw new Error(`Invalid IST date: ${dateIst}`);
  }
  const ms = Date.UTC(parts.year, parts.month - 1, parts.day + days);
  const d = new Date(ms);
  return formatYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Signed difference in days: (toDateIst - fromDateIst).
 */
export function diffDaysIst(fromDateIst: string, toDateIst: string): number {
  const a = parseYmdParts(fromDateIst);
  const b = parseYmdParts(toDateIst);
  if (!a || !b) {
    throw new Error(`Invalid IST dates for diff: ${fromDateIst}, ${toDateIst}`);
  }
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

/**
 * Returns ISO weekday: Monday = 1 .. Sunday = 7.
 */
export function getIsoWeekdayIst(dateIst: string): number {
  const parts = parseYmdParts(dateIst);
  if (!parts || !isValidCalendarDate(parts.year, parts.month, parts.day)) {
    throw new Error(`Invalid IST date: ${dateIst}`);
  }
  const day = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day)
  ).getUTCDay();
  return day === 0 ? 7 : day;
}

export function formatShortIst(dateIst: string): string {
  const parts = parseYmdParts(dateIst);
  if (!parts) return dateIst;
  return `${parts.day} ${MONTH_SHORT[parts.month] ?? ""}`.trim();
}

function tryParseExplicitDate(
  normalized: string,
  meetingYear: number
): { dateIst: string | null; invalidCalendar: boolean } {
  // 1. ISO YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(normalized);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (!isValidCalendarDate(y, m, d)) {
      return { dateIst: null, invalidCalendar: true };
    }
    return { dateIst: formatYmd(y, m, d), invalidCalendar: false };
  }

  // Strip optional leading prepositions and trailing Indic deadline suffixes
  const stripped = normalized
    .replace(/^(?:on|by|till|until|before|within)\s+/i, "")
    .replace(/\s+(?:tak|paryant|lopu|kulla|olage|moddhe|sudhi|akam|varai|ku|ko)$/i, "")
    .trim();

  // 2. "2 Dec", "2 Dec 2026", "30th Nov", "30 Nov 2026"
  const dmMatch = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:\s+(\d{4}))?$/i.exec(
    stripped
  );
  if (dmMatch) {
    const d = Number(dmMatch[1]);
    const m = MONTH_NAMES[dmMatch[2].toLowerCase()];
    const y = dmMatch[3] ? Number(dmMatch[3]) : meetingYear;
    if (m) {
      if (!isValidCalendarDate(y, m, d)) {
        return { dateIst: null, invalidCalendar: true };
      }
      return { dateIst: formatYmd(y, m, d), invalidCalendar: false };
    }
  }

  // 3. "Dec 5", "Dec 5 2026", "December 5th, 2026"
  const mdMatch = /^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i.exec(
    stripped
  );
  if (mdMatch) {
    const m = MONTH_NAMES[mdMatch[1].toLowerCase()];
    const d = Number(mdMatch[2]);
    const y = mdMatch[3] ? Number(mdMatch[3]) : meetingYear;
    if (m) {
      if (!isValidCalendarDate(y, m, d)) {
        return { dateIst: null, invalidCalendar: true };
      }
      return { dateIst: formatYmd(y, m, d), invalidCalendar: false };
    }
  }

  return { dateIst: null, invalidCalendar: false };
}

export function resolveDatePhrase(
  phrase: string | null,
  tense: Tense,
  meetingDateIst: string
): DateResolutionResult {
  const meetingParts = parseYmdParts(meetingDateIst);
  if (
    !meetingParts ||
    !isValidCalendarDate(
      meetingParts.year,
      meetingParts.month,
      meetingParts.day
    )
  ) {
    return {
      dateIst: null,
      needsClarification: true,
      reason: "INVALID_MEETING_DATE",
      trace: `Invalid meetingDateIst "${meetingDateIst}"`,
    };
  }

  if (!phrase || !phrase.trim()) {
    return {
      dateIst: null,
      needsClarification: true,
      reason: "VAGUE_OR_UNPARSEABLE_DATE",
      trace: "Empty or missing date phrase -> clarification required",
    };
  }

  const raw = phrase.trim();
  const normalized = raw
    .toLowerCase()
    .replace(/[.,!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const core = normalized
    .replace(/^(?:on|by|till|until|before|within)\s+/i, "")
    .replace(/-(?:kulla|lopu|paryant|olage|tak|varai|moddhe|sudhi)$/i, "")
    .replace(/\s+(?:tak|paryant|lopu|kulla|olage|moddhe|sudhi|akam|varai)$/i, "")
    .trim();

  // Same-day phrases across English + all Indian languages (Romanized & Native)
  const TODAY_PHRASES = new Set([
    "aaj",
    "aajach",
    "aaj sham",
    "aaj shaam",
    "aaj eod",
    "today",
    "eod",
    "today eod",
    "aaj sandhyakali",
    "eeroju",
    "ee roju",
    "eeroju sayantram",
    "ee roju sayantram",
    "inniki",
    "indru",
    "inniki saayangalam",
    "ivattu",
    "ivattu sanje",
    "aajke",
    "ajke",
    "aaje",
    "innu",
    "ajj",
    "aaji",
    "aji",
    "आज",
    "ఈ రోజు",
    "ఇಂದು",
    "இன்று",
    "ಇಂದು",
    "আজ",
    "આજે",
    "ഇന്ന്",
  ]);
  if (TODAY_PHRASES.has(core) || TODAY_PHRASES.has(normalized)) {
    return {
      dateIst: meetingDateIst,
      needsClarification: false,
      reason: "RESOLVED_TODAY",
      trace: `"${raw}" -> ${meetingDateIst} IST`,
    };
  }

  // Tense-sensitive tomorrow/yesterday words ("kal", "kaal", "kalke", "kaale", "kaali", "kall", "कल", "কাল")
  const TENSE_TOMORROW_OR_YESTERDAY = new Set([
    "kal",
    "kaal",
    "kalke",
    "kaale",
    "kaali",
    "kali",
    "kall",
    "कल",
    "কাল",
    "કાલે",
  ]);
  if (TENSE_TOMORROW_OR_YESTERDAY.has(core)) {
    if (tense === "future") {
      const target = addDaysIst(meetingDateIst, 1);
      return {
        dateIst: target,
        needsClarification: false,
        reason: "RESOLVED_KAL_FUTURE",
        trace: `"${raw}" + future -> ${target} IST`,
      };
    }
    if (tense === "past") {
      const target = addDaysIst(meetingDateIst, -1);
      return {
        dateIst: target,
        needsClarification: false,
        reason: "RESOLVED_KAL_PAST",
        trace: `"${raw}" + past -> ${target} IST`,
      };
    }
    return {
      dateIst: null,
      needsClarification: true,
      reason: "AMBIGUOUS_KAL_NO_TENSE",
      trace: `"${raw}" with tense="none" -> ambiguous (yesterday vs tomorrow)`,
      suggestedDates: [
        {
          label: `Tomorrow (${formatShortIst(addDaysIst(meetingDateIst, 1))})`,
          dateIst: addDaysIst(meetingDateIst, 1),
        },
        {
          label: `Yesterday (${formatShortIst(addDaysIst(meetingDateIst, -1))})`,
          dateIst: addDaysIst(meetingDateIst, -1),
        },
      ],
    };
  }

  // Unambiguous Tomorrow (+1d) across English, Marathish, Telgish, Tamilish, Kannadish, Manglish
  const TOMORROW_PHRASES = new Set([
    "tomorrow",
    "udya",
    "udyaach",
    "udya sakali",
    "udya sandhyakali",
    "repu",
    "repu morning",
    "repu evening",
    "naalai",
    "naalaikku",
    "naalai morning",
    "naale",
    "naale beligge",
    "naale sanje",
    "उद्या",
    "రేపు",
    "நாளை",
    "ನಾಳೆ",
    "നാളെ",
  ]);
  if (TOMORROW_PHRASES.has(core) || TOMORROW_PHRASES.has(normalized)) {
    const target = addDaysIst(meetingDateIst, 1);
    return {
      dateIst: target,
      needsClarification: false,
      reason: "RESOLVED_TOMORROW",
      trace: `"${raw}" -> ${target} IST`,
    };
  }

  // Unambiguous Yesterday (-1d) across languages
  const YESTERDAY_PHRASES = new Set([
    "yesterday",
    "kalchya",
    "ninnay",
    "ninne",
    "netru",
    "ninna",
    "innale",
  ]);
  if (YESTERDAY_PHRASES.has(core)) {
    const target = addDaysIst(meetingDateIst, -1);
    return {
      dateIst: target,
      needsClarification: false,
      reason: "RESOLVED_YESTERDAY",
      trace: `"${raw}" -> ${target} IST`,
    };
  }

  // Tense-sensitive +2d / -2d ("parso", "parson", "parva")
  const TENSE_TWO_DAYS = new Set(["parso", "parson", "parva", "परसों", "परवा"]);
  if (TENSE_TWO_DAYS.has(core)) {
    if (tense === "future") {
      const target = addDaysIst(meetingDateIst, 2);
      return {
        dateIst: target,
        needsClarification: false,
        reason: "RESOLVED_PARSO_FUTURE",
        trace: `"${raw}" + future -> ${target} IST`,
      };
    }
    if (tense === "past") {
      const target = addDaysIst(meetingDateIst, -2);
      return {
        dateIst: target,
        needsClarification: false,
        reason: "RESOLVED_PARSO_PAST",
        trace: `"${raw}" + past -> ${target} IST`,
      };
    }
    return {
      dateIst: null,
      needsClarification: true,
      reason: "AMBIGUOUS_PARSO_NO_TENSE",
      trace: `"${raw}" with tense="none" -> ambiguous (2 days ago vs 2 days ahead)`,
    };
  }

  // Unambiguous Day-After-Tomorrow (+2d) across English, Telgish, Tamilish, Kannadish, Benglish, Gujlish, Manglish, Odlish, Assamish
  const DAY_AFTER_PHRASES = new Set([
    "day after tomorrow",
    "ellundi",
    "marunaal",
    "naalannikki",
    "naadiddu",
    "porshu",
    "paramdivse",
    "mattennaal",
    "paaridina",
    "porohi",
    "ఎల్లుండి",
    "மறுநாள்",
    "ನಾಡಿದ್ದು",
    "পরশু",
  ]);
  if (DAY_AFTER_PHRASES.has(core) || DAY_AFTER_PHRASES.has(normalized)) {
    const target = addDaysIst(meetingDateIst, 2);
    return {
      dateIst: target,
      needsClarification: false,
      reason: "RESOLVED_DAY_AFTER_TOMORROW",
      trace: `"${raw}" -> ${target} IST`,
    };
  }

  // Vague phrases across all Indian languages
  const vagueSet = new Set([
    "next week",
    "agle hafte",
    "agle week",
    "pudhcha athavda",
    "pudhil athavda",
    "vache varam",
    "adutha vaaram",
    "mundina vaara",
    "porer soptaho",
    "aavta aathvadiye",
    "adutha aazhcha",
    "soon",
    "jaldi",
    "jald",
    "lavkar",
    "twaraga",
    "seekiram",
    "bega",
    "taaratari",
    "sometime this week",
    "this week",
    "is hafte",
    "ya athavdyat",
    "ee varam",
    "indha vaaram",
    "ee vaara",
    "later",
    "baad mein",
    "nantar",
    "tarvata",
    "apram",
    "aamele",
    "pore",
    "pachhi",
    "tbd",
    "asap",
  ]);
  if (vagueSet.has(core) || vagueSet.has(normalized)) {
    return {
      dateIst: null,
      needsClarification: true,
      reason: "VAGUE_OR_UNPARSEABLE_DATE",
      trace: `"${raw}" is vague -> clarification required`,
    };
  }

  // "agle / pudhcha / vache / adutha / mundina / porer / aavta / next <weekday>"
  const nextWeekdayRegex = new RegExp(
    `^(?:agle|agla|next|pudhcha|pudhil|pudchya|vache|adutha|mundina|porer|aavta|aasanta|ahakali)\\s+(${WEEKDAY_PATTERN})(?:\\s+(?:tak|paryant|lopu|kulla|olage|moddhe|sudhi|varai))?$`,
    "i"
  );
  const nextWdMatch = nextWeekdayRegex.exec(normalized);
  if (nextWdMatch) {
    const wdInfo = WEEKDAY_MAP[nextWdMatch[1].toLowerCase()];
    const meetingWd = getIsoWeekdayIst(meetingDateIst);
    const targetWd = wdInfo.iso;

    if (targetWd >= meetingWd) {
      // Same-week ambiguity: offer both this week's occurrence and +7d next week's occurrence
      const thisDelta = targetWd - meetingWd;
      const thisOcc = addDaysIst(meetingDateIst, thisDelta);
      const nextOcc = addDaysIst(thisOcc, 7);
      return {
        dateIst: null,
        needsClarification: true,
        reason: "AMBIGUOUS_NEXT_WEEKDAY",
        trace: `"${raw}" on ISO weekday ${meetingWd} (target ${targetWd} >= ${meetingWd}) -> ambiguous same-week vs next-week`,
        suggestedDates: [
          {
            label: `This ${wdInfo.short} (${formatShortIst(thisOcc)})`,
            dateIst: thisOcc,
          },
          {
            label: `Next ${wdInfo.short} (${formatShortIst(nextOcc)})`,
            dateIst: nextOcc,
          },
        ],
      };
    } else {
      // targetWd < meetingWd -> unambiguously next week's occurrence
      const delta = 7 - (meetingWd - targetWd);
      const target = addDaysIst(meetingDateIst, delta);
      return {
        dateIst: target,
        needsClarification: false,
        reason: "RESOLVED_NEXT_WEEKDAY",
        trace: `"${raw}" on ISO weekday ${meetingWd} (target ${targetWd} < ${meetingWd}) -> ${target} IST`,
      };
    }
  }

  // "by <weekday>", "is <weekday>", "ya <weekday>", "ee <weekday>", "indha <weekday>", "<weekday> tak/paryant/lopu/kulla/olage", or bare "<weekday>"
  const thisWeekdayRegex = new RegExp(
    `^(?:(?:by|is|this|on|till|ya|ee|indha)\\s+)?(${WEEKDAY_PATTERN})(?:-(?:kulla|lopu|paryant|olage|tak|varai))?(?:\\s+(?:tak|paryant|lopu|kulla|olage|moddhe|sudhi|varai))?$`,
    "i"
  );
  const thisWdMatch = thisWeekdayRegex.exec(normalized);
  if (thisWdMatch) {
    const wdInfo = WEEKDAY_MAP[thisWdMatch[1].toLowerCase()];
    const meetingWd = getIsoWeekdayIst(meetingDateIst);
    const targetWd = wdInfo.iso;
    const delta = targetWd >= meetingWd ? targetWd - meetingWd : 7 - (meetingWd - targetWd);
    const target = addDaysIst(meetingDateIst, delta);
    return {
      dateIst: target,
      needsClarification: false,
      reason: "RESOLVED_WEEKDAY",
      trace: `"${raw}" -> next ${wdInfo.short} on/after ${meetingDateIst} -> ${target} IST`,
    };
  }

  // Explicit calendar dates
  const explicit = tryParseExplicitDate(normalized, meetingParts.year);
  if (explicit.invalidCalendar) {
    return {
      dateIst: null,
      needsClarification: true,
      reason: "VAGUE_OR_UNPARSEABLE_DATE",
      trace: `"${raw}" is not a valid calendar date -> rejected`,
    };
  }
  if (explicit.dateIst) {
    return {
      dateIst: explicit.dateIst,
      needsClarification: false,
      reason: "RESOLVED_EXPLICIT_DATE",
      trace: `"${raw}" -> ${explicit.dateIst} IST`,
    };
  }

  return {
    dateIst: null,
    needsClarification: true,
    reason: "VAGUE_OR_UNPARSEABLE_DATE",
    trace: `"${raw}" could not be parsed -> clarification required`,
  };
}
