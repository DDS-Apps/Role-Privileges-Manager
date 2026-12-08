import { isReportsFunction, parseReportRole } from "./parse-report-role";

export const REPORTS_FUNCTION = "Reports";

/**
 * Sub area → business function.
 * Unmapped sub areas stay on the Reports function.
 * HR Limited Report is still unmapped.
 */
export const SUBAREA_FUNCTION: Record<string, Record<string, string>> = {
  HR: {
    "HR Core": "Employee Relation",
    Payroll: "Payroll",
  },
  Finance: {
    "Accounts Payables": "Accountant",
    "Accounts Receivables": "Accountant",
    "Accounts Payable & Accounts Receivables": "Accountant",
    "Fixed Assets": "Accountant",
    "Cash Management": "Treasury Management",
    "General Ledger": "Accounting and Reporting",
    "General Ledger & Payabls": "Accounting and Reporting",
    "General Ledger and payroll": "Accounting and Reporting",
  },
  SCM: {
    Inventory: "Inventory Clerk / Warehouse Operator",
    Purchasing: "Buyer / Purchasing Agent",
    Sales: "Order Entry Specialist",
  },
};

type CatalogPrivilege = {
  module: string;
  function: string;
  role: string;
};

export function functionForReportSubArea(
  module: string,
  subArea: string,
): string | null {
  const mapped = SUBAREA_FUNCTION[module]?.[subArea.trim()];
  return mapped ?? null;
}

/** Function the privilege is offered under in the request screens. */
export function displayFunctionForPrivilege(privilege: CatalogPrivilege): string {
  if (!isReportsFunction(privilege.function)) return privilege.function;
  return (
    functionForReportSubArea(
      privilege.module,
      parseReportRole(privilege.role).subArea,
    ) ?? REPORTS_FUNCTION
  );
}

/** True when this privilege is part of the grant/revoke set for that function. */
export function privilegeShownUnderFunction(
  privilege: CatalogPrivilege,
  module: string,
  functionName: string,
): boolean {
  if (privilege.module !== module) return false;
  return displayFunctionForPrivilege(privilege) === functionName;
}

export function catalogFunctionsForModule(
  privileges: CatalogPrivilege[],
  module: string,
): string[] {
  const funcs = new Set<string>();
  for (const privilege of privileges) {
    if (privilege.module !== module) continue;
    funcs.add(displayFunctionForPrivilege(privilege));
  }
  return Array.from(funcs);
}
