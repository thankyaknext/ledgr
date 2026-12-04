import { requireSession } from "@/lib/auth/session";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { FormAlert } from "@/components/ui/form-alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NameForm, PasswordForm } from "@/features/auth/account-forms";
import { PrivacyText } from "@/features/time-clock/components/privacy-notice";

export const metadata = { title: "Account" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const ctx = await requireSession();
  const denied = (await searchParams).denied === "turning";
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Account" description={`${ctx.email} · ${ROLE_LABEL[ctx.role]} at ${ctx.org.name}`} />
      {denied ? <FormAlert tone="info">This trial version only has the Turning lathe checklist, and you are not assigned to Turning. Ask an admin to add you.</FormAlert> : null}
      <Card><CardHeader><CardTitle>Profile</CardTitle></CardHeader><CardContent><NameForm initial={ctx.profile.full_name} /></CardContent></Card>
      <Card><CardHeader><CardTitle>Password</CardTitle></CardHeader><CardContent><PasswordForm email={ctx.email} /></CardContent></Card>
      <Card className="bg-surface"><CardHeader><CardTitle>Location privacy</CardTitle></CardHeader><CardContent><PrivacyText /></CardContent></Card>
    </div>
  );
}
