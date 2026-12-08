import { useState, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  Building2,
  Users,
  UserRound,
  Filter,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronRight as ChevronRightIcon,
  ExternalLink,
  Plus,
  Minus,
  Trash2,
  Info,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import type { Employee, Privilege, Assignment, Company, PrivilegeRequest } from "@shared/schema";
import {
  companyDisplayName,
  employeeDisplayDepartment,
  employeeDisplayName,
  employeeDisplayTitle,
} from "@shared/employee-display";
import {
  catalogFunctionLabel,
  catalogModuleLabel,
  catalogRoleLabel,
  catalogSearchText,
} from "@shared/catalog-i18n";
import { displayFunctionForPrivilege } from "@shared/report-placement";
import { employeeMatchesQuery } from "@/lib/employee-search";
import type { AuthCompany } from "@/hooks/use-auth";
import { CompanySwitcher } from "@/components/ui/company-switcher";
import { cn } from "@/lib/utils";

export type AccessRowType =
  | "internal"
  | "external"
  | "no_access"
  | "internal_other_company";

export interface CompanyAccessRow {
  key: string;
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  employeeTitle?: string;
  legalCompanyId: string;
  legalCompanyName: string;
  accessCompanyId: string;
  accessCompanyName: string;
  module: string;
  function: string;
  role: string;
  rowType: AccessRowType;
  startDate?: string;
  endDate?: string | null;
}

interface RoleLeaf {
  role: string;
}

interface FunctionNode {
  function: string;
  roles: RoleLeaf[];
  startDate?: string;
  endDate?: string | null;
}

export interface ModuleInstance {
  key: string;
  module: string;
  accessCompanyId: string;
  accessCompanyName: string;
  isOtherCompany: boolean;
  functions: FunctionNode[];
  privilegeCount: number;
  primaryRole: string;
}

export interface ExternalAccessRow {
  key: string;
  companyId: string;
  companyName: string;
  module: string;
  function: string;
  roles: string[];
}

export interface EmployeeAccessGroup {
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  employeeTitle?: string;
  employeeDepartment?: string;
  lineManagerName?: string;
  legalCompanyName: string;
  legalCompanyId: string;
  rowType: AccessRowType;
  modulePills: string[];
  inCompanyModules: ModuleInstance[];
  primaryRoleSummary: string;
  externalRows: ExternalAccessRow[];
  externalCompanyCount: number;
}

type ViewTab = "internal" | "external" | "all" | "no_access";

interface CompanyAccessOverviewProps {
  privileges: Privilege[];
  assignments: Assignment[];
  requests: PrivilegeRequest[];
  employees: Employee[];
  companies: Company[];
  companyId: string;
  authCompanies?: AuthCompany[];
  selectedEmployeeId?: string;
  onSelectEmployee: (id: string) => void;
  onNewRequest: (employeeId: string) => void;
  onNewRequestFromToolbar: () => void;
  onDeletePrivilege: (employeeId: string, module?: string, functionName?: string) => void;
  onDeletePrivilegeFromToolbar?: () => void;
  language: "en" | "ar";
  viewingModules?: string;
  t: {
    title: string;
    subtitle: string;
    search: string;
    module: string;
    function: string;
    role: string;
    modulesCol: string;
    companyCol: string;
    externalCol: string;
    externalAccessTitle: string;
    privilegesCol: string;
    allModules: string;
    clearModules: string;
    modulesSelected: string;
    allFunctions: string;
    internal: string;
    external: string;
    externalUsersSummary: string;
    all: string;
    employee: string;
    employeeId: string;
    position: string;
    department: string;
    lineManager: string;
    type: string;
    legalCompany: string;
    accessCompany: string;
    noAccess: string;
    noResults: string;
    showing: string;
    of: string;
    rows: string;
    selectCompany: string;
    internalBadge: string;
    externalBadge: string;
    company: string;
    companies: string;
    otherCompanyAccess: string;
    newRequest: string;
    newPrivilege: string;
    deletePrivilege: string;
    actions: string;
    noEndDate: string;
  };
}

function formatExternalCompanyCount(
  count: number,
  t: CompanyAccessOverviewProps["t"],
): string {
  const unit = count === 1 ? t.company : t.companies;
  return `${count} ${unit}`;
}

const PAGE_SIZE = 20;

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

function buildPrivilegeMap(privileges: Privilege[]) {
  const map = new Map<string, Privilege>();
  for (const p of privileges) map.set(p.id, p);
  return map;
}

function buildEmployeeMap(employees: Employee[]) {
  const map = new Map<string, Employee>();
  for (const e of employees) map.set(e.id, e);
  return map;
}

function buildCompanyMap(companies: Company[]) {
  const map = new Map<string, Company>();
  for (const c of companies) map.set(c.id, c);
  return map;
}

function buildPrivilegeDateIndex(
  requests: PrivilegeRequest[],
): Map<string, { startDate: string; endDate: string | null }> {
  const index = new Map<string, { startDate: string; endDate: string | null }>();
  const eligible = requests
    .filter(
      (r) =>
        (r.requestType ?? "grant") === "grant" &&
        (r.status === "active" || r.status === "approved_pending_it"),
    )
    .sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );

  for (const req of eligible) {
    for (const privId of req.rolesSelected) {
      const key = `${req.employeeId}|${req.companyId}|${privId}`;
      if (!index.has(key)) {
        index.set(key, { startDate: req.startDate, endDate: req.endDate });
      }
    }
  }
  return index;
}

function companyLabelFromMap(
  companyMap: Map<string, Company>,
  companyId: string,
  language: "en" | "ar",
): string {
  const c = companyMap.get(companyId);
  return c ? companyDisplayName(c, language) : companyId;
}

function buildAccessRows(
  companyId: string,
  companyName: string,
  assignments: Assignment[],
  employees: Employee[],
  employeeMap: Map<string, Employee>,
  companyMap: Map<string, Company>,
  privilegeMap: Map<string, Privilege>,
  privilegeDateIndex: Map<string, { startDate: string; endDate: string | null }>,
  language: "en" | "ar",
): { accessRows: CompanyAccessRow[]; noAccessIds: Set<string> } {
  const rows: CompanyAccessRow[] = [];
  const withAccessInCtx = new Set<string>();

  const pushAssignment = (
    assignment: Assignment,
    emp: Employee,
    rowType: AccessRowType,
  ) => {
    const legalCompanyName = companyLabelFromMap(
      companyMap,
      emp.legalCompanyId,
      language,
    );
    const accessCompanyName = companyLabelFromMap(
      companyMap,
      assignment.companyId,
      language,
    );

    for (const privId of assignment.privilegeIds) {
      const priv = privilegeMap.get(privId);
      if (!priv) continue;
      const dates = privilegeDateIndex.get(
        `${emp.id}|${assignment.companyId}|${privId}`,
      );
      rows.push({
        key: `${emp.id}-${assignment.companyId}-${privId}-${rowType}`,
        employeeId: emp.id,
        employeeName: employeeDisplayName(emp, language),
        employeeEmail: emp.email,
        employeeTitle: employeeDisplayTitle(emp, language),
        legalCompanyId: emp.legalCompanyId,
        legalCompanyName,
        accessCompanyId: assignment.companyId,
        accessCompanyName,
        module: priv.module,
        function: displayFunctionForPrivilege(priv),
        role: priv.role,
        rowType,
        startDate: dates?.startDate,
        endDate: dates?.endDate,
      });
    }
  };

  // Access granted IN the selected company (internal + external users)
  for (const assignment of assignments) {
    if (assignment.companyId !== companyId) continue;
    const emp = employeeMap.get(assignment.employeeId);
    if (!emp) continue;
    withAccessInCtx.add(emp.id);
    const rowType: AccessRowType =
      emp.legalCompanyId === companyId ? "internal" : "external";
    pushAssignment(assignment, emp, rowType);
  }

  // Company employees with access in OTHER companies
  for (const assignment of assignments) {
    if (assignment.companyId === companyId) continue;
    const emp = employeeMap.get(assignment.employeeId);
    if (!emp || emp.legalCompanyId !== companyId) continue;
    if (assignment.privilegeIds.length === 0) continue;
    pushAssignment(assignment, emp, "internal_other_company");
  }

  const noAccessIds = new Set<string>();
  for (const emp of employees) {
    if (emp.legalCompanyId !== companyId) continue;
    if (!withAccessInCtx.has(emp.id)) {
      noAccessIds.add(emp.id);
      const legalCompanyName = companyLabelFromMap(
        companyMap,
        emp.legalCompanyId,
        language,
      );
      rows.push({
        key: `${emp.id}-no-access`,
        employeeId: emp.id,
        employeeName: employeeDisplayName(emp, language),
        employeeEmail: emp.email,
        employeeTitle: employeeDisplayTitle(emp, language),
        legalCompanyId: emp.legalCompanyId,
        legalCompanyName,
        accessCompanyId: companyId,
        accessCompanyName: companyName,
        module: "—",
        function: "—",
        role: "—",
        rowType: "no_access",
      });
    }
  }

  const representedInCompany = new Set(rows.map((r) => r.employeeId));
  for (const emp of employees) {
    if (emp.legalCompanyId !== companyId) continue;
    if (representedInCompany.has(emp.id)) continue;

    noAccessIds.add(emp.id);
    const legalCompanyName = companyLabelFromMap(
      companyMap,
      emp.legalCompanyId,
      language,
    );
    rows.push({
      key: `${emp.id}-no-access-fallback`,
      employeeId: emp.id,
      employeeName: employeeDisplayName(emp, language),
      employeeEmail: emp.email,
      employeeTitle: employeeDisplayTitle(emp, language),
      legalCompanyId: emp.legalCompanyId,
      legalCompanyName,
      accessCompanyId: companyId,
      accessCompanyName: companyName,
      module: "—",
      function: "—",
      role: "—",
      rowType: "no_access",
    });
    representedInCompany.add(emp.id);
  }

  return { accessRows: rows, noAccessIds };
}

function buildModulesFromRows(
  rows: CompanyAccessRow[],
  selectedCompanyId: string,
  companyName: string,
  language: string,
): ModuleInstance[] {
  const byModule = new Map<string, CompanyAccessRow[]>();
  for (const row of rows) {
    const list = byModule.get(row.module) ?? [];
    list.push(row);
    byModule.set(row.module, list);
  }

  const modules: ModuleInstance[] = [];
  for (const [moduleName, modRows] of Array.from(byModule.entries())) {
    const fnMap = new Map<string, Set<string>>();
    const fnDates = new Map<string, { startDate: string; endDate: string | null }>();
    for (const row of modRows) {
      if (!fnMap.has(row.function)) fnMap.set(row.function, new Set());
      fnMap.get(row.function)!.add(row.role);
      if (row.startDate && !fnDates.has(row.function)) {
        fnDates.set(row.function, {
          startDate: row.startDate,
          endDate: row.endDate ?? null,
        });
      }
    }
    const functions: FunctionNode[] = Array.from(fnMap.entries())
      .sort(([a], [b]) => a.localeCompare(b, language))
      .map(([fn, roles]) => {
        const dates = fnDates.get(fn);
        return {
          function: fn,
          roles: Array.from(roles)
            .sort((a, b) => a.localeCompare(b, language))
            .map((role) => ({ role })),
          startDate: dates?.startDate,
          endDate: dates?.endDate,
        };
      });
    const privilegeCount = functions.reduce((n, f) => n + f.roles.length, 0);
    modules.push({
      key: `${moduleName}::${selectedCompanyId}`,
      module: moduleName,
      accessCompanyId: selectedCompanyId,
      accessCompanyName: companyName,
      isOtherCompany: false,
      functions,
      privilegeCount,
      primaryRole: functions[0]?.roles[0]?.role ?? "—",
    });
  }
  return modules.sort((a, b) =>
    catalogModuleLabel(a.module, language as "en" | "ar").localeCompare(
      catalogModuleLabel(b.module, language as "en" | "ar"),
      language,
    ),
  );
}

function buildExternalTableRows(
  rows: CompanyAccessRow[],
  language: string,
): ExternalAccessRow[] {
  const byCoModFn = new Map<string, CompanyAccessRow[]>();
  for (const row of rows) {
    const k = `${row.accessCompanyId}::${row.module}::${row.function}`;
    const list = byCoModFn.get(k) ?? [];
    list.push(row);
    byCoModFn.set(k, list);
  }

  const result: ExternalAccessRow[] = [];
  for (const [key, fnRows] of Array.from(byCoModFn.entries())) {
    const head = fnRows[0];
    const roleSet = new Set<string>();
    for (const r of fnRows) roleSet.add(r.role);
    const roles = Array.from(roleSet).sort((a, b) => a.localeCompare(b, language));
    result.push({
      key,
      companyId: head.accessCompanyId,
      companyName: head.accessCompanyName,
      module: head.module,
      function: head.function,
      roles,
    });
  }
  return result.sort((a, b) => {
    const c = a.companyName.localeCompare(b.companyName, language);
    if (c !== 0) return c;
    const m = a.module.localeCompare(b.module, language);
    if (m !== 0) return m;
    return a.function.localeCompare(b.function, language);
  });
}

function summarizeRoles(modules: ModuleInstance[]): string {
  const allRoles = modules.flatMap((m) =>
    m.functions.flatMap((f) => f.roles.map((r) => r.role)),
  );
  if (allRoles.length === 0) return "—";
  if (allRoles.length === 1) return allRoles[0];
  return `${allRoles[0]} (+${allRoles.length - 1})`;
}

function enrichEmployeeGroup(
  first: CompanyAccessRow,
  employeeMap: Map<string, Employee>,
  language: "en" | "ar",
): Pick<EmployeeAccessGroup, "employeeDepartment" | "lineManagerName"> {
  const emp = employeeMap.get(first.employeeId);
  const manager = emp?.managerId ? employeeMap.get(emp.managerId) : undefined;
  return {
    employeeDepartment: emp ? employeeDisplayDepartment(emp, language) : undefined,
    lineManagerName: manager ? employeeDisplayName(manager, language) : undefined,
  };
}

function rowsToEmployeeGroups(
  rows: CompanyAccessRow[] | undefined,
  selectedCompanyId: string,
  contextCompanyName: string,
  language: string,
  employeeMap: Map<string, Employee>,
): EmployeeAccessGroup[] {
  const safeRows = rows ?? [];
  const byEmployee = new Map<string, CompanyAccessRow[]>();
  for (const row of safeRows) {
    const list = byEmployee.get(row.employeeId) ?? [];
    list.push(row);
    byEmployee.set(row.employeeId, list);
  }

  const groups: EmployeeAccessGroup[] = [];

  for (const [, empRows] of Array.from(byEmployee.entries())) {
    const first = empRows[0];

    if (first.rowType === "no_access") {
      groups.push({
        employeeId: first.employeeId,
        employeeName: first.employeeName,
        employeeEmail: first.employeeEmail,
        employeeTitle: first.employeeTitle,
        ...enrichEmployeeGroup(first, employeeMap, language as "en" | "ar"),
        legalCompanyName: first.legalCompanyName,
        legalCompanyId: first.legalCompanyId,
        rowType: "no_access",
        modulePills: [],
        inCompanyModules: [],
        primaryRoleSummary: "—",
        externalRows: [],
        externalCompanyCount: 0,
      });
      continue;
    }

    const inCompanyRows = empRows.filter(
      (r: CompanyAccessRow) =>
        r.rowType !== "no_access" &&
        r.rowType !== "internal_other_company" &&
        r.accessCompanyId === selectedCompanyId,
    );
    const otherCompanyRows = empRows.filter(
      (r: CompanyAccessRow) => r.rowType === "internal_other_company",
    );

    const inCompanyModules = buildModulesFromRows(
      inCompanyRows,
      selectedCompanyId,
      contextCompanyName,
      language,
    );
    const externalRows = buildExternalTableRows(otherCompanyRows, language);
    const externalCompanyCount = new Set(
      externalRows.map((r) => r.companyId),
    ).size;

    const modulePills = inCompanyModules.map((m) => m.module);
    const displayType: AccessRowType = empRows.some(
      (r: CompanyAccessRow) => r.rowType === "external",
    )
      ? "external"
      : "internal";

    groups.push({
      employeeId: first.employeeId,
      employeeName: first.employeeName,
      employeeEmail: first.employeeEmail,
      employeeTitle: first.employeeTitle,
      ...enrichEmployeeGroup(first, employeeMap, language as "en" | "ar"),
      legalCompanyName: first.legalCompanyName,
      legalCompanyId: first.legalCompanyId,
      rowType: displayType,
      modulePills,
      inCompanyModules,
      primaryRoleSummary: summarizeRoles(inCompanyModules),
      externalRows,
      externalCompanyCount,
    });
  }

  groups.sort((a, b) => {
    const order: Record<string, number> = {
      internal: 0,
      no_access: 1,
      external: 2,
      internal_other_company: 0,
    };
    const ta = order[a.rowType] ?? 0;
    const tb = order[b.rowType] ?? 0;
    if (ta !== tb) return ta - tb;
    return a.employeeName.localeCompare(b.employeeName, language);
  });

  return groups;
}

function TypeBadge({
  rowType,
  t,
}: {
  rowType: AccessRowType;
  t: CompanyAccessOverviewProps["t"];
}) {
  if (rowType === "external") {
    return (
      <Badge className="border-0 bg-orange-100 font-normal text-orange-800 hover:bg-orange-100">
        {t.externalBadge}
      </Badge>
    );
  }
  return (
    <Badge className="border-0 bg-sky-100 font-normal text-sky-800 hover:bg-sky-100">
      {t.internalBadge}
    </Badge>
  );
}

function ExpandIcon({
  expanded,
  isRtl,
}: {
  expanded: boolean;
  isRtl: boolean;
}) {
  if (expanded) {
    return (
      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
    );
  }
  return isRtl ? (
    <ChevronLeft className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
  ) : (
    <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
  );
}

export function CompanyAccessOverview({
  privileges,
  assignments,
  requests,
  employees,
  companies,
  companyId,
  authCompanies = [],
  selectedEmployeeId,
  onSelectEmployee,
  onNewRequest,
  onNewRequestFromToolbar,
  onDeletePrivilege,
  language,
  viewingModules,
  t,
}: CompanyAccessOverviewProps) {
  const isRtl = language === "ar";
  const [search, setSearch] = useState("");
  const [viewTab, setViewTab] = useState<ViewTab>("all");
  const [moduleFilters, setModuleFilters] = useState<Set<string>>(() => new Set());
  const [page, setPage] = useState(0);
  const [expandedEmployees, setExpandedEmployees] = useState<Set<string>>(
    () => new Set(),
  );
  const [expandedModules, setExpandedModules] = useState<Set<string>>(
    () => new Set(),
  );
  const [expandedFunctions, setExpandedFunctions] = useState<Set<string>>(
    () => new Set(),
  );
  const [expandedExternal, setExpandedExternal] = useState<Set<string>>(
    () => new Set(),
  );
  const [focusedModule, setFocusedModule] = useState<{
    employeeId: string;
    moduleName: string;
  } | null>(null);

  const privilegeMap = useMemo(() => buildPrivilegeMap(privileges), [privileges]);
  const employeeMap = useMemo(() => buildEmployeeMap(employees), [employees]);
  const companyMap = useMemo(() => buildCompanyMap(companies), [companies]);
  const privilegeDateIndex = useMemo(
    () => buildPrivilegeDateIndex(requests),
    [requests],
  );
  const companyName = companyLabelFromMap(companyMap, companyId, language);

  const catalogModules = useMemo(
    () => Array.from(new Set(privileges.map((p) => p.module))).sort(),
    [privileges],
  );

  const { accessRows, noAccessIds } = useMemo(() => {
    if (!companyId) {
      return { accessRows: [] as CompanyAccessRow[], noAccessIds: new Set<string>() };
    }
    return buildAccessRows(
      companyId,
      companyName,
      assignments,
      employees,
      employeeMap,
      companyMap,
      privilegeMap,
      privilegeDateIndex,
      language,
    );
  }, [
    assignments,
    companyId,
    companyName,
    employeeMap,
    employees,
    language,
    companyMap,
    privilegeMap,
    privilegeDateIndex,
  ]);

  const filteredRows = useMemo(() => {
    const source = accessRows ?? [];
    let result = source;

    if (viewTab === "internal") {
      result = result.filter(
        (r) =>
          r.rowType === "internal" ||
          r.rowType === "no_access" ||
          r.rowType === "internal_other_company",
      );
    } else if (viewTab === "external") {
      result = result.filter((r) => r.rowType === "external");
    } else if (viewTab === "no_access") {
      result = result.filter((r) => r.rowType === "no_access");
    }

    if (moduleFilters.size > 0) {
      result = result.filter(
        (r) => r.rowType === "no_access" || moduleFilters.has(r.module),
      );
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter((r) => {
        const emp = employeeMap.get(r.employeeId);
        return (
          r.employeeId.toLowerCase().includes(q) ||
          r.employeeName.toLowerCase().includes(q) ||
          r.employeeEmail.toLowerCase().includes(q) ||
          catalogSearchText(r.module, r.function, r.role).includes(q) ||
          r.accessCompanyName.toLowerCase().includes(q) ||
          r.legalCompanyName.toLowerCase().includes(q) ||
          (emp ? employeeMatchesQuery(emp, search, language as "en" | "ar") : false)
        );
      });
    }

    return result;
  }, [accessRows, viewTab, moduleFilters, search, employeeMap, language]);

  const moduleFilterLabel = useMemo(() => {
    if (moduleFilters.size === 0) return t.allModules;
    const selected = catalogModules.filter((m) => moduleFilters.has(m));
    if (selected.length === 1) {
      return catalogModuleLabel(selected[0], language);
    }
    if (selected.length === 2) {
      return selected
        .map((m) => catalogModuleLabel(m, language))
        .join(", ");
    }
    return t.modulesSelected.replace("{count}", String(selected.length));
  }, [moduleFilters, catalogModules, t.allModules, t.modulesSelected, language]);

  const toggleModuleFilter = (module: string) => {
    setModuleFilters((prev) => {
      const next = new Set(prev);
      if (next.has(module)) next.delete(module);
      else next.add(module);
      return next;
    });
    setPage(0);
  };

  const clearModuleFilters = () => {
    setModuleFilters(new Set());
    setPage(0);
  };

  const employeeGroups = useMemo(
    () =>
      rowsToEmployeeGroups(
        filteredRows,
        companyId,
        companyName,
        language,
        employeeMap,
      ),
    [filteredRows, companyId, companyName, language, employeeMap],
  );

  const stats = useMemo(() => {
    const internal = new Set<string>();
    const external = new Set<string>();
    let crossCompany = 0;
    for (const r of accessRows ?? []) {
      if (r.rowType === "external") external.add(r.employeeId);
      if (r.rowType === "internal" || r.rowType === "no_access") internal.add(r.employeeId);
      if (r.rowType === "internal_other_company") {
        internal.add(r.employeeId);
        crossCompany++;
      }
    }
    return {
      internalEmployees: internal.size,
      externalEmployees: external.size,
      noAccess: noAccessIds.size,
      crossCompanyRows: crossCompany,
    };
  }, [accessRows, noAccessIds]);

  const totalPages = Math.max(1, Math.ceil(employeeGroups.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageGroups = employeeGroups.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE,
  );

  const toggleSet = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    key: string,
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const expandModuleDetails = (employeeId: string, mod: ModuleInstance) => {
    const modKey = `${employeeId}|${mod.key}`;
    setExpandedEmployees((prev) => new Set(prev).add(employeeId));
    setExpandedModules((prev) => new Set(prev).add(modKey));
    setExpandedFunctions((prev) => {
      const next = new Set(prev);
      for (const fn of mod.functions) {
        next.add(`${modKey}|${fn.function}`);
      }
      return next;
    });
  };

  const collapseModuleDetails = (employeeId: string, mod: ModuleInstance) => {
    const modKey = `${employeeId}|${mod.key}`;
    setExpandedModules((prev) => {
      const next = new Set(prev);
      next.delete(modKey);
      return next;
    });
    setExpandedFunctions((prev) => {
      const next = new Set(prev);
      for (const fn of mod.functions) {
        next.delete(`${modKey}|${fn.function}`);
      }
      return next;
    });
  };

  const handleSelectEmployee = (employeeId: string) => {
    onSelectEmployee(employeeId);
    if (focusedModule?.employeeId !== employeeId) {
      setFocusedModule(null);
    }
  };

  const handleModulePillSelect = (
    group: EmployeeAccessGroup,
    moduleName: string,
  ) => {
    const isSamePill =
      focusedModule?.employeeId === group.employeeId &&
      focusedModule.moduleName === moduleName;

    const mod = group.inCompanyModules.find((m) => m.module === moduleName);

    if (isSamePill) {
      setFocusedModule(null);
      if (mod) collapseModuleDetails(group.employeeId, mod);
      setExpandedEmployees((prev) => {
        const next = new Set(prev);
        next.delete(group.employeeId);
        return next;
      });
      return;
    }

    handleSelectEmployee(group.employeeId);
    setFocusedModule({ employeeId: group.employeeId, moduleName });
    if (mod) expandModuleDetails(group.employeeId, mod);
  };

  const isEmployeeExpanded = (id: string) => expandedEmployees.has(id);
  const isExternalExpanded = (id: string) => expandedExternal.has(id);
  const isModuleExpanded = (key: string) => expandedModules.has(key);
  const isFunctionExpanded = (key: string) => expandedFunctions.has(key);

  if (!companyId) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
        <Building2 className="mx-auto h-10 w-10 text-slate-300" />
        <p className="mt-3 text-sm text-slate-500">{t.selectCompany}</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t.title}</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {t.subtitle}{" "}
              {authCompanies.length > 1 ? (
                <CompanySwitcher
                  companies={authCompanies}
                  selectedCompanyId={companyId}
                  variant="inline"
                />
              ) : (
                <span className="font-medium text-slate-800" dir="auto">
                  {companyName}
                </span>
              )}
            </p>
            {viewingModules && (
              <Badge variant="outline" className="mt-2 font-normal text-slate-600">
                {viewingModules}
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary" className="gap-1 font-normal">
              <Users className="h-3.5 w-3.5" />
              {stats.internalEmployees} {t.internal}
            </Badge>
            <Badge className="gap-1 border-0 bg-orange-50 font-normal text-orange-800">
              <UserRound className="h-3.5 w-3.5" />
              {stats.externalEmployees} {t.externalUsersSummary}
            </Badge>
          </div>
        </div>
      </div>

      <div className="p-4 md:p-5">
        <Tabs
          value={viewTab}
          onValueChange={(v) => {
            setViewTab(v as ViewTab);
            setPage(0);
          }}
        >
          <div
            dir="ltr"
            className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <TabsList
              dir={isRtl ? "rtl" : "ltr"}
              className={cn(
                "h-9 shrink-0 bg-slate-100",
                isRtl && "sm:order-2",
              )}
            >
              <TabsTrigger value="all" className="text-xs capitalize">
                {t.all}
              </TabsTrigger>
              <TabsTrigger value="internal" className="text-xs capitalize">
                {t.internal}
              </TabsTrigger>
              <TabsTrigger value="external" className="text-xs capitalize">
                {t.external}
              </TabsTrigger>
              <TabsTrigger value="no_access" className="text-xs capitalize">
                {t.noAccess} ({stats.noAccess})
              </TabsTrigger>
            </TabsList>

            <div
              className={cn(
                "flex flex-wrap items-center gap-2",
                isRtl
                  ? "sm:order-1 sm:flex-none sm:flex-row-reverse sm:justify-start"
                  : "w-full flex-1 sm:justify-end",
              )}
            >
              <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder={t.search}
                  className="h-9 border-slate-200 ps-9 text-start"
                />
              </div>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 w-[180px] justify-between border-slate-200 px-3 text-sm font-normal text-start"
                    data-testid="button-module-filter"
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
                      <Filter className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate text-start">{moduleFilterLabel}</span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  side="bottom"
                  sideOffset={6}
                  className="z-[200] w-52 border border-slate-200 bg-white p-2 text-start shadow-xl"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 bg-white pb-2">
                    <span className="text-xs font-semibold text-slate-700">
                      {t.allModules}
                    </span>
                    {moduleFilters.size > 0 && (
                      <button
                        type="button"
                        onClick={clearModuleFilters}
                        className="text-xs font-medium text-teal-700 hover:text-teal-900"
                      >
                        {t.clearModules}
                      </button>
                    )}
                  </div>
                  <div className="max-h-56 space-y-0.5 overflow-y-auto bg-white">
                    {catalogModules.map((m) => (
                      <label
                        key={m}
                        className="flex cursor-pointer items-center gap-2 rounded-md bg-white px-2 py-1.5 hover:bg-slate-50"
                      >
                        <Checkbox
                          checked={moduleFilters.has(m)}
                          onCheckedChange={() => toggleModuleFilter(m)}
                          data-testid={`module-filter-${m}`}
                        />
                        <span className="text-sm text-slate-800" dir="auto">
                          {catalogModuleLabel(m, language)}
                        </span>
                      </label>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
              <Button
                type="button"
                size="sm"
                onClick={onNewRequestFromToolbar}
                className="h-9 shrink-0 gap-1.5 bg-[#218C9C] text-white hover:bg-[#1A7080]"
                data-testid="button-new-request-toolbar"
              >
                <Plus className="h-4 w-4" />
                {t.newRequest}
              </Button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="w-[28%] min-w-[220px] text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {t.employee}
                  </TableHead>
                  <TableHead className="w-[12%] text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {t.companyCol}
                  </TableHead>
                  <TableHead className="w-[22%] min-w-[140px] text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {t.modulesCol}
                  </TableHead>
                  <TableHead className="w-[18%] min-w-[7.5rem] whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {t.externalCol}
                  </TableHead>
                  <TableHead className="w-[10%] whitespace-nowrap text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {t.actions}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageGroups.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-28 text-center text-slate-500">
                      {t.noResults}
                    </TableCell>
                  </TableRow>
                ) : (
                  pageGroups.map((group) => (
                    <EmployeeTree
                      key={group.employeeId}
                      group={group}
                      contextCompanyName={companyName}
                      isSelected={selectedEmployeeId === group.employeeId}
                      isExpanded={isEmployeeExpanded(group.employeeId)}
                      isExternalExpanded={isExternalExpanded(group.employeeId)}
                      selectedModuleName={
                        focusedModule?.employeeId === group.employeeId
                          ? focusedModule.moduleName
                          : null
                      }
                      isModuleExpanded={isModuleExpanded}
                      isFunctionExpanded={isFunctionExpanded}
                      onToggleEmployee={() => {
                        const wasExpanded = isEmployeeExpanded(group.employeeId);
                        toggleSet(setExpandedEmployees, group.employeeId);
                        if (
                          wasExpanded &&
                          focusedModule?.employeeId === group.employeeId
                        ) {
                          setFocusedModule(null);
                        }
                      }}
                      onToggleExternal={() =>
                        toggleSet(setExpandedExternal, group.employeeId)
                      }
                      onToggleModule={(key) => toggleSet(setExpandedModules, key)}
                      onToggleFunction={(key) =>
                        toggleSet(setExpandedFunctions, key)
                      }
                      onSelect={() => handleSelectEmployee(group.employeeId)}
                      onModulePillSelect={(moduleName) =>
                        handleModulePillSelect(group, moduleName)
                      }
                      onNewRequest={() => onNewRequest(group.employeeId)}
                      onDeletePrivilege={(module, functionName) =>
                        onDeletePrivilege(group.employeeId, module, functionName)
                      }
                      isRtl={isRtl}
                      language={language}
                      t={t}
                    />
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {employeeGroups.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
              <span>
                {t.showing} {safePage * PAGE_SIZE + 1}–
                {Math.min((safePage + 1) * PAGE_SIZE, employeeGroups.length)}{" "}
                {t.of} {employeeGroups.length} {t.rows}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={safePage <= 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  {isRtl ? (
                    <ChevronRight className="h-4 w-4" />
                  ) : (
                    <ChevronLeft className="h-4 w-4" />
                  )}
                </Button>
                <span className="min-w-[4rem] text-center text-xs">
                  {safePage + 1} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                >
                  {isRtl ? (
                    <ChevronLeft className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          )}
        </Tabs>
      </div>
    </div>
  );
}

function EmployeeDetailsPopover({
  group,
  t,
}: {
  group: EmployeeAccessGroup;
  t: CompanyAccessOverviewProps["t"];
}) {
  const fields: { label: string; value: string; bold?: boolean }[] = [
    { label: t.employee, value: group.employeeName, bold: true },
    { label: t.employeeId, value: group.employeeId },
  ];
  if (group.employeeTitle) {
    fields.push({ label: t.position, value: group.employeeTitle });
  }
  if (group.employeeDepartment) {
    fields.push({ label: t.department, value: group.employeeDepartment });
  }
  if (group.lineManagerName) {
    fields.push({ label: t.lineManager, value: group.lineManagerName });
  }
  fields.push({ label: t.legalCompany, value: group.legalCompanyName });

  const [open, setOpen] = useState(false);

  return (
    <>
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[45] bg-slate-900/40"
            aria-hidden
            onClick={() => setOpen(false)}
          />,
          document.body,
        )}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="shrink-0 rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
            onClick={(e) => e.stopPropagation()}
            data-testid={`employee-info-${group.employeeId}`}
            aria-label={`${t.employee}: ${group.employeeName}`}
          >
            <Info className="h-4 w-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          side="bottom"
          className="z-[50] w-96 border-slate-200 bg-white p-0 text-slate-900 shadow-lg"
          onClick={(e) => e.stopPropagation()}
        >
        <dl className="divide-y divide-slate-100 text-sm">
          {fields.map((row) => (
            <div
              key={row.label}
              className="flex justify-between gap-4 px-4 py-3"
            >
              <dt className="shrink-0 text-slate-500">{row.label}</dt>
              <dd
                className={cn(
                  "text-end",
                  row.bold
                    ? "font-semibold text-slate-900"
                    : "text-slate-800",
                )}
                dir="auto"
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
        </PopoverContent>
      </Popover>
    </>
  );
}

function EmployeeTree({
  group,
  contextCompanyName,
  isSelected,
  isExpanded,
  isExternalExpanded,
  selectedModuleName,
  isModuleExpanded,
  isFunctionExpanded,
  onToggleEmployee,
  onToggleExternal,
  onToggleModule,
  onToggleFunction,
  onSelect,
  onModulePillSelect,
  onNewRequest,
  onDeletePrivilege,
  isRtl,
  language,
  t,
}: {
  group: EmployeeAccessGroup;
  contextCompanyName: string;
  isSelected: boolean;
  isExpanded: boolean;
  isExternalExpanded: boolean;
  selectedModuleName: string | null;
  isModuleExpanded: (key: string) => boolean;
  isFunctionExpanded: (key: string) => boolean;
  onToggleEmployee: () => void;
  onToggleExternal: () => void;
  onToggleModule: (key: string) => void;
  onToggleFunction: (key: string) => void;
  onSelect: () => void;
  onModulePillSelect: (moduleName: string) => void;
  onNewRequest: () => void;
  onDeletePrivilege: (module?: string, functionName?: string) => void;
  isRtl: boolean;
  language: "en" | "ar";
  t: CompanyAccessOverviewProps["t"];
}) {
  const hasInCompany = group.inCompanyModules.length > 0;
  const hasExternal = group.externalCompanyCount > 0;
  const empKey = group.employeeId;

  const modulesToShow = selectedModuleName
    ? group.inCompanyModules.filter((m) => m.module === selectedModuleName)
    : group.inCompanyModules;

  const activeModuleKey = selectedModuleName
    ? (() => {
        const mod = group.inCompanyModules.find(
          (m) => m.module === selectedModuleName,
        );
        return mod ? `${empKey}|${mod.key}` : null;
      })()
    : null;

  const handleEmployeeRowClick = () => {
    onSelect();
    if (hasInCompany) onToggleEmployee();
  };

  return (
    <>
      <TableRow
        data-testid={`access-group-${empKey}`}
        className={cn(
          "cursor-pointer border-b border-slate-100 hover:bg-slate-50/80",
          isSelected && "bg-teal-50/60",
          group.rowType === "external" && "bg-orange-50/20",
        )}
        onClick={handleEmployeeRowClick}
        aria-expanded={hasInCompany ? isExpanded : undefined}
      >
        <TableCell className="px-3 py-3 align-middle">
          <div className="flex items-start gap-2">
            <span className="mt-2.5 flex w-4 shrink-0 justify-center">
              {hasInCompany ? (
                <ExpandIcon expanded={isExpanded} isRtl={isRtl} />
              ) : null}
            </span>
            <Avatar className="h-9 w-9 shrink-0 border border-slate-200">
              <AvatarFallback className="bg-slate-100 text-xs font-semibold text-slate-600">
                {getInitials(group.employeeName)}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5 overflow-hidden text-start">
              <div className="flex min-w-0 max-w-full items-center gap-1.5">
                <p className="truncate font-semibold text-slate-900">
                  {group.employeeName}
                </p>
                <EmployeeDetailsPopover group={group} t={t} />
              </div>
              {group.employeeEmail ? (
                <p
                  className={cn(
                    "w-full truncate text-xs text-slate-500",
                    isRtl ? "text-right" : "text-left",
                  )}
                  dir="ltr"
                  title={group.employeeEmail}
                >
                  {group.employeeEmail}
                </p>
              ) : null}
            </div>
          </div>
        </TableCell>
        <TableCell className="py-3 align-top">
          <TypeBadge rowType={group.rowType} t={t} />
        </TableCell>
        <TableCell
          className="py-3 align-top"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap gap-1">
            {group.modulePills.length === 0 ? (
              <span className="text-xs text-slate-400">—</span>
            ) : (
              group.modulePills.map((m) => {
                const isPillSelected = selectedModuleName === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onModulePillSelect(m)}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                      isPillSelected
                        ? "border-teal-500 bg-teal-100 text-teal-900 ring-1 ring-teal-400/60"
                        : "border-slate-200 bg-slate-100 text-slate-700 hover:border-teal-300 hover:bg-teal-50",
                    )}
                    data-testid={`module-pill-${empKey}-${m}`}
                    aria-pressed={isPillSelected}
                  >
                    {catalogModuleLabel(m, language)}
                  </button>
                );
              })
            )}
          </div>
        </TableCell>
        <TableCell
          className={cn(
            "py-3 align-top whitespace-nowrap",
            hasExternal && "cursor-pointer",
          )}
          onClick={
            hasExternal
              ? (e) => {
                  e.stopPropagation();
                  onToggleExternal();
                }
              : undefined
          }
          aria-expanded={hasExternal ? isExternalExpanded : undefined}
        >
          {hasExternal ? (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium leading-none transition-colors",
                isExternalExpanded
                  ? "border-orange-400 bg-orange-100 text-orange-900"
                  : "border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100",
              )}
            >
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
              <span>
                {formatExternalCompanyCount(group.externalCompanyCount, t)}
              </span>
            </span>
          ) : (
            <span className="text-xs text-slate-300">—</span>
          )}
        </TableCell>
        <TableCell
          className="py-3 align-top text-center"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8 border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-40"
              onClick={() => onDeletePrivilege()}
              disabled={!hasInCompany}
              data-testid={`button-delete-privilege-${empKey}`}
              aria-label={t.deletePrivilege}
              title={t.deletePrivilege}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8 border-[#218C9C]/30 bg-white text-[#218C9C] hover:bg-teal-50"
              onClick={onNewRequest}
              data-testid={`button-new-request-${empKey}`}
              aria-label={t.newPrivilege}
              title={t.newPrivilege}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </TableCell>
      </TableRow>

      {isExpanded && hasInCompany && (
        <TableRow
          className={cn(
            "hover:bg-white",
            isSelected && "bg-teal-50/10",
          )}
        >
          <TableCell colSpan={5} className="border-b border-slate-200 p-0">
            <InCompanyAccessTree
              modules={modulesToShow}
              empKey={empKey}
              activeModuleKey={activeModuleKey}
              isModuleExpanded={isModuleExpanded}
              isFunctionExpanded={isFunctionExpanded}
              onToggleModule={onToggleModule}
              onToggleFunction={onToggleFunction}
              onDeleteFunction={(module, functionName) =>
                onDeletePrivilege(module, functionName)
              }
              deleteLabel={t.deletePrivilege}
              noEndDate={t.noEndDate}
              isRtl={isRtl}
              language={language}
            />
          </TableCell>
        </TableRow>
      )}

      {isExternalExpanded && hasExternal && (
        <TableRow className="bg-orange-50/60 hover:bg-orange-50/60">
          <TableCell colSpan={5} className="p-0">
            <ExternalAccessPanel
              group={group}
              contextCompanyName={contextCompanyName}
              language={language}
              t={t}
            />
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

function ExternalAccessPanel({
  group,
  contextCompanyName,
  language,
  t,
}: {
  group: EmployeeAccessGroup;
  contextCompanyName: string;
  language: "en" | "ar";
  t: CompanyAccessOverviewProps["t"];
}) {
  return (
    <div className="border-t border-orange-200/80 px-4 py-3">
      <p className="mb-3 text-sm text-orange-900">
        <span className="font-semibold">{t.externalAccessTitle}</span>
        {" — "}
        <span className="font-medium">{group.employeeName}</span>
        {" "}
        {t.otherCompanyAccess}{" "}
        <span dir="auto">{contextCompanyName}</span>
      </p>
      <div className="overflow-hidden rounded-lg border border-orange-200/60 bg-white">
        <Table>
          <TableHeader>
            <TableRow className="bg-orange-50/80 hover:bg-orange-50/80">
              <TableHead className="text-xs font-semibold uppercase text-orange-900/80">
                {t.companyCol}
              </TableHead>
              <TableHead className="text-xs font-semibold uppercase text-orange-900/80">
                {t.module}
              </TableHead>
              <TableHead className="text-xs font-semibold uppercase text-orange-900/80">
                {t.function}
              </TableHead>
              <TableHead className="text-xs font-semibold uppercase text-orange-900/80">
                {t.role}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {group.externalRows.map((row) => (
              <TableRow key={row.key} className="hover:bg-orange-50/30">
                <TableCell className="border-e border-orange-100/80 text-sm font-medium text-slate-800" dir="auto">
                  {row.companyName}
                </TableCell>
                <TableCell className="border-e border-orange-100/80 text-sm text-slate-700" dir="auto">
                  {catalogModuleLabel(row.module, language)}
                </TableCell>
                <TableCell className="border-e border-orange-100/80 text-sm font-medium text-slate-700" dir="auto">
                  {catalogFunctionLabel(row.module, row.function, language)}
                </TableCell>
                <TableCell className="align-top text-sm text-slate-600">
                  {row.roles.length === 0 ? (
                    <span className="text-slate-400">—</span>
                  ) : (
                    <ul className="list-disc space-y-1 pl-4 marker:text-orange-400/70">
                      {row.roles.map((role) => (
                        <li key={role} className="leading-snug" dir="auto">
                          {catalogRoleLabel(role, language)}
                        </li>
                      ))}
                    </ul>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function TreeChevron({
  expanded,
  tone = "teal",
  isRtl,
}: {
  expanded: boolean;
  tone?: "teal" | "muted";
  isRtl: boolean;
}) {
  const className =
    tone === "teal"
      ? "h-3.5 w-3.5 shrink-0 text-teal-600"
      : "h-3 w-3 shrink-0 text-slate-400";
  if (expanded) {
    return <ChevronDown className={className} aria-hidden />;
  }
  return isRtl ? (
    <ChevronLeft className={className} aria-hidden />
  ) : (
    <ChevronRightIcon className={className} aria-hidden />
  );
}

function InCompanyAccessTree({
  modules,
  empKey,
  activeModuleKey,
  isModuleExpanded,
  isFunctionExpanded,
  onToggleModule,
  onToggleFunction,
  onDeleteFunction,
  deleteLabel,
  noEndDate,
  isRtl,
  language,
}: {
  modules: ModuleInstance[];
  empKey: string;
  activeModuleKey: string | null;
  isModuleExpanded: (key: string) => boolean;
  isFunctionExpanded: (key: string) => boolean;
  onToggleModule: (key: string) => void;
  onToggleFunction: (key: string) => void;
  onDeleteFunction?: (module: string, functionName: string) => void;
  deleteLabel?: string;
  noEndDate: string;
  isRtl: boolean;
  language: "en" | "ar";
}) {
  if (modules.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-sm text-slate-500">—</p>
    );
  }

  return (
    <div className="divide-y divide-slate-200 bg-white">
      {modules.map((mod) => {
        const modKey = `${empKey}|${mod.key}`;
        const modExpanded = isModuleExpanded(modKey);
        const hasFunctions = mod.functions.length > 0;
        const isActive = activeModuleKey === modKey;

        return (
          <div
            key={modKey}
            className={cn(isActive && "bg-teal-50/30 ring-1 ring-inset ring-teal-200/80")}
          >
            <button
              type="button"
              className={cn(
                "flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 pl-8 text-left transition-colors hover:bg-slate-50",
                !hasFunctions && "cursor-default",
              )}
              onClick={() => hasFunctions && onToggleModule(modKey)}
              aria-expanded={hasFunctions ? modExpanded : undefined}
            >
              {hasFunctions ? (
                <TreeChevron expanded={modExpanded} tone="teal" isRtl={isRtl} />
              ) : (
                <span className="w-3.5" />
              )}
              <span className="rounded-md bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-800" dir="auto">
                {catalogModuleLabel(mod.module, language)}
              </span>
              <span className="text-xs text-slate-400">({mod.privilegeCount})</span>
            </button>

            {modExpanded &&
              mod.functions.map((fn) => {
                const fnKey = `${modKey}|${fn.function}`;
                const fnExpanded = isFunctionExpanded(fnKey);
                const roleCount = fn.roles.length;

                return (
                  <div key={fnKey} className="border-t border-slate-100">
                    <div className="flex items-center gap-1 pr-2">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-4 py-2 pl-12 text-left transition-colors hover:bg-slate-50/80"
                        onClick={() => onToggleFunction(fnKey)}
                        aria-expanded={fnExpanded}
                      >
                        <TreeChevron expanded={fnExpanded} tone="muted" isRtl={isRtl} />
                        <span className="text-sm text-slate-700" dir="auto">
                          {catalogFunctionLabel(mod.module, fn.function, language)}
                        </span>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs text-slate-600">
                          {roleCount}
                        </span>
                        {fn.startDate && (
                          <span className="ml-auto shrink-0 text-xs text-teal-600">
                            {fn.startDate} - {fn.endDate || noEndDate}
                          </span>
                        )}
                      </button>
                      {onDeleteFunction && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 shrink-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          onClick={() => onDeleteFunction(mod.module, fn.function)}
                          aria-label={deleteLabel}
                          title={deleteLabel}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>

                    {fnExpanded && (
                      <div className="space-y-1 border-t border-slate-50 bg-slate-50/30 px-4 py-2 pl-16 pr-4">
                        {fn.roles.map((leaf) => (
                          <div
                            key={leaf.role}
                            className="flex gap-2.5 py-1.5 text-sm leading-snug text-slate-600"
                          >
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                            <span dir="auto">{catalogRoleLabel(leaf.role, language)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        );
      })}
    </div>
  );
}
