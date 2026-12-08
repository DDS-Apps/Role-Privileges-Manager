import { useMemo } from "react";
import type { Privilege } from "@shared/schema";
import type { AppLanguage } from "@shared/employee-display";
import { privilegeRoleLabel } from "@shared/privilege-display";
import { parseReportRole } from "@/lib/parse-report-role";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

const COL_HEADERS: Record<
  AppLanguage,
  { subArea: string; report: string; description: string; owner: string; outputs: string }
> = {
  en: {
    subArea: "Sub area",
    report: "Report name",
    description: "Description",
    owner: "Owner",
    outputs: "Output fields",
  },
  ar: {
    subArea: "المنطقة الفرعية",
    report: "اسم التقرير",
    description: "الوصف",
    owner: "المسؤول",
    outputs: "حقول المخرجات",
  },
};

interface ReportsRoleTableProps {
  roles: Privilege[];
  language: AppLanguage;
  roleSelections: Record<string, boolean>;
  onToggle: (id: string, checked: boolean) => void;
  assignedPrivilegeIds?: Set<string>;
  assignedLabel?: string;
  className?: string;
}

function displayField(
  privilege: Privilege,
  language: AppLanguage,
  field: keyof ReturnType<typeof parseReportRole>,
): string {
  const en = parseReportRole(privilege.role);
  if (language === "en") return en[field];
  const arSource = privilege.roleAr?.trim()
    ? parseReportRole(privilege.roleAr)
    : parseReportRole(privilegeRoleLabel(privilege, "ar"));
  const arVal = arSource[field];
  return arVal || en[field];
}

export function ReportsRoleTable({
  roles,
  language,
  roleSelections,
  onToggle,
  assignedPrivilegeIds,
  assignedLabel,
  className,
}: ReportsRoleTableProps) {
  const h = COL_HEADERS[language];

  const groups = useMemo(() => {
    const byArea = new Map<string, Privilege[]>();
    for (const role of roles) {
      const key = displayField(role, language, "subArea") || "—";
      const list = byArea.get(key);
      if (list) list.push(role);
      else byArea.set(key, [role]);
    }
    return Array.from(byArea.entries())
      .sort(([a], [b]) => a.localeCompare(b, language))
      .map(([subArea, items]) => ({
        subArea,
        items: items.sort((a, b) =>
          displayField(a, language, "reportName").localeCompare(
            displayField(b, language, "reportName"),
            language,
          ),
        ),
      }));
  }, [roles, language]);

  return (
    <div
      className={cn(
        "max-h-80 min-w-0 overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900",
        className,
      )}
    >
      {groups.map((group) => (
        <section key={group.subArea}>
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-100 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
            <p className="min-w-0 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300" dir="auto">
              <span className="me-2 font-medium normal-case text-slate-400">{h.subArea}</span>
              {group.subArea}
            </p>
            <span className="shrink-0 text-xs text-slate-500">{group.items.length}</span>
          </div>
          <ul>
            {group.items.map((role) => {
              const isAssigned = assignedPrivilegeIds?.has(role.id);
              const reportName = displayField(role, language, "reportName");
              const description = displayField(role, language, "description");
              const owner = displayField(role, language, "owner");
              const outputs = displayField(role, language, "outputs");
              return (
                <li key={role.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <label
                    className={cn(
                      "flex cursor-pointer items-start gap-3 px-3 py-2.5",
                      isAssigned
                        ? "bg-teal-50/70 dark:bg-teal-950/20"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/60",
                    )}
                  >
                    <Checkbox
                      className="mt-0.5"
                      checked={roleSelections[role.id] || false}
                      onCheckedChange={(checked) =>
                        onToggle(role.id, checked === true)
                      }
                      data-testid={`modal-checkbox-role-${role.id}`}
                      aria-label={reportName}
                    />
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="block text-sm font-medium text-slate-800 break-words dark:text-slate-100" dir="auto">
                        {reportName}
                      </span>
                      {isAssigned && assignedLabel && (
                        <span className="block text-[10px] font-medium uppercase tracking-wide text-teal-700 dark:text-teal-400">
                          {assignedLabel}
                        </span>
                      )}
                      {description && (
                        <span className="block text-xs leading-snug text-slate-600 break-words dark:text-slate-300" dir="auto">
                          {description}
                        </span>
                      )}
                      {owner && (
                        <span className="block text-xs text-slate-500 break-words dark:text-slate-400" dir="auto">
                          <span className="font-medium">{h.owner}: </span>
                          {owner}
                        </span>
                      )}
                      {outputs && (
                        <span className="block text-xs leading-snug text-slate-400 break-words [overflow-wrap:anywhere] dark:text-slate-500" dir="auto">
                          <span className="font-medium text-slate-500">{h.outputs}: </span>
                          {outputs}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
