"use client";

import { useState } from "react";
import { Field } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { useT } from "@/lib/i18n/client";

const digits = (s: string) => s.replace(/\D/g, "").slice(-10);

/**
 * The three sign-in boxes. When this phone has signed in before, the mobile number and the name are already filled in and the cursor waits in the
 * password box. If the person types a different number, the remembered name is cleared (it belongs to the other number). "Not you?" empties both.
 */
export function LoginFields({ remembered }: { remembered: { phone: string; name: string } | null }) {
  const t = useT();
  const [phone, setPhone] = useState(remembered?.phone ?? "");
  const [name, setName] = useState(remembered?.name ?? "");
  const [keepName, setKeepName] = useState(!!remembered);
  const prefilled = !!remembered && phone === remembered.phone && name === remembered.name;

  function onPhone(v: string) {
    setPhone(v);
    // A different number is a different person: drop the name that came with the remembered one.
    if (remembered && keepName && digits(v) !== remembered.phone) {
      setName("");
      setKeepName(false);
    }
    // Typing the remembered number again brings the name back.
    if (remembered && !keepName && digits(v) === remembered.phone && !name) {
      setName(remembered.name);
      setKeepName(true);
    }
  }

  return (
    <>
      {prefilled && (
        <p className="-mt-2 text-sm text-muted" data-testid="login-remembered">
          {t("loginWelcomeBack", { name: remembered!.name.split(" ")[0] })}{" "}
          <button type="button" className="font-medium text-brand-600 underline" data-testid="login-not-you" onClick={() => { setPhone(""); setName(""); setKeepName(false); }}>
            {t("loginNotYou")}
          </button>
        </p>
      )}
      <Field label={t("loginMobile")}>
        <input className="input" name="phone" type="tel" inputMode="numeric" autoComplete="username" required value={phone} onChange={(e) => onPhone(e.target.value)} />
      </Field>
      <Field label={t("loginName")} hint={t("loginNameHint")}>
        <input className="input" name="name" autoComplete="name" autoCapitalize="words" required minLength={2} value={name} onChange={(e) => { setName(e.target.value); setKeepName(false); }} />
      </Field>
      <Field label={t("password")}>
        <PasswordInput name="password" autoComplete="current-password" required autoFocus={prefilled} />
      </Field>
    </>
  );
}
