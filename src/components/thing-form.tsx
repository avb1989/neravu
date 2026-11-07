"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { THING_TYPES, everyText } from "@/lib/things";
import { REMIND_CHOICES } from "@/lib/upkeep";
import type { MsgKey } from "@/lib/i18n";

export type ThingValues = {
  kind: string | null;
  title: string;
  every: number;
  nextDue: string;
  vendorName: string | null;
  vendorPhone: string | null;
  cost: number | null;
  remindDays: number;
  location: string | null;
  warrantyUntil: string | null;
  amcUntil: string | null;
  propertyId: string | null;
};

const EVERY = [0, 7, 14, 30, 60, 90, 120, 180, 365];

/** Fields for adding or changing a thing. Picking what it is fills in the name and the usual gap. */
export function ThingFields({ initial, properties, defaultDate }: { initial?: ThingValues; properties: { id: string; name: string }[]; defaultDate: string }) {
  const t = useT();
  const [kind, setKind] = useState(initial?.kind ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [every, setEvery] = useState(String(initial?.every ?? 90));
  const choices = [...new Set([...EVERY, Number(every)])].sort((a, b) => a - b);
  const everyLabel = (d: number) => {
    const e = everyText(d);
    return e.unit === "none" ? t("mtNoSchedule") : t(`mtEvery${e.n === 1 ? "1" : ""}_${e.unit}` as MsgKey, { n: e.n });
  };
  return (
    <>
      <label className="block">
        <span className="label">{t("mtWhatIsIt")}</span>
        <select
          name="kind"
          className="input"
          value={kind}
          onChange={(e) => {
            const k = THING_TYPES.find((x) => x.key === e.target.value);
            setKind(e.target.value);
            if (k) {
              if (!title) setTitle(t(k.label as MsgKey));
              setEvery(String(k.every));
            }
          }}
        >
          <option value="">{t("mtOtherThing")}</option>
          {THING_TYPES.map((k) => (
            <option key={k.key} value={k.key}>
              {k.icon} {t(k.label as MsgKey)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">{t("mtName")}</span>
        <input name="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} />
      </label>
      <label className="block">
        <span className="label">{t("mtHowOften")}</span>
        <select name="every" className="input" value={every} onChange={(e) => setEvery(e.target.value)}>
          {choices.map((d) => (
            <option key={d} value={d}>
              {everyLabel(d)}
            </option>
          ))}
        </select>
      </label>
      {Number(every) > 0 && (
        <label className="block">
          <span className="label">{t("mtNextDate")}</span>
          <input name="nextDue" type="date" className="input" defaultValue={initial?.nextDue ?? defaultDate} />
        </label>
      )}
      <label className="block">
        <span className="label">{t("svcVendor")}</span>
        <input name="vendorName" className="input" maxLength={80} defaultValue={initial?.vendorName ?? ""} />
      </label>
      <label className="block">
        <span className="label">{t("svcVendorPhone")}</span>
        <input name="vendorPhone" type="tel" inputMode="numeric" className="input" maxLength={20} defaultValue={initial?.vendorPhone ?? ""} />
      </label>
      <label className="block">
        <span className="label">{t("svcCost")}</span>
        <input name="cost" inputMode="numeric" className="input" defaultValue={initial?.cost ?? ""} />
      </label>
      <label className="block">
        <span className="label">{t("svcRemind")}</span>
        <select name="remindDays" className="input" defaultValue={String(initial?.remindDays ?? 3)}>
          {REMIND_CHOICES.map((n) => (
            <option key={n} value={n}>
              {n === 0 ? t("svcRemind0") : t("svcRemindN", { n })}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">{t("mtWhere")}</span>
        <input name="location" className="input" maxLength={80} defaultValue={initial?.location ?? ""} placeholder={t("mtWherePh")} />
      </label>
      <label className="block">
        <span className="label">{t("mtWarrantyEnds")}</span>
        <input name="warrantyUntil" type="date" className="input" defaultValue={initial?.warrantyUntil ?? ""} />
      </label>
      <label className="block">
        <span className="label">{t("mtAmcEnds")}</span>
        <input name="amcUntil" type="date" className="input" defaultValue={initial?.amcUntil ?? ""} />
      </label>
      {properties.length > 1 && (
        <label className="block">
          <span className="label">{t("propertyLabel")}</span>
          <select name="propertyId" className="input" defaultValue={initial?.propertyId ?? ""}>
            <option value="">{t("svcAllPgs")}</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}
