import { UserRound, IdCard, KeyRound, Palette, MapPin } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { PageHeader } from "@/components/workspace/page-header";
import { SectionHeading } from "@/components/workspace/section";
import { NameForm, PasswordForm } from "@/features/auth/account-forms";
import { PrivacyText } from "@/features/time-clock/components/privacy-notice";
import { TypeSetting } from "@/features/account/type-setting";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const ctx = await requireSession();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader icon={UserRound} title="Account" description={`${ctx.email} · ${ROLE_LABEL[ctx.role]} at ${ctx.org.name}`} />
      <div className="space-y-10">
        <section aria-labelledby="acc-profile">
          <SectionHeading id="acc-profile" title="Profile" icon={IdCard} band />
          <div className="px-1"><NameForm initial={ctx.profile.full_name} /></div>
        </section>
        <section aria-labelledby="acc-password">
          <SectionHeading id="acc-password" title="Password" icon={KeyRound} band />
          <div className="px-1"><PasswordForm email={ctx.email} /></div>
        </section>
        <section aria-labelledby="acc-look">
          <SectionHeading id="acc-look" title="Appearance" icon={Palette} band />
          <div className="space-y-5 px-1">
            <TypeSetting />
            <p className="text-xs text-muted">Light, Dark or System: use the sun / moon button at the top of every page. Both settings are saved on this device only.</p>
          </div>
        </section>
        <section aria-labelledby="acc-privacy">
          <SectionHeading id="acc-privacy" title="Location privacy" icon={MapPin} band />
          <div className="px-1 text-sm"><PrivacyText /></div>
        </section>
      </div>
    </div>
  );
}
