import { VoicePlayer } from "@/components/voice-player";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { asLang, makeT } from "@/lib/i18n";
import { fmtDate } from "@/lib/format";
import { Card } from "@/components/ui";
import { PhotoLarge } from "@/components/photo-lightbox";
import { I18nProvider } from "@/lib/i18n/client";
import { catalogVersion } from "@/lib/i18n/dict";

export const metadata = { title: "Repair request", robots: { index: false, follow: false } };

/**
 * What a fixer opens from the WhatsApp message: the problem as the tenant wrote it, with the photo, video and voice note.
 * No login. It shows the PG, the room and the problem, and never the tenant's name or number.
 */
export default async function RepairSharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) notFound();
  const c = await db.complaint.findUnique({
    where: { shareToken: token },
    select: {
      title: true,
      details: true,
      createdAt: true,
      photoMime: true,
      videoMime: true,
      audioMime: true,
      property: { select: { name: true } },
      tenant: { select: { bed: { select: { room: { select: { number: true } } } } } },
      owner: { select: { businessName: true, name: true, language: true } },
    },
  });
  if (!c) notFound();
  const lang = asLang(c.owner.language);
  const t = makeT(lang);
  const pg = c.owner.businessName ?? c.property?.name ?? c.owner.name;
  const room = c.tenant?.bed?.room.number;
  return (
    <Card>
      <p className="text-sm text-muted">{t("rpPublicFrom", { pg })}{room ? ` · ${t("rpPublicRoom", { n: room })}` : ""}</p>
      <h1 className="mt-1 text-lg font-semibold text-brand-900" data-testid="share-title">{c.title}</h1>
      {c.details && <p className="mt-2 text-base whitespace-pre-line" data-testid="share-details">{c.details}</p>}
      <p className="mt-2 text-xs text-muted">{fmtDate(c.createdAt, lang)}</p>
      <div className="mt-4 space-y-3">
        {c.photoMime && (
          // Tap the photo to open it large: zoom in and out (tap, pinch or the buttons), and download it. In the owner's language, like the rest of the page.
          <div data-testid="share-photo">
            <I18nProvider lang={lang} version={catalogVersion(lang)}>
              <PhotoLarge src={`/r/${token}/photo`} alt={c.title} />
            </I18nProvider>
          </div>
        )}
        {c.videoMime && <video src={`/r/${token}/video`} controls playsInline preload="metadata" className="max-h-96 w-full rounded-xl bg-black" data-testid="share-video" />}
        {c.audioMime && <VoicePlayer src={`/r/${token}/audio`} cantPlay={t("mtAudioCantPlay")} className="w-full" testid="share-audio" />}
      </div>
      <p className="mt-4 text-xs text-muted">{t("rpPublicNote")}</p>
    </Card>
  );
}
