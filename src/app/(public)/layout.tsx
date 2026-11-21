import { LogoMark } from "@/components/logo";
import { LanguageButton, LanguageSwitcher } from "@/components/language-switcher";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col px-4 pb-8">
      {/* The top bar stays on the screen while the page scrolls. */}
      <div className="@container sticky top-0 z-40 -mx-4 flex h-16 items-center justify-between gap-2 bg-canvas/90 px-4 backdrop-blur" data-testid="top-bar">
        <LogoMark className="h-9 w-9 shrink-0" />
        {/* The four language buttons need about this much room. It is measured in rem against the bar itself, so a larger font setting on the phone switches to the compact button. */}
        <div className="hidden @min-[18rem]:block">
          <LanguageSwitcher />
        </div>
        <div className="@min-[18rem]:hidden">
          <LanguageButton />
        </div>
      </div>
      {/* Short pages sit in the middle of the screen. My PG does not: its header and tiles always start at the top. */}
      <div className="my-auto py-4 has-[[data-mypg]]:my-0 has-[[data-mypg]]:pt-0">{children}</div>
    </div>
  );
}
