import { requireCap } from "@/lib/auth";
import { rupees } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { LANGS, makeT } from "@/lib/i18n";
import { BOLD_OFF, BOLD_ON } from "@/components/share-image";
import { cardSpec } from "@/lib/tip-card";
import type { MsgKey } from "@/lib/i18n";
import { ownerTips } from "@/lib/tips-server";
import { WEIGHT, type Msg, type Tip } from "@/lib/tips";
import { EmptyState, PageHeader } from "@/components/ui";
import { TipsDeck, type DeckCard } from "@/components/tips-deck";

export const metadata = { title: "PG Tips" };

const MONEY_VARS = new Set(["gap", "owed", "deposit", "amt", "price", "paid", "market", "rise", "fair", "wholesale", "low", "high"]);
const ICON: Record<string, string> = { money: "💰", soon: "⏰", worse: "📈", people: "👥", repeats: "🔁", risk: "⚠️", beds: "🛏️", pattern: "🔁" };
const FACTOR_LABEL: Record<string, MsgKey> = { money: "tfMoney", soon: "tfSoon", worse: "tfWorse", people: "tfPeople", repeats: "tfRepeats", risk: "tfRisk", beds: "tfBeds", pattern: "tfPattern" };
const LEVEL_LABEL = { BIG: "tipsBig", MEDIUM: "tipsMedium", SMALL: "tipsSmall" } as const;

/** Three factors fit a phone screen: the ones that matter most for this tip, in their usual order. */
const topFactors = (fs: Tip["factors"]) => {
  const keep = new Set([...fs].sort((a, b) => b.n * WEIGHT[b.key] - a.n * WEIGHT[a.key]).slice(0, 3));
  return fs.filter((f) => keep.has(f));
};

export default async function TipsPage() {
  const owner = await requireCap("reports.view");
  const { t, lang } = await getT();
  const tips = await ownerTips(owner.id);

  // Turn a message (key and values) into words: rupees are formatted and an appliance is named in the owner's language.
  const say = (m: Msg): string => {
    const vars: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(m.vars ?? {})) vars[k] = MONEY_VARS.has(k) && typeof v === "number" ? rupees(v) : v;
    if (typeof vars.startsIn === "number") {
      vars.when = vars.startsIn <= 0 ? t("tpWhenToday") : vars.startsIn === 1 ? t("tpWhenTomorrow") : t("tpWhenDays", { n: vars.startsIn });
    }
    if (typeof vars.veg === "string") {
      vars.what = t(`vegName_${vars.veg}` as MsgKey);
    }
    if (typeof vars.item === "string") {
      const room = String(vars.room ?? "");
      vars.what = `${t(`rwItem_${vars.item}` as MsgKey)}${room ? ` · ${t("rwRoom", { n: room })}` : ""}`;
    }
    return t(m.key as MsgKey, vars as never);
  };
  const plain = (n: number) => rupees(n);
  // Every tip goes out as a picture card, written in whichever of the four languages the owner picks. It names no person and no room.
  // Numbers sit between bold markers so the card and the WhatsApp text can show them bold.
  const sayIn = (tl: ReturnType<typeof makeT>, m: Msg, bold: boolean): string => {
    const vars: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(m.vars ?? {})) {
      const shown = MONEY_VARS.has(k) && typeof v === "number" ? rupees(v) : v;
      vars[k] = bold && typeof v === "number" ? `${BOLD_ON}${shown}${BOLD_OFF}` : shown;
    }
    if (typeof vars.veg === "string") vars.what = tl(`vegName_${vars.veg}` as MsgKey);
    // An appliance is named in the language, without the room.
    if (typeof vars.item === "string" && vars.item) vars.what = tl(`rwItem_${vars.item}` as MsgKey);
    return tl(m.key as MsgKey, vars as never);
  };
  const sharesOf = (x: Tip): DeckCard["shares"] => {
    const spec = cardSpec(x);
    const out = {} as DeckCard["shares"];
    for (const { code } of LANGS) {
      const tl = makeT(code);
      const big = "money" in x.amount ? `${BOLD_ON}${rupees(x.amount.money)}${BOLD_OFF}` : sayIn(tl, x.amount.text, true);
      const image = {
        emoji: spec.emoji,
        category: tl(spec.cat as MsgKey),
        bullets: spec.bullets.map((b) => sayIn(tl, b, true)),
        big: big.replaceAll(BOLD_ON, "").replaceAll(BOLD_OFF, ""),
        bigLabel: sayIn(tl, x.amountLabel, false),
        footer: tl("scFooter"),
      };
      const star = (str: string) => str.replaceAll(BOLD_ON, "*").replaceAll(BOLD_OFF, "*");
      const text = `${spec.emoji} *${image.category}*\n${image.bullets.map((b) => `• ${star(b)}`).join("\n")}\n\n💰 *${image.big}* ${image.bigLabel}\n\n${image.footer} https://neravupg.com`;
      out[code] = { image, text };
    }
    return out;
  };
  const card = (x: Tip): DeckCard => ({
    id: x.id,
    kind: x.kind,
    typeLabel: t(x.kind === "in" ? "tipsEarn" : "tipsSave"),
    head: say(x.head),
    amount: "money" in x.amount ? plain(x.amount.money) : say(x.amount.text),
    amountLabel: say(x.amountLabel),
    ahead: x.ahead ? say(x.ahead) : undefined,
    level: x.level,
    levelLabel: t(LEVEL_LABEL[x.level]),
    factors: topFactors(x.factors).map((f) => ({ icon: ICON[f.key], label: t(FACTOR_LABEL[f.key]), n: f.n, note: say(f.note) })),
    sureN: x.sure.n,
    sureLabel: t("tipsSure"),
    sureNote: say(x.sure.note),
    action: say(x.action),
    // What goes to a fellow owner: no names, no room numbers, and a small neravu line.
    shares: sharesOf(x),
  });

  return (
    <div className="max-lg:-mt-2 max-lg:-mb-20">
      <div className="hidden lg:block">
        <PageHeader title={t("tipsTitle")} subtitle={t("tipsSub")} />
      </div>
      {tips.length === 0 ? (
        <EmptyState title={t("tipsEmptyTitle")} body={t("tipsEmptyBody")} />
      ) : (
        <TipsDeck cards={tips.map(card)} text={{ howBig: t("tipsHowBig"), notNow: t("tipsNotNow"), share: t("tipsShare"), swipe: t("tipsSwipe"), count: t("tipsCount", { n: "{n}", total: "{total}" }), langTitle: t("scLangTitle") }} ownerId={owner.id} lang={lang} />
      )}
    </div>
  );
}
