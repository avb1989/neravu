import { Badge } from "@/components/ui";
import { WA_CHANGES, WA_FLOWS, WA_GROUPS } from "@/lib/wa-flows";
import type { MsgKey, TFn } from "@/lib/i18n";

const tone = (k: "AUTO" | "EVENT" | "REPLY") => (k === "AUTO" ? "gray" : k === "EVENT" ? "green" : "amber");

/**
 * Every WhatsApp message Neravu sends or answers, as one table: a row each, grouped by who gets it. For the admin.
 * `last30` adds the delivery record column (sent and failed in the last 30 days).
 */
export function WaFlowsTable({ t, last30 }: { t: TFn; last30?: (flowId: string) => React.ReactNode }) {
  const cols = 6 + (last30 ? 1 : 0);
  return (
    <>
      <nav className="mb-3 flex flex-wrap gap-2" aria-label={t("waFlowsTitle")}>
        {WA_GROUPS.map((g) => (
          <a key={g} href={`#${g}`} className="btn-secondary btn-sm">
            {t(`waG_${g}` as MsgKey)} · {WA_FLOWS.filter((f) => f.group === g).length}
          </a>
        ))}
      </nav>
      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full min-w-[1000px] border-collapse text-left text-sm" data-testid="wa-table">
          <thead className="sticky top-0 bg-canvas text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="w-48 px-3 py-2">{t("waL_message")}</th>
              <th className="px-3 py-2">{t("waL_scenario")}</th>
              <th className="px-3 py-2">{t("waL_trigger")}</th>
              <th className="w-44 px-3 py-2">{t("waL_when")}</th>
              <th className="w-44 px-3 py-2">{t("waL_who")}</th>
              <th className="w-40 px-3 py-2">{t("waL_off")}</th>
              {last30 && <th className="w-28 px-3 py-2">{t("waL_last30")}</th>}
            </tr>
          </thead>
          {WA_GROUPS.map((g) => (
            <tbody key={g} id={g} className="scroll-mt-16 align-top" data-testid={`wa-group-${g}`}>
              <tr>
                <th colSpan={cols} className="bg-brand-50 px-3 py-2 text-sm font-bold text-brand-900">
                  {t(`waG_${g}` as MsgKey)}
                </th>
              </tr>
              {WA_FLOWS.filter((f) => f.group === g).map((f) => (
                <tr key={f.id} className="border-t border-line" data-testid={`wa-flow-${f.id}`}>
                  <td className="px-3 py-2">
                    <p className="font-semibold text-brand-900">{f.title}</p>
                    <Badge tone={tone(f.kind)}>{t(`waK_${f.kind}` as MsgKey)}</Badge>
                    <p className="mt-1 text-xs text-muted italic">“{f.sample}”</p>
                  </td>
                  <td className="px-3 py-2">{f.scenario}</td>
                  <td className="px-3 py-2">{f.trigger}</td>
                  <td className="px-3 py-2">{f.when}</td>
                  <td className="px-3 py-2">{f.who}</td>
                  <td className="px-3 py-2">{f.off}</td>
                  {last30 && <td className="px-3 py-2" data-testid={`wa-stat-${f.id}`}>{last30(f.id)}</td>}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <h2 className="mt-6 mb-2 text-lg font-bold text-brand-900">{t("waChangesTitle")}</h2>
      <ul className="space-y-2 rounded-xl border border-line bg-white p-4 text-sm" data-testid="wa-changes">
        {WA_CHANGES.map((c, i) => (
          <li key={i} className="flex flex-wrap items-baseline gap-2">
            <span className="font-mono text-xs text-muted">{c.date}</span>
            <Badge tone={c.change === "removed" ? "red" : c.change === "added" ? "green" : "amber"}>{t(`waC_${c.change}` as MsgKey)}</Badge>
            <span>{c.text}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
