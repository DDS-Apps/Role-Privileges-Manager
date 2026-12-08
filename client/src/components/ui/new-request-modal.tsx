import { useState, useEffect, useMemo, useRef } from "react";
import { Loader2, Calendar, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Assignment, Company, Employee, Privilege } from "@shared/schema";
import type { AppLanguage } from "@shared/employee-display";
import { companyDisplayName, employeeDisplayName } from "@shared/employee-display";
import {
  catalogFunctionLabel,
  catalogModuleLabel,
} from "@shared/catalog-i18n";
import { privilegeRoleLabel } from "@shared/privilege-display";
import { cn } from "@/lib/utils";
import {
  filterEmployeesByCompanyContext,
  searchCompanyEmployees,
} from "@/lib/employee-search";
import { CurrentPrivilegesPanel } from "@/components/ui/current-privileges-panel";
import { ReportsRoleTable } from "@/components/ui/reports-role-table";
import { isReportsFunction } from "@/lib/parse-report-role";
import {
  catalogFunctionsForModule,
  privilegeShownUnderFunction,
} from "@shared/report-placement";

interface NewRequestModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: {
    module: string;
    function: string;
    rolesSelected: string[];
    startDate: string;
    endDate: string | null;
  }) => Promise<void>;
  privileges: Privilege[];
  assignments?: Assignment[];
  employees?: Employee[];
  companyId?: string;
  companies?: Company[];
  employeeId?: string;
  requireEmployeeSearch?: boolean;
  onEmployeeIdChange?: (employeeId: string) => void;
  language?: AppLanguage;
  isSubmitting: boolean;
  t: {
    newRequest: string;
    employee: string;
    searchEmployee: string;
    selectEmployee: string;
    externalEmployee: string;
    externalBadge: string;
    module: string;
    function: string;
    role: string;
    startDate: string;
    endDate: string;
    submitRequest: string;
    submitting: string;
    cancel: string;
    selectAll: string;
    unselectAll: string;
    currentPrivileges: string;
    noCurrentPrivileges: string;
    alreadyAssigned: string;
    searchHintLargeRoster: string;
    noPriorAccess: string;
    filterCompany: string;
    allCompanies: string;
  };
}

export function NewRequestModal({
  open,
  onClose,
  onSubmit,
  privileges,
  assignments = [],
  employees = [],
  companyId = "",
  companies = [],
  employeeId = "",
  requireEmployeeSearch = false,
  onEmployeeIdChange,
  language = "en",
  isSubmitting,
  t,
}: NewRequestModalProps) {
  const [selectedModule, setSelectedModule] = useState("");
  const [selectedFunction, setSelectedFunction] = useState("");
  const [roleSelections, setRoleSelections] = useState<Record<string, boolean>>({});
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [endDate, setEndDate] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [externalEmployeeOnly, setExternalEmployeeOnly] = useState(false);
  const [legalCompanyFilter, setLegalCompanyFilter] = useState("all");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isExternalEmployee = (emp: Employee) =>
    Boolean(companyId && emp.legalCompanyId !== companyId);

  const selectedEmployee = employees.find((e) => e.id === employeeId);

  const assignedPrivilegeIds = useMemo(() => {
    if (!employeeId || !companyId) return new Set<string>();
    const assignment = assignments.find(
      (a) => a.companyId === companyId && a.employeeId === employeeId,
    );
    return new Set(assignment?.privilegeIds ?? []);
  }, [assignments, companyId, employeeId]);

  const employeesInScope = useMemo(
    () =>
      filterEmployeesByCompanyContext(
        employees,
        companyId,
        externalEmployeeOnly,
      ),
    [employees, companyId, externalEmployeeOnly],
  );

  const companyFilterOptions = useMemo(() => {
    const ids = new Set(employeesInScope.map((e) => e.legalCompanyId));
    return companies
      .filter((c) => ids.has(c.id))
      .sort((a, b) =>
        companyDisplayName(a, language).localeCompare(
          companyDisplayName(b, language),
          language,
        ),
      );
  }, [employeesInScope, companies, language]);

  const filteredEmployees = useMemo(
    () =>
      searchCompanyEmployees(employees, {
        companyId,
        externalOnly: externalEmployeeOnly,
        legalCompanyFilter,
        query: employeeSearch,
        language,
      }),
    [
      employees,
      employeeSearch,
      companyId,
      externalEmployeeOnly,
      legalCompanyFilter,
      language,
    ],
  );

  const companyEmployeeCount = useMemo(() => {
    if (legalCompanyFilter && legalCompanyFilter !== "all") {
      return employeesInScope.filter(
        (e) => e.legalCompanyId === legalCompanyFilter,
      ).length;
    }
    return employeesInScope.length;
  }, [employeesInScope, legalCompanyFilter]);

  useEffect(() => {
    if (!open) {
      setSelectedModule("");
      setSelectedFunction("");
      setRoleSelections({});
      setStartDate(new Date().toISOString().split("T")[0]);
      setEndDate("");
      setEmployeeSearch("");
      setExternalEmployeeOnly(false);
      setLegalCompanyFilter("all");
      return;
    }
    if (requireEmployeeSearch) {
      const timer = window.setTimeout(() => searchInputRef.current?.focus(), 100);
      return () => window.clearTimeout(timer);
    }
  }, [open, requireEmployeeSearch]);

  const employeesWithAccessInCompany = useMemo(() => {
    const ids = new Set<string>();
    for (const assignment of assignments) {
      if (assignment.companyId === companyId && assignment.privilegeIds.length > 0) {
        ids.add(assignment.employeeId);
      }
    }
    return ids;
  }, [assignments, companyId]);

  useEffect(() => {
    if (!requireEmployeeSearch || !employeeId) return;
    const stillVisible = filteredEmployees.some((e) => e.id === employeeId);
    if (!stillVisible) onEmployeeIdChange?.("");
  }, [
    externalEmployeeOnly,
    legalCompanyFilter,
    filteredEmployees,
    employeeId,
    requireEmployeeSearch,
    onEmployeeIdChange,
  ]);

  useEffect(() => {
    if (
      legalCompanyFilter !== "all" &&
      !companyFilterOptions.some((c) => c.id === legalCompanyFilter)
    ) {
      setLegalCompanyFilter("all");
    }
  }, [legalCompanyFilter, companyFilterOptions]);

  const modules = useMemo(() => {
    const mods = new Set(privileges.map(p => p.module));
    return Array.from(mods).sort((a, b) =>
      catalogModuleLabel(a, language).localeCompare(
        catalogModuleLabel(b, language),
        language,
      ),
    );
  }, [privileges, language]);

  const functions = useMemo(() => {
    if (!selectedModule) return [];
    return catalogFunctionsForModule(privileges, selectedModule).sort((a, b) =>
      catalogFunctionLabel(selectedModule, a, language).localeCompare(
        catalogFunctionLabel(selectedModule, b, language),
        language,
      ),
    );
  }, [privileges, selectedModule, language]);

  const roles = useMemo(() => {
    if (!selectedModule || !selectedFunction) return [];
    return privileges
      .filter((p) =>
        privilegeShownUnderFunction(p, selectedModule, selectedFunction),
      )
      .sort((a, b) =>
        privilegeRoleLabel(a, language).localeCompare(
          privilegeRoleLabel(b, language),
          language,
        ),
      );
  }, [privileges, selectedModule, selectedFunction, language]);

  const dutyRoles = useMemo(
    () => roles.filter((role) => !isReportsFunction(role.function)),
    [roles],
  );
  const reportRoles = useMemo(
    () => roles.filter((role) => isReportsFunction(role.function)),
    [roles],
  );

  useEffect(() => {
    if (roles.length > 0) {
      const selections: Record<string, boolean> = {};
      roles.forEach((r) => {
        selections[r.id] = !isReportsFunction(r.function);
      });
      setRoleSelections(selections);
    }
  }, [roles]);

  useEffect(() => {
    setSelectedFunction("");
    setRoleSelections({});
  }, [selectedModule]);

  const setGroupChecked = (list: { id: string }[], checked: boolean) => {
    setRoleSelections((prev) => {
      const next = { ...prev };
      for (const role of list) next[role.id] = checked;
      return next;
    });
  };

  const handleSubmit = async () => {
    const selectedRoles = Object.entries(roleSelections)
      .filter(([_, isSelected]) => isSelected)
      .map(([id]) => id);

    await onSubmit({
      module: selectedModule,
      function: selectedFunction,
      rolesSelected: selectedRoles,
      startDate,
      endDate: endDate || null,
    });
  };

  const countSelected = (list: { id: string }[]) =>
    list.filter((role) => roleSelections[role.id]).length;
  const dutySelectedCount = countSelected(dutyRoles);
  const reportSelectedCount = countSelected(reportRoles);
  const selectedCount = dutySelectedCount + reportSelectedCount;
  const reportsLabel = selectedModule
    ? catalogFunctionLabel(selectedModule, "Reports", language)
    : "Reports";
  const hasEmployee = !requireEmployeeSearch || Boolean(employeeId);
  const canSubmit =
    hasEmployee && selectedModule && selectedFunction && selectedCount > 0 && startDate;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        className={cn(
          "max-h-[90vh] min-w-0 overflow-x-hidden overflow-y-auto",
          reportRoles.length > 0 ? "max-w-3xl" : "max-w-lg",
        )}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            {t.newRequest}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {requireEmployeeSearch ? (
            <div>
              <Label className="mb-1.5 block text-sm font-medium">{t.employee}</Label>
              <div className="mb-2 flex items-center gap-2">
                <Checkbox
                  id="modal-external-employee"
                  checked={externalEmployeeOnly}
                  onCheckedChange={(v) => setExternalEmployeeOnly(v === true)}
                  data-testid="modal-checkbox-external-employee"
                />
                <Label
                  htmlFor="modal-external-employee"
                  className="cursor-pointer text-sm font-normal text-slate-600"
                >
                  {t.externalEmployee}
                </Label>
              </div>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    ref={searchInputRef}
                    value={employeeSearch}
                    onChange={(e) => setEmployeeSearch(e.target.value)}
                    placeholder={t.searchEmployee}
                    className="pl-9"
                    data-testid="modal-search-employee"
                    autoComplete="off"
                  />
                </div>
                <Select
                  value={legalCompanyFilter}
                  onValueChange={setLegalCompanyFilter}
                >
                  <SelectTrigger
                    className="w-[11.5rem] shrink-0"
                    data-testid="modal-filter-company"
                    aria-label={t.filterCompany}
                  >
                    <SelectValue placeholder={t.filterCompany} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t.allCompanies}</SelectItem>
                    {companyFilterOptions.map((company) => (
                      <SelectItem key={company.id} value={company.id}>
                        {companyDisplayName(company, language)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!employeeSearch.trim() && companyEmployeeCount > 50 && (
                <p className="mt-1 text-xs text-amber-700">
                  {companyEmployeeCount.toLocaleString()} {t.searchHintLargeRoster}
                </p>
              )}
              <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50">
                {filteredEmployees.length === 0 ? (
                  <p className="px-3 py-4 text-center text-sm text-slate-500">
                    {!employeeSearch.trim() && companyEmployeeCount > 50
                      ? t.searchHintLargeRoster
                      : t.selectEmployee}
                  </p>
                ) : (
                  filteredEmployees.map((emp) => {
                    const external = isExternalEmployee(emp);
                    const legalCompany = companies.find(
                      (c) => c.id === emp.legalCompanyId,
                    );
                    return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => onEmployeeIdChange?.(emp.id)}
                      className={cn(
                        "flex w-full flex-col gap-0.5 border-b border-slate-100 px-3 py-2 text-left last:border-0 hover:bg-white",
                        employeeId === emp.id && "bg-teal-50",
                      )}
                      data-testid={`modal-employee-${emp.id}`}
                    >
                      <span className="text-sm font-medium text-slate-900">
                        {employeeDisplayName(emp, language)}
                      </span>
                      <span className="text-xs text-slate-500">
                        {emp.id}
                        {emp.email ? ` · ${emp.email}` : ""}
                        {!employeesWithAccessInCompany.has(emp.id) && (
                          <span className="text-teal-700"> · {t.noPriorAccess}</span>
                        )}
                      </span>
                      {external && legalCompany && (
                        <span className="text-xs text-orange-600">
                          {legalCompany.name} · {t.externalBadge}
                        </span>
                      )}
                    </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            selectedEmployee && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-xs text-slate-500">{t.employee}</p>
                <p className="font-medium text-slate-900">{selectedEmployee.name}</p>
                <p className="text-xs text-slate-600">{selectedEmployee.id}</p>
                {isExternalEmployee(selectedEmployee) && (
                  <p className="mt-1 text-xs text-orange-600">{t.externalBadge}</p>
                )}
              </div>
            )
          )}

          {hasEmployee && (
            <CurrentPrivilegesPanel
              privileges={privileges}
              assignedPrivilegeIds={assignedPrivilegeIds}
              title={t.currentPrivileges}
              emptyMessage={t.noCurrentPrivileges}
              variant="teal"
            />
          )}

          <div>
            <Label className="text-sm font-medium mb-1.5 block">{t.module}</Label>
            <Select value={selectedModule} onValueChange={setSelectedModule}>
              <SelectTrigger data-testid="modal-select-module">
                <SelectValue placeholder={`Select ${t.module.toLowerCase()}`} />
              </SelectTrigger>
              <SelectContent>
                {modules.map(m => (
                  <SelectItem key={m} value={m}>
                    {catalogModuleLabel(m, language)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-sm font-medium mb-1.5 block">{t.function}</Label>
            <Select 
              value={selectedFunction} 
              onValueChange={setSelectedFunction}
              disabled={!selectedModule}
            >
              <SelectTrigger data-testid="modal-select-function">
                <SelectValue placeholder={`Select ${t.function.toLowerCase()}`} />
              </SelectTrigger>
              <SelectContent>
                {functions.map(f => (
                  <SelectItem key={f} value={f}>
                    {catalogFunctionLabel(selectedModule, f, language)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {roles.length > 0 && (
            <div className="min-w-0">
              <div className="mb-2 flex items-center justify-between gap-3">
                <Label className="min-w-0 text-sm font-medium">
                  {dutyRoles.length > 0
                    ? `${t.role} (${dutySelectedCount}/${dutyRoles.length})`
                    : `${reportsLabel} (${reportSelectedCount}/${reportRoles.length})`}
                </Label>
                <div className="flex shrink-0 gap-2">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() =>
                      setGroupChecked(
                        dutyRoles.length > 0 ? dutyRoles : reportRoles,
                        true,
                      )
                    }
                    className="h-7 shrink-0 px-2 text-xs"
                  >
                    {t.selectAll}
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() =>
                      setGroupChecked(
                        dutyRoles.length > 0 ? dutyRoles : reportRoles,
                        false,
                      )
                    }
                    className="h-7 shrink-0 px-2 text-xs"
                  >
                    {t.unselectAll}
                  </Button>
                </div>
              </div>
              {dutyRoles.length > 0 && (
                <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-900">
                  {dutyRoles.map((role) => {
                    const isAssigned = assignedPrivilegeIds.has(role.id);
                    return (
                      <label
                        key={role.id}
                        className={cn(
                          "flex cursor-pointer items-start gap-2 rounded p-2",
                          isAssigned
                            ? "bg-teal-50/80 hover:bg-teal-50"
                            : "hover:bg-slate-100 dark:hover:bg-slate-800",
                        )}
                      >
                        <Checkbox
                          checked={roleSelections[role.id] || false}
                          onCheckedChange={(checked) =>
                            setRoleSelections((prev) => ({
                              ...prev,
                              [role.id]: checked as boolean,
                            }))
                          }
                          data-testid={`modal-checkbox-role-${role.id}`}
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span
                            className="break-words text-sm text-slate-700 dark:text-slate-300"
                            dir="auto"
                          >
                            {privilegeRoleLabel(role, language)}
                          </span>
                          {isAssigned && (
                            <span className="text-[10px] font-medium uppercase tracking-wide text-teal-700">
                              {t.alreadyAssigned}
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              {reportRoles.length > 0 && (
                <div className={cn(dutyRoles.length > 0 && "mt-3")}>
                  {dutyRoles.length > 0 && (
                    <div className="mb-1.5 flex items-center justify-between gap-3">
                      <p className="min-w-0 text-sm font-medium text-slate-800 dark:text-slate-100">
                        {reportsLabel} ({reportSelectedCount}/{reportRoles.length})
                      </p>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setGroupChecked(reportRoles, true)}
                          className="h-7 shrink-0 px-2 text-xs"
                        >
                          {t.selectAll}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setGroupChecked(reportRoles, false)}
                          className="h-7 shrink-0 px-2 text-xs"
                        >
                          {t.unselectAll}
                        </Button>
                      </div>
                    </div>
                  )}
                  <ReportsRoleTable
                    roles={reportRoles}
                    language={language}
                    roleSelections={roleSelections}
                    onToggle={(id, checked) =>
                      setRoleSelections((prev) => ({ ...prev, [id]: checked }))
                    }
                    assignedPrivilegeIds={assignedPrivilegeIds}
                    assignedLabel={t.alreadyAssigned}
                  />
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-sm font-medium mb-1.5 block">{t.startDate}</Label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="pl-9"
                  data-testid="modal-input-start-date"
                />
              </div>
            </div>
            <div>
              <Label className="text-sm font-medium mb-1.5 block">{t.endDate}</Label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="pl-9"
                  data-testid="modal-input-end-date"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-700">
          <Button variant="outline" onClick={onClose} data-testid="modal-button-cancel">
            {t.cancel}
          </Button>
          <Button 
            onClick={handleSubmit} 
            disabled={!canSubmit || isSubmitting}
            data-testid="modal-button-submit"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                {t.submitting}
              </>
            ) : (
              t.submitRequest
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
