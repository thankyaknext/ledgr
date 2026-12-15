import { ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAndGoHome } from "@/features/auth/actions";

export const metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <div className="text-center">
      <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-md bg-surface text-muted">
        <ShieldOff className="size-5" aria-hidden />
      </div>
      <h1 className="auth-title text-2xl font-bold tracking-tight">No active organization</h1>
      <p className="mt-1 text-sm text-muted">
        Your account is not part of an active organization, or your access was removed. Contact your shop administrator.
      </p>
      <form action={signOutAndGoHome} className="mt-5">
        <Button type="submit" variant="secondary" className="w-full">Sign out</Button>
      </form>
    </div>
  );
}
