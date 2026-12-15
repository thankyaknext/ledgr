import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, PenLine } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { visibleModules } from "@/features/registry";

export const metadata = { title: "Log" };

export default async function LogHubPage() {
  const ctx = await requireSession();
  const modules = visibleModules(ctx.departments.map((d) => d.key), ctx.myDepartments);
  if (modules.length === 1) redirect(modules[0]!.basePath);
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader icon={PenLine} tone="teal" title="Log" description="What are you recording?" />
      {modules.length === 0 ? (
        <EmptyState icon={PenLine} title="No departments assigned" description="Ask an admin to add you to a department." />
      ) : (
        <ul className="space-y-3">
          {modules.flatMap((m) =>
            m.quickActions.map((a) => (
              <li key={m.key + a.label}>
                <Link href={a.href} className="flex min-h-16 items-center gap-3 rounded-lg border border-border px-4 hover:bg-surface">
                  <m.icon className="size-5 text-accent" aria-hidden />
                  <span className="flex-1">
                    <span className="block font-medium">{a.label}</span>
                    <span className="block text-sm text-muted">{m.name}</span>
                  </span>
                  <ArrowRight className="size-4 text-muted" aria-hidden />
                </Link>
              </li>
            )),
          )}
        </ul>
      )}
    </div>
  );
}
