import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import { AppIcon } from "@/components/icons";
import { AttachmentButton } from "@/components/photo-lightbox";

/** "📷 Screenshot": opens what the tenant sent (in a popup over the page), with how far Neravu trusts it. */
export async function ScreenshotLink({ proof }: { proof: { id: string; verdict: string; bankChecked: boolean; reasons?: unknown } | null }) {
  if (!proof) return null;
  const { t } = await getT();
  const tone = proof.verdict === "PASS" ? "text-brand-700" : proof.verdict === "REVIEW" ? "text-marigold-700" : "text-red-700";
  const note = proof.bankChecked ? t("pfBank") : proof.verdict === "PASS" ? t("pfNoBank") : t(`pfVerdict_${proof.verdict}` as MsgKey);
  return (
    <span data-verdict={proof.verdict} className="inline">
      <AttachmentButton src={`/proof/${proof.id}`} alt={t("pfShot")} className={`text-left text-xs font-semibold underline ${tone}`} testid="screenshot-link">
        <AppIcon name="camera" className="mr-1 inline h-3.5 w-3.5 align-text-bottom" />{t("pfShot")} · {note}
      </AttachmentButton>
    </span>
  );
}
