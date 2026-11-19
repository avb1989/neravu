import { requireCap } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { whatsappConfigured } from "@/lib/whatsapp";
import { Badge, Card, PageHeader } from "@/components/ui";
import { WA_CHANGES, WA_FLOWS, WA_GROUPS, type WaFlow } from "@/lib/wa-flows";
import type { MsgKey } from "@/lib/i18n";

export const metadata = { title: "WhatsApp" };

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid gap-0.5 sm:grid-cols-[9rem_1fr] sm:gap-3">
    <dt className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</dt>
    <dd className="text-sm">{children}</dd>
  </div>
);

/** Every WhatsApp message Neravu sends or answers. The list lives in src/lib/wa-flows.ts and is kept in step with the code by a test. */
export default async function WhatsAppPage() {
  await requireCap("messaging.manage");
  const { t } = await getT();
  const on = whatsappConfigured();
  const tone = (k: WaFlow["kind"]) => (k === "AUTO" ? "gray" : k === "EVENT" ? "green" : "amber");
  return (
    <>
      <PageHeader title={t("waFlowsTitle")} subtitle={t("waFlowsSub")} actions={on ? undefined : <Badge tone="amber">{t("waOff")}</Badge>} />
      <p className="mb-4 rounded-lg bg-canvas px-4 py-3 text-sm text-muted">{t("waFlowsEnglish")}</p>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label={t("waFlowsTitle")}>
        {WA_GROUPS.map((g) => (
          <a key={g} href={`#${g}`} className="btn-secondary btn-sm">
            {t(`waG_${g}` as MsgKey)} · {WA_FLOWS.filter((f) => f.group === g).length}
          </a>
        ))}
      </nav>
      {WA_GROUPS.map((g) => (
        <section key={g} id={g} className="mb-8 scroll-mt-20" data-testid={`wa-group-${g}`}>
          <h2 className="mb-3 text-lg font-bold text-brand-900">{t(`waG_${g}` as MsgKey)}</h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {WA_FLOWS.filter((f) => f.group === g).map((f) => (
              <Card key={f.id}>
                <div data-testid={`wa-flow-${f.id}`}>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-brand-900">{f.title}</h3>
                    <Badge tone={tone(f.kind)}>{t(`waK_${f.kind}` as MsgKey)}</Badge>
                  </div>
                  <dl className="space-y-2">
                    <Row label={t("waL_scenario")}>{f.scenario}</Row>
                    <Row label={t("waL_trigger")}>{f.trigger}</Row>
                    <Row label={t("waL_when")}>{f.when}</Row>
                    <Row label={t("waL_who")}>{f.who}</Row>
                    <Row label={t("waL_off")}>{f.off}</Row>
                    <Row label={t("waL_sample")}><span className="text-muted italic">“{f.sample}”</span></Row>
                  </dl>
                </div>
              </Card>
            ))}
          </div>
        </section>
      ))}
      <Card title={t("waNotesTitle")}>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>{t("waNote1")}</li>
          <li>{t("waNote2")}</li>
          <li>{t("waNote3")}</li>
        </ul>
      </Card>
      <Card title={t("waChangesTitle")} className="mt-4">
        <ul className="space-y-2 text-sm" data-testid="wa-changes">
          {WA_CHANGES.map((c, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-2">
              <span className="font-mono text-xs text-muted">{c.date}</span>
              <Badge tone={c.change === "removed" ? "red" : c.change === "added" ? "green" : "amber"}>{t(`waC_${c.change}` as MsgKey)}</Badge>
              <span>{c.text}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
