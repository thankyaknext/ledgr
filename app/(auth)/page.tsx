import { redirect } from "next/navigation";
import { LoginForm } from "@/features/auth/login-form";
import { setupAvailable } from "@/features/auth/actions";

export const dynamic = "force-dynamic";

const NOTICES: Record<string, string> = {
  reset: "Your password was updated. Sign in with the new password.",
  expired: "That link has expired or was already used. Request a new one.",
  signedout: "You have been signed out.",
  revoked: "Your access to this organization has been removed. Contact your shop administrator.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; notice?: string }> }) {
  if (await setupAvailable()) redirect("/setup");
  const sp = await searchParams;
  return <LoginForm next={sp.next} notice={sp.notice ? NOTICES[sp.notice] : undefined} />;
}
