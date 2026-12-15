import * as React from "react";
import { PageHeader, type HeaderBullet } from "@/components/workspace/page-header";
import { ViewTabs } from "@/components/workspace/view-tabs";
import { getDepartmentModule } from "@/features/registry";

/** Department landing header: tinted icon tile, cover band, title, then the section view tabs. */
export function DepartmentHeader({
  department,
  active,
  description,
  bullets,
  actions,
  cover = true,
}: {
  department: string;
  active: string;
  description?: React.ReactNode;
  bullets?: HeaderBullet[];
  actions?: React.ReactNode;
  cover?: boolean;
}) {
  const mod = getDepartmentModule(department)!;
  return (
    <>
      <PageHeader icon={mod.icon} tone={mod.tone} title={mod.name} description={description ?? mod.description} bullets={bullets} actions={actions} cover={cover} />
      {mod.sections.length > 1 ? (
        <ViewTabs items={mod.sections.map((s) => ({ key: s.key, label: s.label, href: s.href, icon: s.icon }))} active={active} label="Sections" />
      ) : null}
    </>
  );
}
