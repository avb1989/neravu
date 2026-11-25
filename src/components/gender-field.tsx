import { IdGenderListener } from "@/components/id-gender-listener";

/** Gender as two one-tap choices (Male / Female). A plain radio group, so it works in any form. */
export function GenderField({
  label,
  options,
  defaultValue,
  required = false,
}: {
  label: string;
  options: { value: string; label: string }[];
  defaultValue?: string | null;
  required?: boolean;
}) {
  return (
    <fieldset className="sm:col-span-2" data-testid="gender-field">
      <legend className="label">{label}</legend>
      <IdGenderListener />
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <label key={o.value} className="cursor-pointer">
            <input type="radio" name="gender" value={o.value} defaultChecked={defaultValue === o.value} required={required} className="peer sr-only" />
            <span className="flex min-h-11 items-center justify-center rounded-xl border-2 border-line bg-white px-2 text-base font-semibold text-brand-900 peer-checked:border-brand-600 peer-checked:bg-brand-50 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const GENDERS = ["MALE", "FEMALE"] as const;
export const asGender = (v: unknown): string | null => (GENDERS as readonly string[]).includes(String(v)) ? String(v) : null;

/** Old records may still hold OTHER, so it still shows. New entries are Male or Female only. */
/** The message key for a stored gender, or null when it was never filled in. */
export const genderKey = (g: string | null | undefined) =>
  g === "MALE" ? ("genderMale" as const) : g === "FEMALE" ? ("genderFemale" as const) : g === "OTHER" ? ("genderOther" as const) : null;
/** English word for files (CSV, Excel). */
export const genderWord = (g: string | null | undefined) => (g === "MALE" ? "Male" : g === "FEMALE" ? "Female" : g === "OTHER" ? "Other" : "");
