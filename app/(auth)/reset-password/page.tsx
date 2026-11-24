import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ResetForm } from "@/features/auth/reset-form";

export const metadata = { title: "Choose a password" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/?notice=expired");
  const sp = await searchParams;
  return <ResetForm welcome={sp.welcome === "1"} email={user.email ?? ""} />;
}
