import { WhatsAppIcon } from "@/components/icons";

/** A short line that says a WhatsApp message goes out (by itself, or when the action next to it is done). Shown before the action. */
export function WaNote({ children, testid = "wa-note" }: { children: React.ReactNode; testid?: string }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-[#e6f6f2] px-3 py-2 text-sm text-[#0b5d52]" data-testid={testid}>
      <WhatsAppIcon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
