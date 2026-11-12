import { LogoMark } from "@/components/logo";
import { LanguageSwitcher } from "@/components/language-switcher";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col px-4 pb-8">
      {/* The top bar stays on the screen while the page scrolls. */}
      <div className="sticky top-0 z-40 -mx-4 flex h-16 items-center justify-between gap-2 bg-canvas/90 px-4 backdrop-blur" data-testid="top-bar">
        <LogoMark className="h-9 w-9 shrink-0" />
        <LanguageSwitcher />
      </div>
      <div className="my-auto py-4">{children}</div>
    </div>
  );
}
