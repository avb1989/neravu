import SignupPage, { generateMetadata as signupMetadata } from "../../signup/page";

/**
 * The link an owner shares: /refer/CODE. The address itself says it is a referral. It shows the same page as /signup?ref=CODE
 * (which keeps working for links already sent): the invite card, then the sign-up form.
 */
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return signupMetadata({ searchParams: Promise.resolve({ ref: code }) });
}

export default async function ReferPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return SignupPage({ searchParams: Promise.resolve({ ref: code }) });
}
