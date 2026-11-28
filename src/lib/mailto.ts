/** A link that opens the person's own email app (Gmail on most phones) with the message ready. For sharing a link with someone who has no email on file here. */
export function mailtoLink(subject: string, body: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
