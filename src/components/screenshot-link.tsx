import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";

/** "📷 Screenshot": opens what the tenant sent on WhatsApp, with how far Neravu trusts it. */
export async function ScreenshotLink({ proof }: { proof: { id: string; verdict: string; bankChecked: boolean; reasons?: unknown } | null }) {
  if (!proof) return null;
  const { t } = await getT();
  const tone = proof.verdict === "PASS" ? "text-brand-700" : proof.verdict === "REVIEW" ? "text-marigold-700" : "text-red-700";
  const note = proof.bankChecked ? t("pfBank") : proof.verdict === "PASS" ? t("pfNoBank") : t(`pfVerdict_${proof.verdict}` as MsgKey);
  return (
    <a href={`/proof/${proof.id}`} target="_blank" rel="noreferrer" className={`text-xs font-semibold underline ${tone}`} data-testid="screenshot-link" data-verdict={proof.verdict}>
      📷 {t("pfShot")} · {note}
    </a>
  );
}
