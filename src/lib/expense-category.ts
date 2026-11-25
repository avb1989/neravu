import { EXPENSE_CATEGORIES } from "./format";

/**
 * Works out which expense category a few typed words mean: "groceries 1500", "grocry", "kirana saman", "dal rice", "plumer", "diesal for dg",
 * in English, in English letters for Kannada / Telugu / Hindi words, or in their own script. People type plurals, short forms and spelling
 * mistakes, so a word matches when it is the same word, the same word in plural or "-ing" form, or close to it (one or two letters off).
 * No network and no AI: the same typed words always give the same answer.
 */

/** The words of each category. Short and strong: a word that fits two categories is left out (the bot asks instead). */
const LEXICON: Record<string, string[]> = {
  Electricity: ["electricity", "electric", "electricity bill", "eb", "eb bill", "current", "current bill", "power bill", "bescom", "tneb", "tangedco", "kseb", "msedcl", "tsspdcl", "apspdcl", "mseb", "light bill", "karent", "bijli", "bijli bill", "vidyut", "meter reading", "ಕರೆಂಟ್", "ವಿದ್ಯುತ್", "కరెంట్", "కరెంటు", "విద్యుత్", "बिजली", "करंट", "बिजली बिल"],
  "Diesel (generator)": ["diesel", "deezal", "dg", "dg set", "genset", "generator", "generator fuel", "generator diesel", "fuel", "petrol", "inverter diesel", "ಡೀಸೆಲ್", "ಜನರೇಟರ್", "డీజిల్", "జనరేటర్", "डीज़ल", "डीजल", "जनरेटर"],
  "Cooking gas": ["gas", "cooking gas", "gas cylinder", "cylinder", "lpg", "lpg cylinder", "commercial cylinder", "commercial gas", "gas refill", "gas bottle", "indane", "bharat gas", "hp gas", "ಗ್ಯಾಸ್", "ಸಿಲಿಂಡರ್", "గ్యాస్", "సిలిండర్", "गैस", "सिलेंडर", "रसोई गैस"],
  Water: ["water", "water bill", "water tanker", "tanker", "tankers", "borewell", "bore well", "water can", "water cans", "can water", "drinking water", "bisleri", "water purifier", "bwssb", "water supply", "water lorry", "lorry water", "tank water", "neeru", "neellu", "pani", "paani", "ನೀರು", "ಟ್ಯಾಂಕರ್", "నీళ్లు", "నీరు", "ట్యాంకర్", "पानी", "टैंकर"],
  "Internet & TV": ["internet", "wifi", "wi-fi", "broadband", "fibre", "fiber", "jio fiber", "airtel xstream", "act fibernet", "act", "dth", "tata play", "tata sky", "dish tv", "cable", "cable tv", "tv recharge", "net bill", "internet bill", "router", "ಇಂಟರ್ನೆಟ್", "వైఫై", "ఇంటర్నెట్", "इंटरनेट", "वाईफाई"],
  Groceries: ["groceries", "grocery", "grocer", "kirana", "kiranas", "kirana store", "kirana saman", "provisions", "provision", "provision store", "general store", "supermarket", "super market", "dmart", "d-mart", "more supermarket", "big basket", "bigbasket", "blinkit", "zepto", "instamart", "ration", "rations", "saman", "rice", "dal", "dals", "atta", "maida", "flour", "sugar", "cheeni", "oil", "cooking oil", "masala", "masalas", "spices", "spice", "salt", "tea powder", "coffee powder", "jaggery", "pulses", "toor dal", "tur dal", "wheat", "ragi", "biscuits", "bread", "dinasi", "dinasi saman", "ಕಿರಾಣಿ", "ದಿನಸಿ", "ಅಕ್ಕಿ", "ಬೇಳೆ", "ಎಣ್ಣೆ", "కిరాణా", "సరుకులు", "బియ్యం", "పప్పు", "నూనె", "किराना", "राशन", "चावल", "दाल", "आटा", "तेल", "सामान"],
  "Daily fresh": ["vegetables", "vegetable", "veggies", "veggie", "veg", "sabzi", "sabji", "subzi", "tarakari", "tarkari", "kooragayalu", "fruits", "fruit", "milk", "doodh", "paal", "paalu", "haalu", "curd", "dahi", "perugu", "mosaru", "paneer", "butter milk", "buttermilk", "egg", "eggs", "anda", "motte", "gudlu", "chicken", "mutton", "meat", "fish", "murga", "machli", "onion", "onions", "tomato", "tomatoes", "potato", "potatoes", "aloo", "coriander", "leafy", "greens", "banana", "nandini", "heritage milk", "ಹಾಲು", "ತರಕಾರಿ", "ಹಣ್ಣು", "ಮೊಟ್ಟೆ", "ಮೊಸರು", "ಈರುಳ್ಳಿ", "ಟೊಮೆಟೊ", "పాలు", "కూరగాయలు", "పండ్లు", "గుడ్లు", "పెరుగు", "ఉల్లిపాయ", "टमాटर", "दूध", "सब्ज़ी", "सब्जी", "फल", "अंडे", "दही", "प्याज", "आलू"],
  "Food from outside": ["hotel", "restaurant", "cafe", "darshini", "tiffin", "meals", "meal", "parcel", "swiggy", "zomato", "food order", "outside food", "biryani", "dosa", "idli", "tea", "chai", "coffee", "snacks", "lunch", "dinner", "breakfast", "dhaba", "catering", "caterer", "party food", "oota", "bhojanam", "khana", "nashta", "ಹೋಟೆಲ್", "ಊಟ", "ತಿಂಡಿ", "హోటల్", "భోజనం", "టిఫిన్", "होटल", "खाना", "नाश्ता"],
  "Staff salary": ["salary", "salaries", "sambala", "jeetham", "wages", "wage", "payroll", "cook salary", "helper salary", "watchman", "security guard", "guard salary", "chowkidar", "tankhwah", "vetan", "pagaar", "pagar", "staff", "staff pay", "cook", "maid", "bai", "caretaker salary", "worker pay", "ಸಂಬಳ", "ಅಡುಗೆಯವರು", "జీతం", "వంటవాడు", "तनख्वाह", "वेतन", "सैलरी", "पगार"],
  "Rent / lease": ["rent", "building rent", "property rent", "lease", "monthly lease", "badige", "adde", "kiraya", "kiraaya", "owner rent", "ಬಾಡಿಗೆ", "అద్దె", "किराया"],
  "Repairs & maintenance": ["repair", "repairs", "repairing", "maintenance", "plumber", "plumbing", "plumbers", "tap", "pipe", "leak", "leakage", "electrician", "wiring", "fan repair", "light repair", "switch", "mcb", "fuse", "fridge repair", "geyser", "geyser repair", "washing machine repair", "ac service", "ac repair", "ac gas", "ro service", "ro repair", "purifier service", "service charge", "servicing", "painting", "painter", "paint", "mason", "cement", "tiles", "tile work", "carpenter", "carpentry", "welding", "civil work", "waterproofing", "mistri", "marammat", "ಪ್ಲಂಬರ್", "ರಿಪೇರಿ", "ಎಲೆಕ್ಟ್ರಿಷಿಯನ್", "ಪೇಂಟ್", "ప్లంబర్", "రిపేర్", "ఎలక్ట్రీషియన్", "పెయింట్", "प्लंबर", "रिपेयर", "मरम्मत", "इलेक्ट्रीशियन", "पेंट"],
  "Furniture & bedding": ["furniture", "cot", "cots", "bed", "beds", "mattress", "mattresses", "pillow", "pillows", "bedsheet", "bedsheets", "bed sheet", "blanket", "blankets", "cupboard", "almirah", "wardrobe", "table", "chair", "chairs", "shelf", "rack", "curtain", "curtains", "gadda", "chadar", "palang", "takiya", "ಮಂಚ", "ಹಾಸಿಗೆ", "మంచం", "పరుపు", "पलंग", "गद्दा", "चादर"],
  "Cleaning & housekeeping": ["cleaning", "cleaner", "cleaners", "housekeeping", "sweeping", "mopping", "mop", "broom", "phenyl", "phenol", "harpic", "lizol", "soap", "detergent", "surf", "dishwash", "laundry", "dhobi", "washing", "ironing", "pest control", "pest", "cockroach", "termite", "garbage", "waste", "dustbin", "bin bags", "tank cleaning", "water tank cleaning", "sump cleaning", "kasa", "chetta", "safai", "jhadu", "dhulai", "kachra", "ಕಸ", "ಕ್ಲೀನಿಂಗ್", "శుభ్రం", "చెత్త", "सफाई", "झाड़ू", "कचरा"],
  Other: [],
};

/** Words that only make sense with a number or a category, never a category by themselves. */
const IGNORE = new Set(["rs", "rupees", "rupee", "inr", "for", "paid", "pay", "payment", "bill", "bills", "amount", "total", "spent", "spend", "expense", "expenses", "cost", "bought", "buy", "purchase", "the", "a", "an", "of", "to", "and", "on", "in", "at", "was", "is", "today", "yesterday", "ke", "ka", "ki", "liye", "ge", "ku", "kosam"]);

const isLatin = (s: string) => /^[a-z0-9' -]+$/.test(s);

/** Lower case, no accents, no digits or money signs, split into words. */
export function words(text: string): string[] {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[₹]|\brs\.?\b/g, " ")
    .replace(/[\d,]+(\.\d+)?/g, " ")
    .replace(/[^\p{L}\p{M}'\s-]/gu, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[-']+|[-']+$/g, ""))
    .filter(Boolean);
}

/** "tomatoes" -> "tomato", "cleaning" -> "clean", "repairs" -> "repair", "groceries" -> "grocery". Latin words only. */
export function stem(w: string): string {
  if (!isLatin(w) || w.length < 4) return w;
  if (w.endsWith("ies") && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith("oes")) return w.slice(0, -2);
  if (w.endsWith("sses")) return w.slice(0, -2);
  if (w.endsWith("es") && /(ch|sh|x|z|s)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us") && !w.endsWith("is")) return w.slice(0, -1);
  if (w.endsWith("ing") && w.length > 6) return w.slice(0, -3);
  if (w.endsWith("ed") && w.length > 5) return w.slice(0, -2);
  return w;
}

/** Edit distance where swapping two neighbouring letters counts as one mistake. */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m || !n) return Math.max(m, n);
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}

/** How many letters may be wrong for a word this long. Short words must be exact: "tap" is not "tab". */
const allowed = (len: number) => (len <= 4 ? 0 : len <= 7 ? 1 : 2);

type Entry = { term: string; stem: string; category: string };
const ENTRIES: Entry[] = Object.entries(LEXICON).flatMap(([category, terms]) => terms.map((term) => ({ term, stem: term.includes(" ") ? term.split(" ").map(stem).join(" ") : stem(term), category })));

/** Same sounds, different spelling: "grocry", "diesal", "plumer", "elctricity". Drops vowels after the first letter and doubled letters. */
const skeleton = (w: string) => w[0] + w.slice(1).replace(/[aeiou]/g, "").replace(/(.)\1+/g, "$1");

/** How well one typed word (or two words together) matches one lexicon term, 0 to 1. */
function matchWord(typed: string, e: Entry): number {
  const t = stem(typed);
  if (typed === e.term || t === e.stem) return 1;
  if (!isLatin(typed) || !isLatin(e.term)) return 0;
  if (typed.length < 4 || typed[0] !== e.term[0]) return 0;
  const lim = Math.min(allowed(typed.length), allowed(e.term.length));
  if (lim > 0 && distance(t, e.stem) <= lim) return 0.85;
  if (typed.length >= 5 && e.term.length >= 5 && !e.term.includes(" ") && skeleton(t) === skeleton(e.stem)) return 0.8;
  return 0;
}

export type Guess = { category: string; score: number };

/**
 * The categories these words could mean, best first. A score of 1 means a word is exactly (or in plural form) one of the category's words;
 * 0.8 to 0.85 means a spelling mistake away. Categories with no matching word are left out. "Other" is never a guess.
 */
export function rankCategories(text: string): Guess[] {
  const all = words(text);
  const ws = all.filter((w) => !IGNORE.has(w));
  if (!ws.length) return [];
  // Pairs are made from every word, so "current bill" and "eb bill" still count.
  const tokens: string[] = [...ws];
  for (let i = 0; i + 1 < all.length; i++) tokens.push(`${all[i]} ${all[i + 1]}`);
  const best = new Map<string, { score: number; hits: Set<string> }>();
  for (const e of ENTRIES) {
    for (const tok of tokens) {
      const multi = tok.includes(" ");
      if (multi !== e.term.includes(" ")) continue;
      const s = multi ? (tok === e.term || tok.split(" ").map(stem).join(" ") === e.stem ? 1 : 0) : matchWord(tok, e);
      if (!s) continue;
      // Two words that match a phrase are worth more than one of them alone.
      const weight = multi ? s + 0.1 : s;
      const cur = best.get(e.category) ?? { score: 0, hits: new Set<string>() };
      cur.hits.add(tok);
      cur.score = Math.max(cur.score, weight);
      best.set(e.category, cur);
    }
  }
  return [...best.entries()]
    .map(([category, v]) => ({ category, score: Math.round((v.score + Math.min(0.1, (v.hits.size - 1) * 0.05)) * 100) / 100 }))
    .sort((a, b) => b.score - a.score);
}

/** The one category to suggest, or null when nothing fits or two categories are equally likely. */
export function classifyExpense(text: string): Guess | null {
  const r = rankCategories(text);
  if (!r.length) return null;
  const [a, b] = r;
  if (a.score < 0.7) return null;
  if (b && b.score >= a.score) return null;
  return a;
}

/** A category from what the AI read and what was typed: a clear match on the typed words wins, then the AI, then a weaker match. */
export function chooseCategory(ai: string | null | undefined, text: string): { category: string; sure: boolean } {
  const local = classifyExpense(text);
  const aiCat = ai && (EXPENSE_CATEGORIES as readonly string[]).includes(ai) && ai !== "Other" ? ai : null;
  if (local && local.score >= 0.9) return { category: local.category, sure: !aiCat || aiCat === local.category };
  if (aiCat) return { category: aiCat, sure: !local || local.category === aiCat };
  if (local) return { category: local.category, sure: local.score >= 0.8 };
  return { category: "Other", sure: false };
}

/** The category choices to offer when someone wants to change it: what it could be first, then the usual ones. At most `max`. */
export function categoryChoices(text: string, current: string, max = 9): string[] {
  const out: string[] = [];
  const add = (c: string) => {
    if (c !== current && !out.includes(c) && out.length < max) out.push(c);
  };
  for (const g of rankCategories(text)) add(g.category);
  for (const c of ["Groceries", "Daily fresh", "Repairs & maintenance", "Staff salary", "Electricity", "Water", "Cooking gas", "Cleaning & housekeeping", "Food from outside", "Furniture & bedding", "Diesel (generator)", "Internet & TV", "Rent / lease", "Other"]) add(c);
  return out;
}
