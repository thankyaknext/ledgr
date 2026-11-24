import { redirect } from "next/navigation";
import { SetupForm } from "@/features/auth/setup-form";
import { setupAvailable } from "@/features/auth/actions";

export const metadata = { title: "First-run setup" };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (!(await setupAvailable())) redirect("/");
  return <SetupForm />;
}
