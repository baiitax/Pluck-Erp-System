import { NextResponse } from "next/server";

import { NAVIGATION } from "@/config/navigation.config";
import { PORTAL_DEFINITIONS } from "@/config/portals.config";
import { isEnvironmentConfigured } from "@/lib/env";
import { buildSafeIlikePattern, sanitizePostgrestSearchTerm } from "@/lib/validation/search";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolveCurrentPrincipal } from "@/services/auth/resolve-principal";

export type SearchResultItem = {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  href: string;
};

/**
 * Wave 1D RLS-Respecting Global Search API (DEF-016).
 *
 * Security invariants:
 *  - Requires an authenticated, active ERP principal (with AAL2 if privileged).
 *  - Only queries modules for which the caller holds the required permission.
 *  - Uses the authenticated Supabase Server Client so PostgreSQL RLS filters every single row.
 */
export async function GET(request: Request) {
  if (!isEnvironmentConfigured()) {
    return NextResponse.json({ results: [], error: "Environment not configured" }, { status: 503 });
  }

  const resolution = await resolveCurrentPrincipal();
  if (resolution.status !== "authenticated") {
    return NextResponse.json({ results: [], error: "Authentication required" }, { status: 401 });
  }

  const { principal } = resolution;
  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("q") ?? "").trim();

  const safePattern = buildSafeIlikePattern(rawQuery);
  const cleanedTerm = sanitizePostgrestSearchTerm(rawQuery);
  if (!safePattern || cleanedTerm.length < 2) {
    return NextResponse.json({ results: [] as SearchResultItem[] });
  }
  const lower = cleanedTerm.toLowerCase();
  const results: SearchResultItem[] = [];

  // 1. Permission-filtered navigation & portal shortcuts
  for (const portal of Object.values(PORTAL_DEFINITIONS)) {
    if (
      principal.permissions.has(portal.permission) &&
      (portal.name.toLowerCase().includes(lower) || portal.tagline.toLowerCase().includes(lower))
    ) {
      results.push({
        id: `portal:${portal.key}`,
        category: "Portals",
        title: portal.name,
        subtitle: portal.tagline,
        href: portal.basePath,
      });
    }
  }

  for (const group of NAVIGATION) {
    for (const item of group.items) {
      if (
        principal.permissions.has(item.permission) &&
        (item.label.toLowerCase().includes(lower) || item.href.toLowerCase().includes(lower))
      ) {
        results.push({
          id: `nav:${item.href}`,
          category: "Navigation",
          title: item.label,
          subtitle: `${group.label} · ${item.href}`,
          href: item.href,
        });
      }
    }
  }

  // 2. Live RLS-filtered entity queries (only executed when caller holds module view permission)
  const supabase = await createSupabaseServerClient();
  const queries: Promise<void>[] = [];

  if (principal.permissions.has("employees.employee.view")) {
    queries.push(
      Promise.resolve(
        supabase
          .from("employees")
          .select("id, employee_number, first_name, last_name, job_title")
          .or(
            `first_name.ilike.${safePattern},last_name.ilike.${safePattern},employee_number.ilike.${safePattern}`,
          )
          .limit(5),
      ).then(({ data }) => {
        for (const row of data ?? []) {
          results.push({
            id: `emp:${row.id}`,
            category: "Employees",
            title: `${row.first_name} ${row.last_name}`,
            subtitle: `${row.employee_number}${row.job_title ? ` · ${row.job_title}` : ""}`,
            href: `/administration/employees/${row.id}`,
          });
        }
      }),
    );
  }

  if (principal.permissions.has("master_data.products.view")) {
    queries.push(
      Promise.resolve(
        supabase
          .from("products")
          .select("id, reference, code, name")
          .or(`name.ilike.${safePattern},code.ilike.${safePattern},reference.ilike.${safePattern}`)
          .limit(5),
      ).then(({ data }) => {
        for (const row of data ?? []) {
          results.push({
            id: `prod:${row.id}`,
            category: "Products",
            title: row.name,
            subtitle: `${row.code} · ${row.reference}`,
            href: `/master-data/products/${row.id}`,
          });
        }
      }),
    );
  }

  if (principal.permissions.has("master_data.suppliers.view")) {
    queries.push(
      Promise.resolve(
        supabase
          .from("suppliers")
          .select("id, reference, legal_name")
          .or(`legal_name.ilike.${safePattern},reference.ilike.${safePattern}`)
          .limit(5),
      ).then(({ data }) => {
        for (const row of data ?? []) {
          results.push({
            id: `sup:${row.id}`,
            category: "Suppliers",
            title: row.legal_name,
            subtitle: row.reference,
            href: `/master-data/suppliers/${row.id}`,
          });
        }
      }),
    );
  }

  if (principal.permissions.has("master_data.customers.view")) {
    queries.push(
      Promise.resolve(
        supabase
          .from("customers")
          .select("id, reference, legal_name")
          .or(`legal_name.ilike.${safePattern},reference.ilike.${safePattern}`)
          .limit(5),
      ).then(({ data }) => {
        for (const row of data ?? []) {
          results.push({
            id: `cust:${row.id}`,
            category: "Customers",
            title: row.legal_name,
            subtitle: row.reference,
            href: `/master-data/customers/${row.id}`,
          });
        }
      }),
    );
  }

  if (principal.permissions.has("procurement.purchase_order.view")) {
    queries.push(
      Promise.resolve(
        supabase
          .from("purchase_orders")
          .select("id, reference, status")
          .ilike("reference", safePattern)
          .limit(5),
      ).then(({ data }) => {
        for (const row of data ?? []) {
          results.push({
            id: `po:${row.id}`,
            category: "Purchase Orders",
            title: row.reference,
            subtitle: `Status: ${row.status}`,
            href: `/procurement/purchase-orders/${row.id}`,
          });
        }
      }),
    );
  }

  await Promise.allSettled(queries);

  return NextResponse.json({ results: results.slice(0, 20) });
}
