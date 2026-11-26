import { redirect } from "next/navigation";
import { PasswordInput } from "@/components/password-input";
import { currentAdmin } from "@/lib/admin-auth";
import { adminSignIn } from "@/app/actions/admin";
import { ActionForm } from "@/components/action-form";
import { LogoMark } from "@/components/logo";

export const metadata = { title: "Admin sign in" };

export default async function AdminLoginPage() {
  if (await currentAdmin()) redirect("/admin");
  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <div className="mb-6 flex items-center justify-center gap-3">
        <LogoMark className="h-10 w-10" />
        <span className="text-lg font-bold text-brand-900">Neravu admin</span>
      </div>
      <div className="card p-5">
        <ActionForm action={adminSignIn} submitLabel="Sign in" submitClassName="btn-primary w-full justify-center">
          <label className="block">
            <span className="label">User</span>
            <input name="user" className="input" autoComplete="username" autoCapitalize="none" required data-testid="admin-user" />
          </label>
          <label className="block">
            <span className="label">Password</span>
            <PasswordInput name="password" autoComplete="current-password" required data-testid="admin-password" showLabel="Show password" hideLabel="Hide password" />
          </label>
        </ActionForm>
      </div>
    </div>
  );
}
