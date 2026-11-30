import type { PermissionCode } from "@/lib/permissions/definitions";

export type PortalKey = "management" | "operations";

export type PortalModuleSummary = {
  id: string;
  label: string;
  href: string;
  permission: PermissionCode;
  status: "LIVE" | "SCHEDULED_FOR_LATER_WAVE";
  description: string;
  waveNote: string;
};

export type PortalDefinition = {
  key: PortalKey;
  name: string;
  basePath: `/${PortalKey}`;
  permission: PermissionCode;
  legacyMappedPageCount: number;
  tagline: string;
  modules: readonly PortalModuleSummary[];
};

/**
 * Authoritative Dual-Portal Inventory (Wave 1D / Phase 01 route-inventory.md):
 *  - Management Portal (/management/**): 176 mapped legacy management routes.
 *  - Operations Portal (/operations/**): 56 mapped legacy operations routes.
 *
 * Modules implemented in Phases 0–5 & Wave 1 are marked `LIVE`; modules dependent on unresolved
 * business decisions (Q-02..Q-15, AD-02, AD-04) are honestly marked `SCHEDULED_FOR_LATER_WAVE`.
 */
export const PORTAL_DEFINITIONS: Record<PortalKey, PortalDefinition> = {
  management: {
    key: "management",
    name: "Management Portal",
    basePath: "/management",
    permission: "portal.management.view",
    legacyMappedPageCount: 176,
    tagline: "Executive oversight, identity & governance, finance, treasury, HR, and commercial registers.",
    modules: [
      {
        id: "administration",
        label: "Administration & Access",
        href: "/administration",
        permission: "access.accounts.view",
        status: "LIVE",
        description: "Employees, departments, org chart, roles, permissions, and account lifecycle.",
        waveNote: "Phase 0/1 + Wave 1B Hardened",
      },
      {
        id: "governance",
        label: "Governance & Controls",
        href: "/governance",
        permission: "governance.authorities.view",
        status: "LIVE",
        description: "Approval authorities, delegations, segregation of duties, and access reviews.",
        waveNote: "Phase 1 Live",
      },
      {
        id: "audit-logs",
        label: "Immutable Audit Trail",
        href: "/audit-logs",
        permission: "governance.audit.view",
        status: "LIVE",
        description: "Tamper-resistant audit logs with CSV export and secret redaction.",
        waveNote: "Phase 1 + Wave 1B Hardened",
      },
      {
        id: "master-data",
        label: "Master Data",
        href: "/master-data",
        permission: "master_data.products.view",
        status: "LIVE",
        description: "Products, suppliers, customers, currencies, exchange rates, sites, and warehouses.",
        waveNote: "Phase 2 Live",
      },
      {
        id: "finance-treasury",
        label: "Finance, Treasury & Banking",
        href: "/treasury",
        permission: "treasury.bank_account.view",
        status: "SCHEDULED_FOR_LATER_WAVE",
        description: "Bank accounts, daily closing balances (Wave 1C base schema live), ledger & P&L.",
        waveNote: "Base tables live (Wave 1C); posting/P&L formulas awaiting Q-09/Q-11/AD-02",
      },
      {
        id: "sales-export",
        label: "Sales & Export Trade",
        href: "/export",
        permission: "export.shipment.view",
        status: "SCHEDULED_FOR_LATER_WAVE",
        description: "Export shipments & private trade document vault (Wave 1C base schema live).",
        waveNote: "Base tables & vault live (Wave 1C); FX & margin logic awaiting Q-10/BR-012",
      },
    ],
  },
  operations: {
    key: "operations",
    name: "Operations Portal",
    basePath: "/operations",
    permission: "portal.operations.view",
    legacyMappedPageCount: 56,
    tagline: "Factory floor, procurement receiving, lot-tracked warehouse stock, QA/QC, and outbound dispatch.",
    modules: [
      {
        id: "procurement",
        label: "Procurement & Receiving",
        href: "/procurement",
        permission: "procurement.dashboard.view",
        status: "LIVE",
        description: "Requisitions, quotations, purchase orders, goods receipts, and supplier advances.",
        waveNote: "Phase 3 Live",
      },
      {
        id: "inventory",
        label: "Inventory & Warehouse Lots",
        href: "/inventory",
        permission: "inventory.dashboard.view",
        status: "LIVE",
        description: "Lot-tracked balances, stock movements, warehouse transfers, counts, and holds.",
        waveNote: "Phase 4 + Wave 1B Warehouse/Location RLS",
      },
      {
        id: "production",
        label: "Production & Cleaning Batches",
        href: "/production",
        permission: "production.batch.view",
        status: "LIVE",
        description: "Processing plans, batch execution, input/output yields, and routings.",
        waveNote: "Phase 4 Live",
      },
      {
        id: "quality",
        label: "Quality Control & CoA",
        href: "/quality",
        permission: "quality.dashboard.view",
        status: "LIVE",
        description: "Specifications, inspections, holds, NCR/CAPA, and certificates of analysis.",
        waveNote: "Phase 5 + Wave 1B Assigned/Own RLS",
      },
      {
        id: "dispatch-logistics",
        label: "Outbound Dispatch & Logistics",
        href: "/dispatch",
        permission: "dispatch.dispatch.view",
        status: "SCHEDULED_FOR_LATER_WAVE",
        description: "Waybill dispatch register & logistics expenses (Wave 1C base tables live).",
        waveNote: "Base tables live (Wave 1C); ATP & stock deduction awaiting BR-002/BR-023",
      },
    ],
  },
};

export function resolveDefaultPortalPath(permissions: ReadonlySet<PermissionCode>): string {
  const canMgmt = permissions.has("portal.management.view");
  const canOps = permissions.has("portal.operations.view");
  if (canMgmt) return "/management";
  if (canOps) return "/operations";
  return "/dashboard";
}
