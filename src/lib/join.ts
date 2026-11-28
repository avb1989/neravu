import { isLang } from "@/lib/i18n";

export type JoinInput = {
  name: string;
  phone: string;
  email: string;
  occupation: string;
  gender?: string;
  emergencyName: string;
  emergencyPhone: string;
  permanentAddress?: string;
  language: string;
};

export type JoinClean = {
  name: string;
  phone: string;
  email: string;
  occupation: string | null;
  gender: string | null;
  idType: string | null;
  idNumber: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  permanentAddress: string | null;
  language: string | null;
};

const digitsOf = (s: string) => s.replace(/\D/g, "");

/** Last 10 digits: so "+91 98450 11122" and "9845011122" count as the same person. */
export function phoneKey(phone: string): string {
  return digitsOf(phone).slice(-10);
}

/** Validate a public Join form. Errors are message keys so the caller can translate them. */
export function cleanJoin(
  i: JoinInput,
): { error: "errJoinName" | "errJoinPhone" | "errJoinEmailNeeded" | "errJoinEmail" | "errJoinGender" } | { value: Omit<JoinClean, "idType" | "idNumber"> } {
  const name = i.name.trim().slice(0, 80);
  if (name.length < 2) return { error: "errJoinName" };
  const phone = i.phone.trim().slice(0, 20);
  if (!/^[0-9+\-\s()]{10,20}$/.test(phone) || phoneKey(phone).length < 10) return { error: "errJoinPhone" };
  const email = i.email.trim().slice(0, 120);
  // The email is required: receipts, rent reminders and notices reach the tenant there.
  if (!email) return { error: "errJoinEmailNeeded" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "errJoinEmail" };
  const gender = ["MALE", "FEMALE"].includes(i.gender ?? "") ? i.gender! : null;
  if (!gender) return { error: "errJoinGender" };
  const emergencyPhone = i.emergencyPhone.trim().slice(0, 20);
  return {
    value: {
      name,
      phone,
      email,
      occupation: i.occupation.trim().slice(0, 80) || null,
      gender,
      emergencyName: i.emergencyName.trim().slice(0, 80) || null,
      emergencyPhone: emergencyPhone || null,
      permanentAddress: (i.permanentAddress ?? "").trim().slice(0, 300) || null,
      language: isLang(i.language) ? i.language : null,
    },
  };
}
