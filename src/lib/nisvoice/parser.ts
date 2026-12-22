import type {
  DuePrecision,
  IouDirection,
  ParsedActionDraft,
  ParseDropResult,
  PaymentMode,
  ReminderKind,
  SpendCategory,
  SpendDirection,
  SupportedCurrency,
} from './types.ts';

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const HINDI_DIGIT_WORDS: Record<string, number> = {
  ek: 1,
  aik: 1,
  do: 2,
  teen: 3,
  chaar: 4,
  char: 4,
  paanch: 5,
  panch: 5,
  chhe: 6,
  che: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  dus: 10,
  gyarah: 11,
  barah: 12,
  pandrah: 15,
  bees: 20,
  pachees: 25,
  tees: 30,
  chalis: 40,
  pachaas: 50,
  pachas: 50,
  saath: 60,
  sattar: 70,
  assi: 80,
  nabbe: 90,
};

function normalizeDevanagariDigits(text: string): string {
  return text.replace(/[\u0966-\u096F]/g, (ch) =>
    String(ch.charCodeAt(0) - 0x0966)
  );
}

const CATEGORY_RULES: Array<{ category: SpendCategory; keywords: RegExp }> = [
  {
    category: 'Transport & Fuel',
    keywords: /\b(petrol|diesel|fuel|cng|auto|rickshaw|cab|uber|ola|rapido|metro|bus|toll|parking|fastag|bhada)\b|(?:^|\s)(?:ऑटो|पेट्रोल|डीजल|टैक्सी|कैब|भाड़ा)(?=\s|$|[.,;!?])/i,
  },
  {
    category: 'Food & Dining',
    keywords: /\b(lunch|dinner|breakfast|brunch|snacks?|chai|tea|coffee|cafe|restaurant|swiggy|zomato|biryani|pizza|burger|meal|food|ice\s*cream|khana|khaana|nashta|naashta|mithai|khane)\b|(?:^|\s)(?:खाना|खाने|चाय|कॉफी|नाश्ता|मिठाई)(?=\s|$|[.,;!?])/i,
  },
  {
    category: 'Groceries',
    keywords: /\b(grocer(?:y|ies)|milk|bread|eggs?|veggies?|vegetables?|fruits?|blinkit|zepto|instamart|bigbasket|dmart|kirana|ration|doodh|dudh|sabzi|sabji|atta|chawal)\b|(?:^|\s)(?:किराना|राशन|दूध|सब्जी|आटा|चावल)(?=\s|$|[.,;!?])/i,
  },
  {
    category: 'Health & Meds',
    keywords: /\b(med(?:icine|s)?|pharmacy|apollo|1mg|doctor|clinic|hospital|tablet|pill|checkup|lab|dentist|physio|dawai|dava|dawa|ilaj)\b|(?:^|\s)(?:दवाई|दवा|डॉक्टर|अस्पताल|इलाज)(?=\s|$|[.,;!?])/i,
  },
  {
    category: 'Subscriptions',
    keywords: /\b(netflix|spotify|prime|youtube|hotstar|icloud|google\s*one|chatgpt|claude|notion|subscription|membership|ott|gym)\b/i,
  },
  {
    category: 'Bills & Utilities',
    keywords: /\b(bill|electricity|power|water|gas|cylinder|wifi|broadband|jio|airtel|vi|bsnl|recharge|rent|maintenance|emi|society|bijli|paani|kiraya|kiraaya)\b|(?:^|\s)(?:बिजली|पानी|किराया|बिल|रिचार्ज)(?=\s|$|[.,;!?])/i,
  },
  {
    category: 'Shopping',
    keywords: /\b(amazon|flipkart|myntra|ajio|meesho|shoes?|shirt|clothes|jeans|headphones?|earbuds?|charger|laptop|phone|bought|shopping|gift|kapde|samaan|khareeda|kharida)\b|(?:^|\s)(?:कपड़े|सामान|खरीदा|खरीदे|जूते)(?=\s|$|[.,;!?])/i,
  },
  {
    category: 'Entertainment',
    keywords: /\b(movie|cinema|pvr|inox|ticket|concert|game|bowling|outing)\b/i,
  },
  {
    category: 'Travel',
    keywords: /\b(flight|train|irctc|hotel|resort|booking|trip|vacation|airlines?|indigo|vistara|safar)\b/i,
  },
];

const NON_NAME_WORDS = new Set([
  'me',
  'i',
  'my',
  'mine',
  'you',
  'him',
  'her',
  'them',
  'us',
  'today',
  'tomorrow',
  'tonight',
  'yesterday',
  'kal',
  'parso',
  'parson',
  'aaj',
  'upi',
  'cash',
  'card',
  'bank',
  'for',
  'from',
  'to',
  'and',
  'aur',
  'the',
  'a',
  'an',
  'rs',
  'inr',
  'rupees',
  'rupaye',
  'rupaya',
  'rupiye',
  'rupaiya',
  'bucks',
  'sau',
  'hazaar',
  'hazar',
  'lunch',
  'dinner',
  'breakfast',
  'coffee',
  'chai',
  'petrol',
  'cab',
  'auto',
  'bill',
  'rent',
  'tickets',
  'groceries',
  'ka',
  'ke',
  'ki',
  'ko',
  'se',
  'par',
  'pe',
  'ne',
  'mein',
  'me',
  'hai',
  'hain',
  'tha',
  'thi',
  'udhaar',
  'udhar',
  'baaki',
  'baki',
  'dena',
  'dene',
  'lena',
  'lene',
  'diya',
  'diye',
  'liya',
  'liye',
  'karo',
  'karna',
  'saath',
  'sath',
  'maine',
  'mujhe',
]);

const CLAUSE_TRIGGER_START =
  /^(?:remind|remember|don'?t\s+forget|paid|spent|bought|ordered|booked|recharged|received|got|refund|earn(?:ed)?|sent|transferred|donated|credited|debited|gpay(?:ed)?|paytm(?:ed)?|phonepe(?:d)?|upi(?:'?d)?|split|owe|i\s+owe|lent|borrowed|gave|need\s+to|have\s+to|cancel|renew|call|pay|submit|check|book|visit|start(?:ed)?|wifi|gate|pin|otp|locker|note\b|kal\b|parso\b|parson\b|aaj\b|agle\s+hafte\b|subah\b|shaam\b|sham\b|raat\s+ko\b|yaad\s+(?:rakhna|dilana)|note\s+karo\b|[A-Z][a-z]+\s+(?:owes|lent|borrowed|paid|gave|ko|se|par|pe)\b)/i;

const PROTECT_TIME_OR_DURATION_PATTERN =
  /\b(?:(?:shaam|sham|subah|dopahar|raat(?:\s+ko)?)\s+\d{1,2}(?::\d{2})?(?:\s*(?:baje|ko))?|\d{1,2}(?::\d{2})?\s*(?:am|pm|baje)|\d{1,2}:\d{2}\s*(?:am|pm)?|in\s+\d+\s*(?:mins?|minutes?|hrs?|hours?|days?|weeks?|months?|years?)|\d+[-\s]+(?:day|days|week|weeks|month|months|year|years)\s*(?:free\s*)?(?:trial|warranty|guarantee|return(?:\s+window)?|exchange)|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d{4}[/-]\d{1,2}[/-]\d{1,2}|\d+\s*ways)\b/gi;

const PROTECT_CONTEXTUAL_YEAR_PATTERN =
  /\b(?:(?:in|year|since|until|till)\s+(?:19|20)\d{2}|(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)(?:\s+\d{1,2}(?:st|nd|rd|th)?)?,?\s+(?:19|20)\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december),?\s+(?:19|20)\d{2})\b/gi;

const IDENTIFIER_NUMBER_PATTERN =
  /\b(?:(?:gate\s*code|door\s*code|pin(?:\s*code)?|otp|pass(?:word|code|phrase)?|locker(?:\s*(?:no\.?|number|code|pin|#|:))?|ext(?:ension)?|order\s*(?:id|no\.?|number)|ref(?:erence)?(?:\s*(?:id|no\.?|number))?|ending(?:\s*in)?|pnr)(?:\s*[:#=-]\s*|\s+(?:is\b\s*)?)\d+(?:\.\d+)?|(?:flat|room|floor|seat|train|flight|order)\s*(?:[:#=-]|no\.?|number)\s*[a-zA-Z]*\d+(?:\.\d+)?|flight\s+(?:[a-zA-Z]{2}|[a-zA-Z]\d|\d[a-zA-Z])[-\s]*\d+)\b/gi;

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function titleCaseWord(word: string): string {
  if (!word) return '';
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function cleanPersonName(raw: string): string {
  const cleaned = raw
    .replace(/[^\p{L}\p{N}\s'.-]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0 && !NON_NAME_WORDS.has(token.toLowerCase()));
  if (cleaned.length === 0) return '';
  return cleaned.slice(0, 2).map(titleCaseWord).join(' ');
}

function normalizeClauseSpacing(input: string): string {
  return input.replace(/\s+/g, ' ').trim();
}

export function splitIntoClauses(rawText: string): string[] {
  const bounded = rawText.slice(0, 4000);
  const normalized = bounded.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // Protect honorific/currency periods & decimals without regex lookbehinds (safe for iOS <16.4 WebKit)
  const masked = normalized
    .replace(/\b(Rs|Mr|Ms|Mrs|Dr)\.(\s|$)/gi, '$1\uE001$2')
    .replace(/(\d)\.(\d)/g, '$1\uE002$2');

  const primaryChunks = masked
    .split(/\n+|;+|\.(?=\s|$)/g)
    .map((chunk) =>
      chunk.replace(/\uE001/g, '.').replace(/\uE002/g, '.').trim()
    )
    .filter(Boolean);

  const commaSplitChunks: string[] = [];
  for (const chunk of primaryChunks) {
    // Preserve both Western (1,200) and Indian lakh/crore (1,00,000 / 12,34,567) number groupings
    const parts = chunk
      .split(/\s*,\s*(?!\d{3}\b|(?:\d{2},)+\d{3}\b)/)
      .map((part) => part.trim())
      .filter(Boolean);

    // Re-attach bare recipient names inside "split ... with Aman, Riya"
    for (const part of parts) {
      const prev = commaSplitChunks[commaSplitChunks.length - 1];
      const partMoney = extractMoneyAmount(part);
      if (
        prev &&
        /\bsplit\b/i.test(prev) &&
        /\bwith\b/i.test(prev) &&
        !/\d/.test(part) &&
        partMoney.amount === null &&
        !partMoney.rejectedNegative &&
        !CLAUSE_TRIGGER_START.test(part) &&
        part.split(/\s+/).length <= 10
      ) {
        commaSplitChunks[commaSplitChunks.length - 1] = `${prev}, ${part}`;
      } else {
        commaSplitChunks.push(part);
      }
    }
  }

  // Step 2: Split on " also ", " plus ", " then ", " phir ", or action-separating " and " / " aur "
  const finalClauses: string[] = [];
  for (const chunk of commaSplitChunks) {
    const subParts = chunk.split(/\s+(?:also|plus|then|phir|fir)\s+/i);
    for (const sub of subParts) {
      const andTokens = sub.split(/\s+(?:and|aur)\s+/i);
      const mergedAnd: string[] = [];
      for (let i = 0; i < andTokens.length; i++) {
        const piece = andTokens[i].trim();
        if (!piece) continue;
        if (i === 0) {
          mergedAnd.push(piece);
          continue;
        }
        const prev = mergedAnd[mergedAnd.length - 1];
        const pieceMoney = extractMoneyAmount(piece);
        const prevHasSplitList =
          /\bsplit\b.*\bwith\b/i.test(prev) &&
          !/\d/.test(normalizeDevanagariDigits(piece)) &&
          pieceMoney.amount === null &&
          !pieceMoney.rejectedNegative &&
          piece.split(/\s+/).length <= 10;
        const looksLikeIndependentAction = CLAUSE_TRIGGER_START.test(piece);
        if (!prevHasSplitList && looksLikeIndependentAction) {
          mergedAnd.push(piece);
        } else {
          mergedAnd[mergedAnd.length - 1] = `${prev} and ${piece}`;
        }
      }
      for (const item of mergedAnd) {
        const clean = normalizeClauseSpacing(item);
        if (clean) finalClauses.push(clean);
      }
    }
  }

  return finalClauses;
}

export interface ExtractedMoneyResult {
  amount: number | null;
  matchedText: string | null;
  isExplicitCurrency: boolean;
  currency?: SupportedCurrency;
  rejectedNegative?: boolean;
}

export function extractMoneyAmount(clause: string): ExtractedMoneyResult {
  const norm = normalizeDevanagariDigits(clause);

  // 0. Reject explicit negative monetary amounts whether '-' precedes or follows currency symbol
  const negativeMatch = norm.match(
    /(?:^|[\s(])(?:-\s*(?:₹|rs\.?|inr|\$|€|£|aed\b)?|(?:₹|rs\.?|inr|\$|€|£|\baed)\s*-)\s*\d[\d,]*(?:\.\d{1,2})?(?!(?:day|days|week|weeks|month|months|year|years)\b)/i
  );
  if (negativeMatch) {
    return {
      amount: null,
      matchedText: negativeMatch[0].trim(),
      isExplicitCurrency: false,
      rejectedNegative: true,
    };
  }

  // 1. Explicit currency prefixes/suffixes always win and capture explicit currency when present
  const explicitPatterns: Array<{ pattern: RegExp; currency?: SupportedCurrency; multiplier?: number }> = [
    { pattern: /(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d{1,2})?)\s*([kl])?\b/i, currency: 'INR' },
    { pattern: /(?:\$|\busd)\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k)?\b/i, currency: 'USD' },
    { pattern: /(?:€|\beur)\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k)?\b/i, currency: 'EUR' },
    { pattern: /(?:£|\bgbp)\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k)?\b/i, currency: 'GBP' },
    { pattern: /\baed\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k)?\b/i, currency: 'AED' },
    { pattern: /\b(\d+(?:\.\d{1,2})?)\s*sau(?:\s+(?:rupaye|rupaya|rupiye|rupaiya|rupees?|rs\.?|inr|रुपये|रुपए|रुपया))?(?=\s|$|[.,;!?])/i, currency: 'INR', multiplier: 100 },
    { pattern: /\b(\d+(?:\.\d{1,2})?)\s*(?:hazaar|hazar)(?:\s+(?:rupaye|rupaya|rupiye|rupaiya|rupees?|rs\.?|inr|रुपये|रुपए|रुपया))?(?=\s|$|[.,;!?])/i, currency: 'INR', multiplier: 1000 },
    { pattern: /\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:\/-|rupees?|rupaye|rupaya|rupiye|rupaiya|rs\.?|inr)\b/i, currency: 'INR' },
    { pattern: /(?:^|\s)(\d[\d,]*(?:\.\d{1,2})?)\s*(?:रुपये|रुपए|रुपया)(?=\s|$|[.,;!?])/i, currency: 'INR' },
    { pattern: /\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:usd|dollars?)\b/i, currency: 'USD' },
    { pattern: /\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:eur|euros?)\b/i, currency: 'EUR' },
    { pattern: /\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:gbp|pounds?)\b/i, currency: 'GBP' },
    { pattern: /\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:aed|dirhams?)\b/i, currency: 'AED' },
    { pattern: /\b(\d+(?:\.\d{1,2})?)\s*k\b/i },
    { pattern: /\b(\d+(?:\.\d{1,2})?)\s*(?:lakh|lac)\b/i, currency: 'INR' },
    { pattern: /\b(\d[\d,]*(?:\.\d{1,2})?)\s*bucks\b/i },
  ];

  for (const { pattern, currency, multiplier: presetMultiplier } of explicitPatterns) {
    const match = norm.match(pattern);
    if (match) {
      const numeric = Number(match[1].replace(/,/g, ''));
      if (Number.isFinite(numeric) && numeric > 0) {
        const suffix = (match[2] || match[0]).toLowerCase();
        let multiplier = presetMultiplier ?? 1;
        if (multiplier === 1) {
          if (/\b\d+(?:\.\d+)?\s*k\b/i.test(match[0]) || suffix === 'k') multiplier = 1000;
          else if (/\b(?:lakh|lac)\b/i.test(match[0]) || suffix === 'l') multiplier = 100000;
        }
        return {
          amount: roundMoney(numeric * multiplier),
          matchedText: match[0].trim(),
          isExplicitCurrency: true,
          ...(currency ? { currency } : {}),
        };
      }
    }
  }

  // 1b. Hindi word amounts ("paanch sau", "do hazaar", "sau rupaye", "hazaar rupaye")
  const hindiWordMulti = norm.match(
    /\b(ek|aik|do|teen|chaar|char|paanch|panch|chhe|che|saat|aath|nau|das|dus|gyarah|barah|pandrah|bees|pachees|tees|chalis|pachaas|pachas|saath|sattar|assi|nabbe)\s+(sau|hazaar|hazar)(?:\s+(?:rupaye|rupaya|rupiye|rupaiya|rupees?|rs\.?|inr))?\b/i
  );
  if (hindiWordMulti) {
    const base = HINDI_DIGIT_WORDS[hindiWordMulti[1].toLowerCase()];
    const unit = hindiWordMulti[2].toLowerCase() === 'sau' ? 100 : 1000;
    if (base) {
      return {
        amount: roundMoney(base * unit),
        matchedText: hindiWordMulti[0],
        isExplicitCurrency: true,
        currency: 'INR',
      };
    }
  }
  const bareHindiCurrencyWord = norm.match(
    /\b(sau|hazaar|hazar)\s+(?:rupaye|rupaya|rupiye|rupaiya|rupees?|rs\.?|inr)\b/i
  );
  if (bareHindiCurrencyWord) {
    const amt = bareHindiCurrencyWord[1].toLowerCase() === 'sau' ? 100 : 1000;
    return {
      amount: amt,
      matchedText: bareHindiCurrencyWord[0],
      isExplicitCurrency: true,
      currency: 'INR',
    };
  }

  // 2. Strip dates, contextual calendar years, times, durations, and PIN/code numbers before bare numbers
  const stripped = norm
    .replace(IDENTIFIER_NUMBER_PATTERN, ' ')
    .replace(PROTECT_CONTEXTUAL_YEAR_PATTERN, ' ')
    .replace(PROTECT_TIME_OR_DURATION_PATTERN, ' ')
    .replace(/\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/gi, ' ')
    .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}\b/gi, ' ')
    .replace(/(?:^|\s)\d{1,2}(?::\d{2})?\s*बजे(?=\s|$|[.,;!?])/gi, ' ');

  const bareMatch = stripped.match(/\b(\d[\d,]*(?:\.\d{1,2})?)\b/);
  if (bareMatch) {
    const numeric = Number(bareMatch[1].replace(/,/g, ''));
    if (Number.isFinite(numeric) && numeric > 0 && numeric < 100_000_000) {
      return {
        amount: roundMoney(numeric),
        matchedText: bareMatch[0],
        isExplicitCurrency: false,
      };
    }
  }

  return { amount: null, matchedText: null, isExplicitCurrency: false };
}

export function extractPaymentMode(clause: string): PaymentMode {
  if (/\b(upi|gpay|google\s*pay|phonepe|paytm|bhim)\b/i.test(clause)) return 'upi';
  if (/\b(credit\s*card|debit\s*card|card|visa|mastercard|rupay|amex)\b/i.test(clause)) return 'card';
  if (/\b(cash|wallet)\b/i.test(clause)) return 'cash';
  if (/\b(neft|imps|rtgs|net\s*banking|bank\s*transfer|account)\b/i.test(clause)) return 'bank';
  return 'other';
}

export function inferSpendCategory(clause: string, direction: SpendDirection): SpendCategory {
  if (direction === 'income') return 'Income';
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.test(clause)) return rule.category;
  }
  return 'Other';
}

export interface ParsedDateResult {
  dueAt: string;
  precision: DuePrecision;
  matched: boolean;
  invalidDate?: string;
}

function isValidCalendarDate(
  year: number,
  monthZeroBased: number,
  day: number
): boolean {
  const probe = new Date(year, monthZeroBased, day);
  return (
    probe.getFullYear() === year &&
    probe.getMonth() === monthZeroBased &&
    probe.getDate() === day
  );
}

export function resolveDateTime(clause: string, now: Date): ParsedDateResult {
  const norm = normalizeDevanagariDigits(clause);
  const target = new Date(now.getTime());
  let dateMatched = false;
  let timeMatched = false;
  let precision: DuePrecision = 'date_only';

  // Relative offset: "in 2 hours", "in 30 mins", "in 5 days", "in 2 weeks", "in 3 months"
  const relMatch = norm.match(/\bin\s+(\d+)\s*(mins?|minutes?|hrs?|hours?|days?|weeks?|months?|years?)\b/i);
  if (relMatch) {
    const qty = Number(relMatch[1]);
    const unit = relMatch[2].toLowerCase();
    if (unit.startsWith('min')) {
      target.setMinutes(target.getMinutes() + qty);
      return { dueAt: target.toISOString(), precision: 'exact_time', matched: true };
    }
    if (unit.startsWith('hr') || unit.startsWith('hour')) {
      target.setHours(target.getHours() + qty);
      return { dueAt: target.toISOString(), precision: 'exact_time', matched: true };
    }
    if (unit.startsWith('day')) {
      target.setDate(target.getDate() + qty);
      dateMatched = true;
    } else if (unit.startsWith('week')) {
      target.setDate(target.getDate() + qty * 7);
      dateMatched = true;
    } else if (unit.startsWith('month')) {
      target.setMonth(target.getMonth() + qty);
      dateMatched = true;
    } else if (unit.startsWith('year')) {
      target.setFullYear(target.getFullYear() + qty);
      dateMatched = true;
    }
  }

  // Duration pattern: "7 day trial", "30-day free trial", "1 year warranty", "6 month guarantee"
  const durMatch = norm.match(/\b(\d+)[-\s]+(day|days|week|weeks|month|months|year|years)\s*(?:free\s*)?(?:trial|warranty|guarantee|return(?:\s+window)?|exchange)\b/i);
  if (!dateMatched && durMatch) {
    const qty = Number(durMatch[1]);
    const unit = durMatch[2].toLowerCase();
    if (unit.startsWith('day')) target.setDate(target.getDate() + qty);
    else if (unit.startsWith('week')) target.setDate(target.getDate() + qty * 7);
    else if (unit.startsWith('month')) target.setMonth(target.getMonth() + qty);
    else if (unit.startsWith('year')) target.setFullYear(target.getFullYear() + qty);
    dateMatched = true;
    precision = 'duration_end';
  }

  // Explicit day keywords (English + Hindi/Hinglish)
  if (!dateMatched) {
    if (/\b(?:day\s+after\s+tomorrow|parso|parson)\b/i.test(norm) || /(?:^|\s)परसों(?=\s|$|[.,;!?])/.test(norm)) {
      target.setDate(target.getDate() + 2);
      dateMatched = true;
    } else if (/\bagle\s+hafte\b/i.test(norm) || /(?:^|\s)अगले\s+हफ्ते(?=\s|$|[.,;!?])/.test(norm)) {
      target.setDate(target.getDate() + 7);
      dateMatched = true;
    } else if (/\b(?:tomorrow|tmrw|tmw|kal)\b/i.test(norm) || /(?:^|\s)कल(?=\s|$|[.,;!?])/.test(norm)) {
      target.setDate(target.getDate() + 1);
      dateMatched = true;
    } else if (/\b(?:tonight|aaj\s+raat(?:\s+ko)?)\b/i.test(norm) || /(?:^|\s)आज\s+रात(?:\s+को)?(?=\s|$|[.,;!?])/.test(norm)) {
      target.setHours(21, 0, 0, 0);
      dateMatched = true;
      timeMatched = true;
      precision = 'exact_time';
    } else if (/\b(?:today|aaj)\b/i.test(norm) || /(?:^|\s)आज(?=\s|$|[.,;!?])/.test(norm)) {
      dateMatched = true;
    }
  }

  // Explicit DD/MM or "20 Dec" / "Dec 20"
  if (!dateMatched) {
    const dmy = norm.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
    if (dmy) {
      const day = Number(dmy[1]);
      const month = Number(dmy[2]) - 1;
      const year = dmy[3] ? (dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3])) : target.getFullYear();
      if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
        if (!isValidCalendarDate(year, month, day)) {
          return {
            dueAt: target.toISOString(),
            precision,
            matched: false,
            invalidDate: dmy[0],
          };
        }
        target.setFullYear(year, month, day);
        if (!dmy[3] && target.getTime() < now.getTime() - 86_400_000) {
          target.setFullYear(year + 1);
        }
        dateMatched = true;
      } else {
        return {
          dueAt: target.toISOString(),
          precision,
          matched: false,
          invalidDate: dmy[0],
        };
      }
    }
  }

  if (!dateMatched) {
    const namedDate = clause.match(
      /\b(?:(\d{1,2})(?:st|nd|rd|th)?\s+(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)|(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+(\d{1,2})(?:st|nd|rd|th)?)\b/i
    );
    if (namedDate) {
      const day = Number(namedDate[1] ?? namedDate[4]);
      const monthKey = (namedDate[2] ?? namedDate[3]).toLowerCase();
      const month = MONTHS[monthKey];
      if (month !== undefined && day >= 1 && day <= 31) {
        const year = target.getFullYear();
        if (!isValidCalendarDate(year, month, day)) {
          return {
            dueAt: target.toISOString(),
            precision,
            matched: false,
            invalidDate: namedDate[0],
          };
        }
        target.setMonth(month, day);
        if (target.getTime() < now.getTime() - 86_400_000) {
          target.setFullYear(year + 1);
        }
        dateMatched = true;
      }
    }
  }

  // Weekday ("Friday", "this Monday", "next Monday")
  if (!dateMatched) {
    const wdMatch = clause.match(/\b(?:(this|next)\s+)?(sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thurs|friday|fri|saturday|sat)\b/i);
    if (wdMatch) {
      const forceNext = wdMatch[1]?.toLowerCase() === 'next';
      const wantedDay = WEEKDAYS[wdMatch[2].toLowerCase()];
      const currentDay = target.getDay();
      let delta = (wantedDay - currentDay + 7) % 7;
      if (delta === 0) {
        delta = 7;
      } else if (forceNext) {
        // Consistently advance 7 days beyond the immediate upcoming occurrence regardless of Sun=0 wrap-around
        delta += 7;
      }
      target.setDate(target.getDate() + delta);
      dateMatched = true;
    }
  }

  // Clock time ("6pm", "6:30 pm", "18:00", "24:00", "shaam 6 baje", "subah 8 baje", "6 baje", "६ बजे")
  const clockMatch =
    norm.match(/\b(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) ??
    norm.match(/\b(?:at\s*)?(24(?=:00)|[01]?\d|2[0-3]):([0-5]\d)\b/i);
  const hindiClockMatch = !clockMatch
    ? norm.match(/\b(?:(shaam|sham|saam|subah|dopahar|raat(?:\s+ko)?)\s+)?(\d{1,2})(?::(\d{2}))?\s*baje\b/i) ??
      norm.match(/\b(shaam|sham|saam|subah|dopahar|raat(?:\s+ko)?)\s+(\d{1,2})(?::(\d{2}))?(?:\s*ko)?\b/i) ??
      norm.match(/(?:^|\s)(?:(शाम|सुबह|दोपहर|रात(?:\s+को)?)\s+)?(\d{1,2})(?::(\d{2}))?\s*बजे(?=\s|$|[.,;!?])/)
    : null;

  if (clockMatch) {
    let hours = Number(clockMatch[1]);
    const minutes = clockMatch[2] ? Number(clockMatch[2]) : 0;
    const meridiem = clockMatch[3]?.toLowerCase();
    if (meridiem === 'pm' && hours < 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;
    if (
      (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) ||
      (hours === 24 && minutes === 0)
    ) {
      target.setHours(hours, minutes, 0, 0);
      timeMatched = true;
      precision = 'exact_time';
      if (!dateMatched && target.getTime() <= now.getTime()) {
        target.setDate(target.getDate() + 1);
      }
    }
  } else if (hindiClockMatch) {
    const todHint = (hindiClockMatch[1] || '').toLowerCase();
    let hours = Number(hindiClockMatch[2]);
    const minutes = hindiClockMatch[3] ? Number(hindiClockMatch[3]) : 0;
    const hasPmWord =
      /^(?:shaam|sham|saam|dopahar|raat|शाम|दोपहर|रात)/.test(todHint) ||
      /\b(?:shaam|sham|saam|dopahar|raat)\b/i.test(norm) ||
      /शाम|दोपहर|रात/.test(norm);
    const hasAmWord = /^(?:subah|सुबह)/.test(todHint) || /\bsubah\b/i.test(norm) || /सुबह/.test(norm);
    if (hasPmWord && hours >= 1 && hours < 12) {
      hours += 12;
    } else if (hasAmWord && hours === 12) {
      hours = 0;
    }
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      target.setHours(hours, minutes, 0, 0);
      timeMatched = true;
      precision = 'exact_time';
      if (!dateMatched && target.getTime() <= now.getTime()) {
        target.setDate(target.getDate() + 1);
      }
    }
  } else if (!timeMatched) {
    if (/\b(?:morning|subah)\b/i.test(norm) || /सुबह/.test(norm)) {
      target.setHours(9, 0, 0, 0);
      timeMatched = true;
      precision = 'exact_time';
    } else if (/\bnoon\b/i.test(norm)) {
      target.setHours(12, 0, 0, 0);
      timeMatched = true;
      precision = 'exact_time';
    } else if (/\b(?:afternoon|dopahar)\b/i.test(norm) || /दोपहर/.test(norm)) {
      target.setHours(14, 0, 0, 0);
      timeMatched = true;
      precision = 'exact_time';
    } else if (/\b(?:evening|shaam|sham|saam)\b/i.test(norm) || /शाम/.test(norm)) {
      target.setHours(18, 0, 0, 0);
      timeMatched = true;
      precision = 'exact_time';
    } else if (/\b(?:night|raat(?:\s+ko)?)\b/i.test(norm) || /रात/.test(norm)) {
      target.setHours(21, 0, 0, 0);
      timeMatched = true;
      precision = 'exact_time';
    } else if (dateMatched) {
      target.setHours(9, 0, 0, 0);
    } else {
      // No date or clock time mentioned -> default 1 hour from now
      target.setHours(target.getHours() + 1, 0, 0, 0);
    }
  }

  return {
    dueAt: target.toISOString(),
    precision,
    matched: dateMatched || timeMatched,
  };
}

export function computeAlertOffsets(kind: ReminderKind, precision: DuePrecision): number[] {
  if (kind === 'trial_exit') return [48, 12, 0];
  if (kind === 'warranty_expiry') return [168, 48, 0];
  if (kind === 'bill_due') return [48, 0];
  return precision === 'exact_time' ? [0] : [2, 0];
}

function tryParseSplitDrafts(
  clause: string,
  amount: number,
  currency?: SupportedCurrency
): ParsedActionDraft[] | null {
  if (!/\bsplit\b/i.test(clause) && !/\bbaant/i.test(clause)) return null;

  const withMatch =
    clause.match(/\bwith\s+(.+)$/i) ??
    clause.match(/(.+?)\s+ke\s+(?:saath|sath)\b/i);
  if (!withMatch) return null;

  const afterWithReasonMatch = withMatch[1].match(/\bfor\s+([^,]+?)(?=\s*(?:,|\band\b|\baur\b|\bvia\b|\bon\b|$))/i);
  const namesRaw = withMatch[1]
    .replace(/\bequally\b/gi, '')
    .replace(/\b(?:for|via|on)\s+[^,]+?(?=\s*(?:,|\band\b|\baur\b|$))/gi, '')
    .trim();

  const people = namesRaw
    .split(/,|\band\b|\baur\b/i)
    .map((segment) => cleanPersonName(segment))
    .filter(Boolean);

  if (people.length === 0) return null;

  const waysMatch = clause.match(/\b(\d+)\s*ways?\b/i);
  const totalParticipants = waysMatch ? Math.max(Number(waysMatch[1]), people.length + 1) : people.length + 1;
  const share = roundMoney(amount / totalParticipants);

  // Extract clean note after amount before "with", or fallback to "for <reason>" after "with"
  const notePart = clause
    .replace(/\bsplit\b/i, '')
    .replace(/\b\d+\s*ways?\b/gi, '')
    .replace(/\bwith\s+.+$/i, '')
    .replace(/(?:₹|rs\.?|inr|\$|€|£|\baed\b|\busd\b|\beur\b|\bgbp\b)?\s*\d[\d,]*(?:\.\d{1,2})?\s*[kl]?(?:\/-|rupees?|bucks|dollars?|euros?|pounds?|dirhams?|usd|eur|gbp|aed)?/gi, '')
    .replace(/\bfor\s+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const resolvedNote = notePart || afterWithReasonMatch?.[1]?.trim() || 'Split expense';

  return people.map((person) => ({
    kind: 'iou' as const,
    person,
    direction: 'owed_to_me' as const,
    amount: share,
    ...(currency ? { currency } : {}),
    note: resolvedNote,
    confidence: 0.94,
    rawClause: clause,
  }));
}

function tryParseSingleIou(
  clause: string,
  amount: number,
  currency?: SupportedCurrency
): ParsedActionDraft | null {
  let person = '';
  let direction: IouDirection | null = null;

  // Pattern A: "<Name> owes me ..."
  const owesMeMatch = clause.match(/^(.+?)\s+owes?\s+(?:me|us)\b/i) ?? clause.match(/\b([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+owes?\s+(?:me|us)\b/i);
  if (owesMeMatch) {
    person = cleanPersonName(owesMeMatch[1]);
    direction = 'owed_to_me';
  }

  // Pattern B: "I owe <Name> ..." / "owe <Name> ..."
  if (!direction) {
    const iOweMatch = clause.match(/\b(?:i\s+)?owe\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\b/i);
    if (iOweMatch) {
      person = cleanPersonName(iOweMatch[1]);
      direction = 'i_owe';
    }
  }

  // Pattern C: "borrowed <amt> from <Name>" / "took <amt> from <Name>"
  if (!direction) {
    const borrowedFrom = clause.match(/\b(?:borrowed|took)\b.*?\bfrom\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/i);
    if (borrowedFrom) {
      person = cleanPersonName(borrowedFrom[1]);
      direction = 'i_owe';
    }
  }

  // Pattern D: "<Name> borrowed ..." or "lent <amt> to <Name>" or "paid <amt> for <Name>"
  if (!direction) {
    const theyBorrowed = clause.match(/^([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+(?:borrowed|took)\b/i);
    const lentTo = clause.match(/\b(?:lent|loaned)\b.*?\bto\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/i);
    const paidFor = clause.match(/\b(?:[Pp]aid|[Cc]overed)\b.*?\bfor\s+([A-Z][a-zA-Z]+)\b/);
    const getFrom = clause.match(/\b(?:get|collect|receive)\b.*?\bfrom\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/i);
    const giveTo = clause.match(/\b(?:need\s+to\s+(?:pay|give)|give|return)\b.*?\bto\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/i);

    if (theyBorrowed) {
      person = cleanPersonName(theyBorrowed[1]);
      direction = 'owed_to_me';
    } else if (lentTo) {
      person = cleanPersonName(lentTo[1]);
      direction = 'owed_to_me';
    } else if (paidFor) {
      const candidate = cleanPersonName(paidFor[1]);
      const isMerchantOrCategory = CATEGORY_RULES.some((rule) =>
        rule.keywords.test(paidFor[1])
      );
      if (candidate && !isMerchantOrCategory) {
        person = candidate;
        direction = 'owed_to_me';
      }
    } else if (getFrom) {
      person = cleanPersonName(getFrom[1]);
      direction = 'owed_to_me';
    } else if (giveTo) {
      person = cleanPersonName(giveTo[1]);
      direction = 'i_owe';
    }
  }

  // Pattern E (Hinglish): udhaar / baaki / lena hai / dena hai
  if (!direction) {
    const hindiGetFrom = clause.match(
      /^([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+se\b.*?\b(?:lena\s+hai|lene\s+hain|baaki\s+hai|baki\s+hai|udhaar\s+lena|udhar\s+lena)\b/i
    );
    const hindiUdhaarOwedByMe = clause.match(
      /^([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+se\b.*?\b(?:udhaar|udhar)\b/i
    );
    const hindiGiveTo = clause.match(
      /^(?:mujhe\s+)?([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+ko\b.*?\b(?:dena\s+hai|dene\s+hain|baaki\s+hai|baki\s+hai)\b/i
    );
    const hindiOwedOnPerson = clause.match(
      /^([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+(?:par|pe)\b.*?\b(?:udhaar|udhar|baaki|baki)\b/i
    );
    const hindiLentTo = clause.match(
      /^(?:maine\s+)?([a-zA-Z]+(?:\s+[a-zA-Z]+)?)\s+ko\b.*?\b(?:udhaar|udhar)\s+(?:diya|diye|di)\b/i
    );

    if (hindiGetFrom) {
      person = cleanPersonName(hindiGetFrom[1]);
      direction = 'owed_to_me';
    } else if (hindiUdhaarOwedByMe) {
      person = cleanPersonName(hindiUdhaarOwedByMe[1]);
      direction = 'i_owe';
    } else if (hindiGiveTo) {
      person = cleanPersonName(hindiGiveTo[1]);
      direction = 'i_owe';
    } else if (hindiOwedOnPerson) {
      person = cleanPersonName(hindiOwedOnPerson[1]);
      direction = 'owed_to_me';
    } else if (hindiLentTo) {
      person = cleanPersonName(hindiLentTo[1]);
      direction = 'owed_to_me';
    }
  }

  if (!direction || !person) return null;

  const forNote = clause.match(/\bfor\s+(.+)$/i)?.[1]?.trim() ?? '';
  const hindiReasonNote = !forNote
    ? (clause
        .match(/\b(?:udhaar|udhar|baaki|baki|dena|lena)(?:\s+(?:hai|hain|diya|liye|liya))?\s+(.+?)(?:\s+(?:ka|ke|ki))?\s*$/i)?.[1]
        ?.trim() ??
        clause
          .match(/\b([a-zA-Z-]+(?:\s+[a-zA-Z-]+)?)\s+(?:ka|ke|ki)\s*$/i)?.[1]
          ?.trim() ??
        '')
    : '';
  const rawExtractedNote = forNote || hindiReasonNote;
  const cleanedNote =
    rawExtractedNote && rawExtractedNote.toLowerCase() !== person.toLowerCase()
      ? rawExtractedNote.replace(/^(?:the|my)\s+/i, '')
      : 'Shared item';

  return {
    kind: 'iou',
    person,
    direction,
    amount,
    ...(currency ? { currency } : {}),
    note: cleanedNote,
    confidence: 0.92,
    rawClause: clause,
  };
}

function cleanReminderTitle(clause: string, kind: ReminderKind): string {
  let title = normalizeDevanagariDigits(clause)
    .replace(/^(?:please\s+)?(?:remind\s+me\s+(?:to\s+)?|remember\s+(?:to\s+)?|don'?t\s+forget\s+(?:to\s+)?|todo\s*:?\s*|need\s+to\s+|have\s+to\s+|yaad\s+dilana\s+(?:ki\s+)?|bata\s+dena\s+(?:ki\s+)?)/i, '')
    .replace(/\b(?:at\s*)?\d{1,2}(?::\d{2})?\s*(?:am|pm|baje)\b/gi, '')
    .replace(/(?:^|\s)\d{1,2}(?::\d{2})?\s*बजे(?=\s|$|[.,;!?])/g, ' ')
    .replace(/\b(?:at\s*)?(?:24:00|(?:[01]?\d|2[0-3]):[0-5]\d)\b/gi, '')
    .replace(/\b(?:day\s+after\s+tomorrow|tomorrow|tmrw|tmw|tonight|today|parso|parson|kal|aaj|agle\s+hafte|subah|dopahar|shaam|sham|saam|raat\s+ko|raat)\b/gi, '')
    .replace(/(?:^|\s)(?:परसों|कल|आज|अगले\s+हफ्ते|सुबह|दोपहर|शाम|रात\s+को|रात)(?=\s|$|[.,;!?])/g, ' ')
    .replace(/\b(?:(?:on|this|next)\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|wed|thu|fri|sat)\b/gi, '')
    .replace(/\bin\s+\d+\s*(?:mins?|minutes?|hrs?|hours?|days?|weeks?|months?|years?)\b/gi, '')
    .replace(/\b(?:on|by|before)\s+\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/gi, '')
    .replace(/\b(?:on|by|before)\s+(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\w*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\w*\s+\d{1,2}(?:st|nd|rd|th)?)\b/gi, '')
    .replace(/\b(?:ends?|ko)\s*$/i, '')
    .replace(/^\s*ko\b/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title) {
    title = kind === 'trial_exit' ? 'Cancel subscription trial' : kind === 'warranty_expiry' ? 'Warranty expires' : 'Follow up';
  }
  if (kind === 'trial_exit' && !/\bcancel\b/i.test(title)) {
    title = `Cancel ${title.replace(/^started\s+/i, '')}`;
  }
  return title.charAt(0).toUpperCase() + title.slice(1);
}

function detectReminderKind(clause: string): ReminderKind | null {
  const norm = normalizeDevanagariDigits(clause);
  if (/\b(?:free\s*)?trial\b|\bauto[-\s]?debit\b|\bautopay\b/i.test(norm) || /\bcancel\b.*\b(netflix|prime|spotify|youtube|hotstar|trial|subscription|membership|plan|trial)\b/i.test(norm)) {
    return 'trial_exit';
  }
  if (/\b(?:warranty|guarantee|return\s+window|exchange\s+window)\b/i.test(norm)) {
    return 'warranty_expiry';
  }

  const hasPastHindiSentenceMarker =
    /\b(?:tha|thi|the|gaya|gayi|gaye|dekha|dekhi|aaya|aayi|liya|diya|kharch)\b/i.test(norm) &&
    !/\b(?:baje|jaana|jana|karna|dena|lena|bharna|yaad\s+dilana|remind|\d{1,2}\s*(?:am|pm))\b/i.test(norm);
  if (hasPastHindiSentenceMarker) {
    return null;
  }

  const isFutureOrReminderTrigger =
    /\b(?:remind\s+me|remember\s+to|don'?t\s+forget|todo|need\s+to|have\s+to|must|call|visit|submit|renew|cancel|checkup|appointment|yaad\s+dilana|bata\s+dena|jaana\s+hai|jana\s+hai|karna\s+hai|lena\s+hai|dena\s+hai|bharna\s+hai|jama\s+karna|milna\s+hai)\b/i.test(norm) ||
    /(?:^|\s)(?:जाना\s+है|करना\s+है|लेना\s+है|देना\s+है|भरना\s+है|याद\s+दिलाना)(?=\s|$|[.,;!?])/.test(norm) ||
    /\b(?:due|expires?|ending|ends|tomorrow|tmrw|tmw|tonight|kal|parso|parson|agle\s+hafte|shaam|sham|subah|raat\s+ko|next\s+\w+|in\s+\d+\s*(?:min|hr|hour|day|week|month))\b/i.test(norm) ||
    /(?:^|\s)(?:कल|परसों|अगले\s+हफ्ते|शाम|सुबह|रात\s+को|\d{1,2}(?::\d{2})?\s*बजे)(?=\s|$|[.,;!?])/.test(norm) ||
    /\b(?:at\s*)?\d{1,2}(?::\d{2})?\s*(?:am|pm|baje)\b/i.test(norm) ||
    /\b(?:at\s*)?(?:24:00|(?:[01]?\d|2[0-3]):[0-5]\d)\b/i.test(norm);

  const isAlreadyPaid =
    /\b(?:paid|spent|bought|ordered|booked|recharged|received|got|sent|transferred|donated|gave|tipped|debited|credited|diya|diye|de\s+diya|kharch\s+kiya|bhara|bheja|khareeda|kharida)\b/i.test(norm) ||
    /(?:^|\s)(?:दिया|दिए|खर्च|खरीदा|भरा|भेजा)(?=\s|$|[.,;!?])/.test(norm);
  const explicitReminderVerb =
    /\b(?:remind\s+me|remember\s+to|don'?t\s+forget|due\b|yaad\s+dilana|bharna\s+hai|dena\s+hai)\b/i.test(norm);

  if (
    (/\b(?:bill|rent|emi|recharge|insurance|credit\s*card\s*bill|bijli|paani|kiraya)\b/i.test(norm) || /(?:बिजली|पानी|किराया|बिल)/.test(norm)) &&
    (!isAlreadyPaid || explicitReminderVerb) &&
    (/\b(?:due|pay|remind|before|tomorrow|tmrw|kal|parso|agle\s+hafte|next|on|bharna|dena|\d+\s*(?:am|pm|baje)|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(norm) || /कल|परसों|भरना|बजे/.test(norm))
  ) {
    return 'bill_due';
  }

  if (isFutureOrReminderTrigger && !isAlreadyPaid) {
    return 'task';
  }

  return null;
}

function cleanSpendTitle(clause: string, matchedAmountText: string | null): string {
  let title = normalizeDevanagariDigits(clause);
  if (matchedAmountText) {
    title = title.replace(matchedAmountText, ' ');
  }
  title = title
    .replace(/\b(?:i\s+)?(?:paid|spent|bought|ordered|booked|recharged|filled|received|got|earned|sent|transferred|donated|tipped|gave|debited|credited|de\s+diya|de\s+diye|diya|diye|kharch\s+(?:kiya|kiye|hua|hue)|kharcha|liya|liye|bhara|bhari|bheja|bheje|mila|mili|aaya|aayi|via|using|through|with|by|on|for|at|ko|ka|ke|ki|se|mein|me|pe|par)\b/gi, ' ')
    .replace(/\b(?:upi|gpay|google\s*pay|phonepe|paytm|bhim|cash|card|credit\s*card|debit\s*card|bank|rupaye|rupaya|rupiye|rupaiya)\b/gi, ' ')
    .replace(/(?:^|\s)(?:रुपये|रुपए|रुपया|दिया|दिए|खर्च|किया|लिया|भरा|भेजा|को|का|के|की|से|में|पर)(?=\s|$|[.,;!?])/g, ' ')
    .replace(/\b\d+[-\s]+(?:day|days|month|months|year|years)\s*(?:warranty|guarantee|return\s+window)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^\s*(?:to|from|ko|se)\s+/i, '')
    .replace(/^[\s,:;-]+|[\s,:;-]+$/g, '')
    .trim();

  if (!title) return 'Quick spend';
  return title.charAt(0).toUpperCase() + title.slice(1);
}

function extractNoteTags(clause: string): string[] {
  const tags = new Set<string>();
  const hashMatches = clause.matchAll(/#([a-zA-Z0-9_-]+)/g);
  for (const m of hashMatches) {
    tags.add(m[1].toLowerCase());
  }
  if (/\b(code|pin|otp|password|passcode|locker|wifi)\b/i.test(clause)) tags.add('code');
  if (/\b(gift|idea|wishlist|buy\s+later|book|movie)\b/i.test(clause)) tags.add('idea');
  if (/\b(home|gate|flat|room|address|landlord|maid|milk)\b/i.test(clause)) tags.add('home');
  if (/\b(doctor|bp|sugar|tablet|med|health)\b/i.test(clause)) tags.add('health');
  if (tags.size === 0) tags.add('note');
  return Array.from(tags);
}

function isPureNoteSignal(clause: string, hasMoneyAmount: boolean, isExplicitCurrency: boolean): boolean {
  if (
    /\b(?:gate\s*code|door\s*code|pin(?:\s*code)?|otp|pass(?:word|code|phrase)?|pan\b|aadhar|gift\s*idea|wishlist|note\s*:|remember\s+that|yaad\s+rakhna|yaad\s+rakh|note\s+karo|note\s+kar\s+lo|likh\s+lo)\b/i.test(clause) ||
    /(?:^|\s)(?:याद\s+रखना|नोट\s+करो|लिख\s+लो)(?=\s|$|[.,;!?])/.test(clause)
  ) {
    if (hasMoneyAmount && isExplicitCurrency) return false;
    return true;
  }
  if (/\b(?:wifi|wi-fi)\b/i.test(clause)) {
    // Only treat wifi as a pure note when there is no money/spend signal (e.g. "wifi bill 799" stays Spend)
    const hasSpendOrBillSignal =
      isExplicitCurrency ||
      /\b(?:paid|spent|bought|ordered|recharged|diya|kharch|bhara|bill|recharge|plan|broadband|fee|due)\b/i.test(clause);
    return !hasMoneyAmount || !hasSpendOrBillSignal;
  }
  if (/\blocker\b/i.test(clause)) {
    const hasSpendOrFeeSignal =
      isExplicitCurrency ||
      /\b(?:paid|spent|bought|diya|kharch|bhara|fee|rent|charge|deposit)\b/i.test(clause);
    return !hasMoneyAmount || !hasSpendOrFeeSignal;
  }
  return false;
}

export function parseClause(clause: string, now: Date = new Date()): ParsedActionDraft[] {
  const trimmed = normalizeClauseSpacing(clause);
  if (!trimmed) return [];

  const drafts: ParsedActionDraft[] = [];
  const money = extractMoneyAmount(trimmed);
  if (money.rejectedNegative) {
    return [];
  }

  // 1. Multi-way split or single IOU takes priority when money + people cues exist
  if (money.amount !== null) {
    const splitDrafts = tryParseSplitDrafts(trimmed, money.amount, money.currency);
    if (splitDrafts && splitDrafts.length > 0) {
      return splitDrafts;
    }

    const singleIou = tryParseSingleIou(trimmed, money.amount, money.currency);
    if (singleIou) {
      return [singleIou];
    }
  }

  // 2. Check if clause contains a past-tense purchase WITH warranty/return deadline (dual capture!)
  const hasPastPurchase = /\b(?:bought|purchased|paid|spent|ordered|booked|khareeda|kharida|liya)\b/i.test(trimmed);
  const hasWarrantyOrTrial = /\b(?:warranty|guarantee|return\s+window|exchange\s+window)\b/i.test(trimmed);
  if (hasPastPurchase && hasWarrantyOrTrial && money.amount !== null) {
    const paymentMode = extractPaymentMode(trimmed);
    const category = inferSpendCategory(trimmed, 'expense');
    drafts.push({
      kind: 'spend',
      title: cleanSpendTitle(trimmed, money.matchedText),
      amount: money.amount,
      ...(money.currency ? { currency: money.currency } : {}),
      direction: 'expense',
      category,
      paymentMode,
      occurredAt: now.toISOString(),
      confidence: 0.9,
      rawClause: trimmed,
    });
    const dateInfo = resolveDateTime(trimmed, now);
    if (dateInfo.invalidDate) {
      return [];
    }
    const remKind: ReminderKind = 'warranty_expiry';
    drafts.push({
      kind: 'reminder',
      title: `${cleanSpendTitle(trimmed, money.matchedText)} warranty ends`,
      reminderKind: remKind,
      dueAt: dateInfo.dueAt,
      duePrecision: dateInfo.precision,
      alertOffsetsHours: computeAlertOffsets(remKind, dateInfo.precision),
      confidence: 0.88,
      rawClause: trimmed,
    });
    return drafts;
  }

  // 3. Reminder / Trial Alert / Bill Due / Schedule
  const reminderKind = detectReminderKind(trimmed);
  if (reminderKind) {
    const dateInfo = resolveDateTime(trimmed, now);
    if (dateInfo.invalidDate) {
      return [];
    }
    return [
      {
        kind: 'reminder',
        title: cleanReminderTitle(trimmed, reminderKind),
        reminderKind,
        dueAt: dateInfo.dueAt,
        duePrecision: dateInfo.precision,
        alertOffsetsHours: computeAlertOffsets(reminderKind, dateInfo.precision),
        confidence: dateInfo.matched ? 0.92 : 0.78,
        rawClause: trimmed,
      },
    ];
  }

  // 4. Vault Note if explicit memory/code keyword (or no money detected)
  if (isPureNoteSignal(trimmed, money.amount !== null, money.isExplicitCurrency) || money.amount === null) {
    const strippedNote = trimmed.replace(/^(?:note\s*:\s*|note\s+karo\s*:?\s*|yaad\s+rakhna\s*:?\s*)/i, '').trim();
    const cleanNote = strippedNote || trimmed;
    return [
      {
        kind: 'note',
        content: cleanNote.charAt(0).toUpperCase() + cleanNote.slice(1),
        tags: extractNoteTags(trimmed),
        confidence: 0.86,
        rawClause: trimmed,
      },
    ];
  }

  // 5. Spend / Income Flow
  const isIncome = /\b(?:received|got|earned|salary|refund|cashback|bonus|dividend|credited|wapas\s+mila|aaya|aayi)\b/i.test(trimmed);
  const direction: SpendDirection = isIncome ? 'income' : 'expense';
  const paymentMode = extractPaymentMode(trimmed);
  const category = inferSpendCategory(trimmed, direction);

  return [
    {
      kind: 'spend',
      title: cleanSpendTitle(trimmed, money.matchedText),
      amount: money.amount,
      ...(money.currency ? { currency: money.currency } : {}),
      direction,
      category,
      paymentMode,
      occurredAt: now.toISOString(),
      confidence: money.isExplicitCurrency ? 0.94 : 0.85,
      rawClause: trimmed,
    },
  ];
}

export function parseDropInput(rawText: string, now: Date = new Date()): ParseDropResult {
  const boundedRaw = rawText.slice(0, 4000);
  const clauses = splitIntoClauses(boundedRaw);
  const warnings: string[] = [];
  const drafts: ParsedActionDraft[] = [];

  for (const clause of clauses) {
    const money = extractMoneyAmount(clause);
    if (money.rejectedNegative) {
      warnings.push(`Ignored negative amount (${money.matchedText ?? clause}) — enter positive amounts only.`);
      continue;
    }
    const remKind = detectReminderKind(clause);
    if (remKind) {
      const dateInfo = resolveDateTime(clause, now);
      if (dateInfo.invalidDate) {
        warnings.push(`Invalid calendar date "${dateInfo.invalidDate}" in "${clause}".`);
        continue;
      }
    }
    drafts.push(...parseClause(clause, now));
  }

  return {
    rawText: boundedRaw.trim(),
    clauses,
    drafts,
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}
