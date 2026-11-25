import { requireCap } from "@/lib/auth";
import { rupees } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import { ownerTips } from "@/lib/tips-server";
import { WEIGHT, type Msg, type Tip } from "@/lib/tips";
import { EmptyState, PageHeader } from "@/components/ui";
import { TipsDeck, type DeckCard } from "@/components/tips-deck";

export const metadata = { title: "PG Tips" };

const MONEY_VARS = new Set(["owed", "deposit", "amt", "price", "paid", "market", "rise", "fair", "wholesale", "low", "high"]);
const ICON: Record<string, string> = { money: "💰", soon: "⏰", worse: "📈", people: "👥", repeats: "🔁", risk: "⚠️", beds: "🛏️", pattern: "🔁" };
const FACTOR_LABEL: Record<string, MsgKey> = { money: "tfMoney", soon: "tfSoon", worse: "tfWorse", people: "tfPeople", repeats: "tfRepeats", risk: "tfRisk", beds: "tfBeds", pattern: "tfPattern" };
const VEG_EMOJI: Record<string, string> = { ONION: "🧅", TOMATO: "🍅", POTATO: "🥔", TUR_DAL: "🫘" };
const LEVEL_LABEL = { BIG: "tipsBig", MEDIUM: "tipsMedium", SMALL: "tipsSmall" } as const;

/** Three factors fit a phone screen: the ones that matter most for this tip, in their usual order. */
const topFactors = (fs: Tip["factors"]) => {
  const keep = new Set([...fs].sort((a, b) => b.n * WEIGHT[b.key] - a.n * WEIGHT[a.key]).slice(0, 3));
  return fs.filter((f) => keep.has(f));
};

export default async function TipsPage() {
  const owner = await requireCap("reports.view");
  const { t } = await getT();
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
      vars.emoji = VEG_EMOJI[vars.veg] ?? "🛒";
    }
    if (typeof vars.item === "string") {
      const room = String(vars.room ?? "");
      vars.what = `${t(`rwItem_${vars.item}` as MsgKey)}${room ? ` · ${t("rwRoom", { n: room })}` : ""}`;
    }
    return t(m.key as MsgKey, vars as never);
  };
  const plain = (n: number) => rupees(n);
  // Every tip goes out as a picture card. It carries no names or room numbers: the groceries card is built from its own figures, the others from the anonymous share text.
  const emojiOf = (id: string) => {
    const p = id.replace(/^sample-/, "").split("-")[0];
    return ({ over: "💰", empty: "🛏️", repair: "🔧", job: "🧰", heat: "🌡️", rain: "🌧️", season: "📅", gas: "🔥", power: "⚡", rent: "🏠" } as Record<string, string>)[p] ?? "💡";
  };
  const imageOf = (x: Tip): { image: DeckCard["image"]; caption: string } => {
    const v = x.share.vars;
    if (!(x.share.key === "tpGroceryShare" && v && typeof v.veg === "string")) {
      return {
        image: {
          emoji: emojiOf(x.id),
          title: say(x.share),
          lines: x.ahead ? [say(x.ahead)] : [],
          big: "money" in x.amount ? plain(x.amount.money) : say(x.amount.text),
          bigLabel: say(x.amountLabel),
          footer: t("tipsShareTail"),
        },
        caption: `${t("tipsShareTail")} neravupg.com`,
      };
    }
    const what = t(`vegName_${v.veg}` as MsgKey);
    const m = (n: unknown) => rupees(Number(n));
    return {
      image: {
        emoji: VEG_EMOJI[v.veg] ?? "🛒",
        title: t("tpGcTitle", { what, paid: m(v.paid) }),
        lines: [t("tpGcFair", { low: m(v.low), high: m(v.high) }), t("tpGcWhole", { wholesale: m(v.wholesale) })],
        big: m(v.amt),
        bigLabel: t("tpGroceryAmt"),
        footer: t("tipsShareTail"),
      },
      caption: `${t("tpGcCaption", { what, low: m(v.low), high: m(v.high) })}\n\nneravupg.com`,
    };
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
    ...imageOf(x),
    shareUrl: `https://wa.me/?text=${encodeURIComponent(`${say(x.share)}\n\n${t("tipsShareTail")} https://neravupg.com`)}`,
  });

  return (
    <div className="max-lg:-mt-2 max-lg:-mb-20">
      <div className="hidden lg:block">
        <PageHeader title={t("tipsTitle")} subtitle={t("tipsSub")} />
      </div>
      {tips.length === 0 ? (
        <EmptyState title={t("tipsEmptyTitle")} body={t("tipsEmptyBody")} />
      ) : (
        <TipsDeck cards={tips.map(card)} text={{ howBig: t("tipsHowBig"), notNow: t("tipsNotNow"), share: t("tipsShare"), swipe: t("tipsSwipe"), count: t("tipsCount", { n: "{n}", total: "{total}" }) }} />
      )}
    </div>
  );
}
