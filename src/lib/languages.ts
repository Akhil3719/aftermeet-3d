export type IndicLanguageId =
  | "auto"
  | "hinglish"
  | "marathish"
  | "telgish"
  | "tamilish"
  | "kannadish"
  | "benglish"
  | "gujlish"
  | "manglish"
  | "punglish"
  | "odlish"
  | "assamish"
  | "urdlish";

export interface IndicLanguageSpec {
  id: IndicLanguageId;
  label: string;
  shortCode: string;
  nativeLabel: string;
  family: string;
  sampleCue: string;
  colorClass: string;
}

export const INDIC_LANGUAGES: IndicLanguageSpec[] = [
  {
    id: "auto",
    label: "Auto-Detect (Pan-India)",
    shortCode: "IN-ALL",
    nativeLabel: "All Indian + English",
    family: "Multilingual Router",
    sampleCue: "Detects Hinglish, Marathish, Telgish, Tamilish, Kannadish & more",
    colorClass: "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
  },
  {
    id: "hinglish",
    label: "Hinglish",
    shortCode: "HI-EN",
    nativeLabel: "हिन्दी + English",
    family: "Indo-Aryan",
    sampleCue: "kal, parso, agle Monday, aaj shaam tak, koi, hum",
    colorClass: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  {
    id: "marathish",
    label: "Marathish",
    shortCode: "MR-EN",
    nativeLabel: "मराठी + English",
    family: "Indo-Aryan",
    sampleCue: "udya, parva, pudhcha, sandhyakali, koni, aamhi, karto",
    colorClass: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  },
  {
    id: "telgish",
    label: "Telgish",
    shortCode: "TE-EN",
    nativeLabel: "తెలుగు + English",
    family: "Dravidian",
    sampleCue: "repu, ellundi, vache, eeroju, evaraina, memu, chestanu",
    colorClass: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  },
  {
    id: "tamilish",
    label: "Tamilish",
    shortCode: "TA-EN",
    nativeLabel: "தமிழ் + English",
    family: "Dravidian",
    sampleCue: "naalai, naalaikku, marunaal, adutha, inniki, panren",
    colorClass: "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
  },
  {
    id: "kannadish",
    label: "Kannadish",
    shortCode: "KN-EN",
    nativeLabel: "ಕನ್ನಡ + English",
    family: "Dravidian",
    sampleCue: "naale, naadiddu, mundina, ivattu, yaaradaru, madtini",
    colorClass: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  {
    id: "benglish",
    label: "Benglish",
    shortCode: "BN-EN",
    nativeLabel: "বাংলা + English",
    family: "Indo-Aryan",
    sampleCue: "aajke, kalke, porshu, porer, keu, aamra, korbo",
    colorClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  {
    id: "gujlish",
    label: "Gujlish",
    shortCode: "GU-EN",
    nativeLabel: "ગુજરાતી + English",
    family: "Indo-Aryan",
    sampleCue: "aaje, kaale, paramdivse, aavta, koi, ame, karish",
    colorClass: "border-teal-500/40 bg-teal-500/15 text-teal-300",
  },
  {
    id: "manglish",
    label: "Manglish",
    shortCode: "ML-EN",
    nativeLabel: "മലയാളം + English",
    family: "Dravidian",
    sampleCue: "innu, naale, mattennaal, adutha, njangal, cheyyam",
    colorClass: "border-lime-500/40 bg-lime-500/15 text-lime-300",
  },
  {
    id: "punglish",
    label: "Punglish",
    shortCode: "PA-EN",
    nativeLabel: "ਪੰਜਾਬੀ + English",
    family: "Indo-Aryan",
    sampleCue: "ajj, kall, parson, agle, assi, karanga",
    colorClass: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
  {
    id: "odlish",
    label: "Odlish",
    shortCode: "OR-EN",
    nativeLabel: "ଓଡ଼ିଆ + English",
    family: "Indo-Aryan",
    sampleCue: "aaji, kaali, paaridina, aasanta, aame, karibi",
    colorClass: "border-yellow-500/40 bg-yellow-500/15 text-yellow-300",
  },
  {
    id: "assamish",
    label: "Assamish",
    shortCode: "AS-EN",
    nativeLabel: "অসমীয়া + English",
    family: "Indo-Aryan",
    sampleCue: "aji, kali, porohi, ahakali, aami, korim",
    colorClass: "border-stone-400/40 bg-stone-500/15 text-stone-200",
  },
  {
    id: "urdlish",
    label: "Urdlish",
    shortCode: "UR-EN",
    nativeLabel: "اردو + English",
    family: "Indo-Aryan",
    sampleCue: "aaj, kal, parson, agle, shaam, zaroor, karunga",
    colorClass: "border-pink-500/40 bg-pink-500/15 text-pink-300",
  },
];

const LANG_BY_ID = new Map(INDIC_LANGUAGES.map((l) => [l.id, l]));

export function getLanguageSpec(id?: string | null): IndicLanguageSpec {
  if (!id) return INDIC_LANGUAGES[0];
  const norm = id.toLowerCase() as IndicLanguageId;
  return LANG_BY_ID.get(norm) ?? INDIC_LANGUAGES[0];
}

const SCRIPT_PATTERNS: { id: IndicLanguageId; regex: RegExp }[] = [
  { id: "telgish", regex: /[\u0C00-\u0C7F]/ },
  { id: "tamilish", regex: /[\u0B80-\u0BFF]/ },
  { id: "kannadish", regex: /[\u0C80-\u0CFF]/ },
  { id: "manglish", regex: /[\u0D00-\u0D7F]/ },
  { id: "benglish", regex: /[\u0980-\u09FF]/ },
  { id: "gujlish", regex: /[\u0A80-\u0AFF]/ },
  { id: "punglish", regex: /[\u0A00-\u0A7F]/ },
  { id: "odlish", regex: /[\u0B00-\u0B7F]/ },
  { id: "urdlish", regex: /[\u0600-\u06FF]/ },
  { id: "hinglish", regex: /[\u0900-\u097F]/ },
];

const ROMANIZED_MARKERS: { id: IndicLanguageId; tokens: string[] }[] = [
  {
    id: "marathish",
    tokens: [
      "udya",
      "parva",
      "pudhcha",
      "pudhil",
      "paryant",
      "sandhyakali",
      "aamhi",
      "karto",
      "karte",
      "karen",
      "zala",
      "zhala",
      "koni",
      "nako",
      "bhau",
      "tai",
      "aajach",
      "udyaach",
      "mangalwar",
    ],
  },
  {
    id: "telgish",
    tokens: [
      "repu",
      "ellundi",
      "eeroju",
      "ee roju",
      "vache",
      "lopu",
      "chestanu",
      "chestha",
      "ayipoindi",
      "evaraina",
      "memu",
      "mariyu",
      "garu",
      "anna",
      "kudirithe",
      "vachaka",
      "somavaram",
      "mangalavaram",
    ],
  },
  {
    id: "tamilish",
    tokens: [
      "naalai",
      "naalaikku",
      "marunaal",
      "naalannikki",
      "inniki",
      "indru",
      "adutha",
      "kulla",
      "panren",
      "pannuren",
      "pannidren",
      "mudinjiduchu",
      "yaaravadhu",
      "naanga",
      "apram",
      "dei",
      "machan",
      "thingal",
      "velli",
    ],
  },
  {
    id: "kannadish",
    tokens: [
      "naale",
      "naadiddu",
      "ivattu",
      "mundina",
      "olage",
      "madtini",
      "maadtini",
      "aaytu",
      "yaaradaru",
      "naavu",
      "mattu",
      "guru",
      "maga",
      "somavaara",
      "shukravaara",
    ],
  },
  {
    id: "benglish",
    tokens: [
      "aajke",
      "kalke",
      "porshu",
      "porer",
      "moddhe",
      "korbo",
      "hoye geche",
      "keu",
      "aamra",
      "dada",
      "didi",
    ],
  },
  {
    id: "gujlish",
    tokens: [
      "aaje",
      "kaale",
      "paramdivse",
      "aavta",
      "sudhi",
      "karish",
      "ame",
      "kem cho",
      "thai jase",
    ],
  },
  {
    id: "manglish",
    tokens: [
      "innu",
      "mattennaal",
      "njangal",
      "cheyyam",
      "aarenkilum",
      "pinne",
      "aliya",
      "machane",
    ],
  },
  {
    id: "punglish",
    tokens: [
      "ajj",
      "assi",
      "karanga",
      "tussi",
      "veere",
      "paji",
      "ho jauga",
    ],
  },
  {
    id: "odlish",
    tokens: ["paaridina", "aasanta", "karibi", "aame", "aaji"],
  },
  {
    id: "assamish",
    tokens: ["porohi", "ahakali", "korim", "kunuba"],
  },
  {
    id: "hinglish",
    tokens: [
      "parso",
      "parson",
      "kal",
      "aaj",
      "agle",
      "agla",
      "tak",
      "kar dunga",
      "kar dungi",
      "ho jayega",
      "chalo",
      "bhai",
      "koi",
      "hum log",
      "aur",
      "milke",
      "baad",
      "sham",
      "shaam",
    ],
  },
];

/**
 * Detects the dominant Indian code-mixed language in a transcript or utterance.
 */
export function detectIndicLanguage(
  text: string,
  hint?: IndicLanguageId | null
): IndicLanguageId {
  if (hint && hint !== "auto") {
    return hint;
  }

  for (const s of SCRIPT_PATTERNS) {
    if (s.regex.test(text)) {
      return s.id;
    }
  }

  const lower = text.toLowerCase();
  let bestLang: IndicLanguageId = "hinglish";
  let bestScore = 0;

  for (const entry of ROMANIZED_MARKERS) {
    let score = 0;
    for (const token of entry.tokens) {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(?:^|\\b|\\s)${escaped}(?:$|\\b|\\s)`, "i");
      if (re.test(lower)) {
        score += token.includes(" ") ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestLang = entry.id;
    }
  }

  return bestScore > 0 ? bestLang : "hinglish";
}

export function detectAllIndicLanguages(text: string): IndicLanguageId[] {
  const found = new Set<IndicLanguageId>();
  const lines = text.split(/\n+/);
  for (const line of lines) {
    if (!line.trim()) continue;
    const lower = line.toLowerCase();
    for (const s of SCRIPT_PATTERNS) {
      if (s.regex.test(line)) found.add(s.id);
    }
    for (const entry of ROMANIZED_MARKERS) {
      for (const token of entry.tokens) {
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp(`(?:^|\\b|\\s)${escaped}(?:$|\\b|\\s)`, "i").test(lower)) {
          found.add(entry.id);
          break;
        }
      }
    }
  }
  return found.size > 0 ? Array.from(found) : ["hinglish"];
}

export function formatLocalizedFollowUp(params: {
  stage: 1 | 2 | 3;
  recipient: string;
  taskId: string;
  taskText: string;
  deadlineIst: string;
  hoursToDeadline: number;
  upstreamOwner?: string | null;
  reason?: string;
  language?: string | null;
}): string {
  const lang = (params.language?.toLowerCase() ?? "hinglish") as IndicLanguageId;

  if (params.stage === 1) {
    switch (lang) {
      case "marathish":
        return `Hey ${params.recipient}, ${params.taskId} ("${params.taskText}") udya/due ${params.deadlineIst} paryant aahe (~${Math.round(params.hoursToDeadline)}h baaki). Kahi madat lagli tar sang!`;
      case "telgish":
        return `Hi ${params.recipient} garu, quick nudge: ${params.taskId} ("${params.taskText}") ${params.deadlineIst} lopu due undi (~${Math.round(params.hoursToDeadline)}h left). Emaina help kavala?`;
      case "tamilish":
        return `Hey ${params.recipient}, chinna reminder: ${params.taskId} ("${params.taskText}") ${params.deadlineIst}-kulla mudikkanum (~${Math.round(params.hoursToDeadline)}h irukku). Edhavadhu support venuma?`;
      case "kannadish":
        return `Hey ${params.recipient}, quick reminder: ${params.taskId} ("${params.taskText}") ${params.deadlineIst} olage due ide (~${Math.round(params.hoursToDeadline)}h ide). Enaadaru help beka?`;
      case "benglish":
        return `Hey ${params.recipient}, chhoto reminder: ${params.taskId} ("${params.taskText}") ${params.deadlineIst} er moddhe due (~${Math.round(params.hoursToDeadline)}h baki). Kono help lagle bolo!`;
      case "gujlish":
        return `Hey ${params.recipient}, quick nudge: ${params.taskId} ("${params.taskText}") ${params.deadlineIst} sudhi ma due chhe (~${Math.round(params.hoursToDeadline)}h baaki). Koi madad joie?`;
      case "manglish":
        return `Hey ${params.recipient}, cheriyoru reminder: ${params.taskId} ("${params.taskText}") ${params.deadlineIst} akam due aanu (~${Math.round(params.hoursToDeadline)}h left). Enthayalum help veno?`;
      default:
        return `Quick nudge ${params.recipient}: ${params.taskId} ("${params.taskText}") is due ${params.deadlineIst} (~${Math.round(params.hoursToDeadline)}h left). Kuch help chahiye?`;
    }
  }

  if (params.stage === 2) {
    switch (lang) {
      case "marathish":
        return `Hi ${params.recipient}, ${params.taskId} ("${params.taskText}") chi ${params.deadlineIst} deadline aali aahe. Unblock karayla kahi help havi aahe ka?`;
      case "telgish":
        return `Hi ${params.recipient} garu, ${params.taskId} ("${params.taskText}") ${params.deadlineIst} deadline reach ayindi. Unblock cheyadaniki emaina help kavala?`;
      case "tamilish":
        return `Hi ${params.recipient}, ${params.taskId} ("${params.taskText}") ${params.deadlineIst} deadline vandhuduchu. Unblock panna edhavadhu help thevaiya?`;
      case "kannadish":
        return `Hi ${params.recipient}, ${params.taskId} ("${params.taskText}") ${params.deadlineIst} deadline aagide. Unblock maadoke enaadaru help beka?`;
      case "benglish":
        return `Hi ${params.recipient}, ${params.taskId} ("${params.taskText}") er ${params.deadlineIst} deadline chole esheche. Unblock korte kono help lagbe?`;
      default:
        return `Hi ${params.recipient}, ${params.taskId} ("${params.taskText}") hit its ${params.deadlineIst} deadline. Need anything to unblock or ship?`;
    }
  }

  return `Heads-up ${params.recipient}: upstream ${params.taskId} (${params.upstreamOwner ?? "Owner"}) may impact your dependent task — ${params.reason ?? "Upstream delay"}.`;
}
