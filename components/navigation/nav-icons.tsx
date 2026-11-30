import type { IconType as LucideIcon } from "react-icons";
import { LuBanknote as Banknote, LuChartBar as BarChart3, LuBell as Bell, LuBoxes as Boxes, LuBriefcase as Briefcase, LuBuilding2 as Building2, LuClipboardCheck as ClipboardCheck, LuGavel as Gavel, LuGitBranch as GitBranch, LuNetwork as Network, LuScale as Scale, LuUserSearch as UserSearch, LuWorkflow as Workflow, LuClipboardList as ClipboardList, LuFactory as Factory, LuFileText as FileText, LuIdCard as IdCard, LuLayoutDashboard as LayoutDashboard, LuPackage as Package, LuReceipt as Receipt, LuScanLine as ScanLine, LuSettings as Settings, LuShieldCheck as ShieldCheck, LuShoppingCart as ShoppingCart, LuTruck as Truck, LuUsers as Users, LuWallet as Wallet, LuWarehouse as Warehouse } from "react-icons/lu";

import type { NavIconKey } from "@/config/navigation.config";

export const NAV_ICONS: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  employees: IdCard,
  departments: Building2,
  users: Users,
  roles: ShieldCheck,
  permissions: ClipboardCheck,
  positions: Workflow,
  orgchart: Network,
  governance: Gavel,
  delegation: GitBranch,
  sod: Scale,
  review: UserSearch,
  audit: ClipboardList,
  settings: Settings,
  masterdata: Boxes,
  procurement: ShoppingCart,
  production: Factory,
  inventory: Warehouse,
  quality: ScanLine,
  sales: Briefcase,
  dispatch: Truck,
  export: Package,
  finance: Banknote,
  expenses: Receipt,
  treasury: Wallet,
  assets: Boxes,
  reports: BarChart3,
  approvals: FileText,
  documents: FileText,
  notifications: Bell,
};
