// Is this payment screenshot real? No tool can be sure, so Neravu uses layers and only records a payment by itself when
// every layer is calm: (1) hidden marks inside the file, (2) what a vision model sees, (3) whether the numbers agree
// with Neravu's own records (this month's code, the owner's UPI id, a transaction id never used before), and
// (4) a bank alert for the same transaction, which settles it. Anything doubtful goes to a person with the reasons.

export type MetaScan = { aiMarked: boolean; editedBy: string | null; flags: string[]; width: number; height: number };

/** Marks that AI tools and editors leave in image files. Scans the raw bytes, so it works on any format. */
export function scanMetadata(bytes: Buffer, width = 0, height = 0): MetaScan {
  const text = bytes.toString("latin1");
  const flags: string[] = [];
  // The industry markers for AI-made images: IPTC "trainedAlgorithmicMedia" and C2PA / Content Credentials.
  const aiMarked = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia/i.test(text) || (/c2pa/i.test(text) && /jumb/i.test(text)) || /\b(?:midjourney|dall[-· ]?e|stable diffusion|firefly|gpt-image|imagen|made with google ai|chatgpt|openai)\b/i.test(text) || /\bSteps: \d+, Sampler:/.test(text);
  if (aiMarked) flags.push("AI_METADATA");
  const edit = /\b(photoshop|adobe|canva|gimp|pixlr|picsart|snapseed|lightroom|affinity|figma|sketch)\b/i.exec(text)?.[1] ?? null;
  if (edit) flags.push("EDITOR_METADATA");
  const ratio = width > 0 ? height / width : 0;
  // A phone screenshot is tall and narrow. A square or wide picture of a "payment" is not one.
  if (width > 0 && (ratio < 1.5 || ratio > 2.8)) flags.push("ODD_SHAPE");
  return { aiMarked, editedBy: edit, flags, width, height };
}

export type PaymentRead = {
  isPayment: boolean;
  status: "success" | "failed" | "pending" | "unknown";
  amount: number | null;
  utr: string | null;
  date: string | null;
  payeeUpi: string | null;
  payeeName: string | null;
  payerName: string | null;
  app: string | null;
  signs: string[];
  likelihood: number;
};

export type Verdict = "PASS" | "REVIEW" | "REJECT";
export type Judgement = { verdict: Verdict; score: number; reasons: string[] };

export type JudgeInput = {
  meta: MetaScan;
  read: PaymentRead;
  /** The owner's UPI id, if saved. */
  ownerUpi: string | null;
  today: Date;
  /** This exact picture, or a near copy, was sent before. */
  duplicateImage: boolean;
  /** This transaction id was already used for another payment or claim. */
  duplicateUtr: boolean;
  /** A bank alert for the same transaction was seen. */
  bankSeen: boolean;
  /** The amount's paise is this tenant's code for this month. */
  codeOk: boolean;
};

const cleanVpa = (s: string | null) => (s ?? "").toLowerCase().replace(/\s/g, "");

/**
 * Is the UPI id on the screenshot the owner's? Apps often hide the start of it ("••••5931@upi"): then only the
 * visible end of the name can be compared (the handle after the @ may be a different one of the same account),
 * and a match on that is enough. A fully visible id must match exactly.
 */
export function samePayee(owner: string, shown: string): boolean {
  const o = cleanVpa(owner);
  const p = cleanVpa(shown);
  if (o === p) return true;
  const pName = p.split("@")[0] ?? "";
  const oName = o.split("@")[0] ?? "";
  if (!/[•*·…]|^x{2,}/i.test(pName)) return false; // fully visible and different
  const tail = pName.replace(/^[•*·….x]+/i, "");
  return tail.length >= 3 && oName.endsWith(tail);
}

export type FieldProblem =
  | { field: "payee"; code: "WRONG_PAYEE"; shown: string }
  | { field: "utr"; code: "NO_UTR" }
  | { field: "amount"; code: "NO_AMOUNT" }
  | { field: "amount"; code: "WRONG_AMOUNT"; shown: number };

/**
 * The tenant's own checks on a payment screenshot for one due: paid to the owner's UPI id, a readable transaction id, and an amount
 * no more than the amount left on the due (a part payment is fine). Each is checked on its own and every one that fails is returned, so the tenant can fix them all in one go.
 * The payee is judged only when the screenshot shows a full UPI ID (with an @).
 */
export function checkProofFields(read: Pick<PaymentRead, "amount" | "utr" | "payeeUpi">, ownerUpi: string | null, duePaise: number): FieldProblem[] {
  const out: FieldProblem[] = [];
  if (ownerUpi && read.payeeUpi && read.payeeUpi.includes("@") && !samePayee(ownerUpi, read.payeeUpi)) out.push({ field: "payee", code: "WRONG_PAYEE", shown: read.payeeUpi });
  if (!read.utr || !/^[A-Za-z0-9]{8,24}$/.test(read.utr)) out.push({ field: "utr", code: "NO_UTR" });
  if (read.amount === null) out.push({ field: "amount", code: "NO_AMOUNT" });
  // The whole due, or part of it. Never more than what is left on it, and at least one rupee.
  else if (Math.round(read.amount * 100) < 100) out.push({ field: "amount", code: "NO_AMOUNT" });
  else if (Math.round(read.amount * 100) > duePaise) out.push({ field: "amount", code: "WRONG_AMOUNT", shown: read.amount });
  return out;
}

/** Put every signal together. Hard facts reject; doubts add points; a bank alert takes points off. */
export function judge(i: JudgeInput): Judgement {
  const reasons: string[] = [];
  let score = 0;
  const hard = (r: string) => {
    reasons.push(r);
    score = 100;
  };
  const add = (r: string, pts: number) => {
    reasons.push(r);
    score += pts;
  };
  if (!i.read.isPayment) hard("NOT_PAYMENT");
  if (i.meta.aiMarked) hard("AI_METADATA");
  if (i.duplicateImage) hard("SAME_IMAGE");
  if (i.duplicateUtr) hard("SAME_UTR");
  if (i.read.status === "failed") hard("FAILED_PAYMENT");
  if (i.read.likelihood >= 80) add("LOOKS_GENERATED", 60);
  else if (i.read.likelihood >= 40) add("MAYBE_GENERATED", 40);
  // The model lists "signs" even on genuine screenshots. They count only when it also thinks the picture is not genuine.
  if (i.read.likelihood >= 25) for (let k = 0; k < Math.min(3, i.read.signs.length); k++) add("TAMPER_SIGN", 25);
  if (i.meta.editedBy) add("EDITOR_METADATA", 40);
  // A cropped screenshot is common and honest: the shape is shown to the owner but does not count against it.
  if (i.meta.flags.includes("ODD_SHAPE")) reasons.push("ODD_SHAPE");
  if (i.read.status === "pending" || i.read.status === "unknown") add("NOT_SUCCESS", 40);
  if (!i.codeOk) add("CODE_MISMATCH", 40);
  if (!i.read.utr || !/^[A-Za-z0-9]{8,24}$/.test(i.read.utr)) add("NO_UTR", 30);
  if (i.ownerUpi && i.read.payeeUpi && !samePayee(i.ownerUpi, i.read.payeeUpi)) add("WRONG_PAYEE", 40);
  if (i.read.date) {
    const d = new Date(`${i.read.date}T00:00:00Z`).getTime();
    const age = (i.today.getTime() - d) / 86_400_000;
    if (Number.isNaN(d) || age > 3 || age < -1) add("OLD_OR_FUTURE", 30);
  } else add("NO_DATE", 15);
  if (i.bankSeen && !i.meta.aiMarked && !i.duplicateImage && !i.duplicateUtr && i.read.isPayment) {
    // The bank itself saw this transaction: the picture matters much less.
    score = Math.max(0, score - 60);
    reasons.push("BANK_CONFIRMED");
  }
  score = Math.min(100, score);
  const hardReject = reasons.some((r) => ["NOT_PAYMENT", "AI_METADATA", "SAME_IMAGE", "SAME_UTR", "FAILED_PAYMENT"].includes(r));
  const verdict: Verdict = hardReject ? "REJECT" : score >= 25 ? "REVIEW" : "PASS";
  return { verdict, score, reasons: [...new Set(reasons)] };
}
