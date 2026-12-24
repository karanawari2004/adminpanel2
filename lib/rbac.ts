export const ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "manage",
  "approve",
  "export",
] as const;

export type Action = (typeof ACTIONS)[number];

export const ACTION_LABELS: Record<Action, string> = {
  view: "View",
  create: "Create",
  edit: "Edit",
  delete: "Delete",
  manage: "Manage",
  approve: "Approve",
  export: "Export",
};

export const MODULES = [
  { key: "dashboard", label: "Dashboard", defaultRoute: "/Events" },
  { key: "events", label: "Events", defaultRoute: "/Events" },
  { key: "bookings", label: "Bookings", defaultRoute: "/VenueandTableBooking" },
  { key: "ticketHistory", label: "Ticket History", defaultRoute: "/TicketHistory" },
  { key: "transactions", label: "Transactions", defaultRoute: "/TransactionHistory" },
  { key: "devices", label: "Devices", defaultRoute: "/devices" },
  { key: "clubs", label: "Clubs", defaultRoute: "/Clubs" },
  { key: "reports", label: "Reports", defaultRoute: "/Report" },
  { key: "logs", label: "Activity Logs", defaultRoute: "/Logs" },
  { key: "library", label: "Library", defaultRoute: "/Library" },
  { key: "users", label: "Users & Access", defaultRoute: "/TeamAndAccess" },
  { key: "settings", label: "Settings", defaultRoute: "/configurations" },
] as const;

export type ModuleKey = (typeof MODULES)[number]["key"];

export type ModulePermissions = Record<Action, boolean>;
export type PermissionMatrix = Record<ModuleKey, ModulePermissions>;

export type RoleRecord = {
  id: string;
  name: string;
  description: string;
  color: string;
  isSystem: boolean;
  isLocked?: boolean;
  permissions: PermissionMatrix;
};

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  roleColor: string;
  isSuperAdmin: boolean;
  club: string;
  status: "Active" | "Inactive";
  joinedAt: string;
  color: string;
  permissions: PermissionMatrix;
};

export const ALL_MODULE_KEYS: ModuleKey[] = MODULES.map((m) => m.key);

export function emptyActionMap(): ModulePermissions {
  return {
    view: false,
    create: false,
    edit: false,
    delete: false,
    manage: false,
    approve: false,
    export: false,
  };
}

export function fullActionMap(): ModulePermissions {
  return {
    view: true,
    create: true,
    edit: true,
    delete: true,
    manage: true,
    approve: true,
    export: true,
  };
}

export function makeMatrix(
  grants: Partial<Record<ModuleKey, Action[] | "all">>
): PermissionMatrix {
  const matrix = {} as PermissionMatrix;
  for (const mod of ALL_MODULE_KEYS) {
    const grant = grants[mod];
    if (grant === "all") {
      matrix[mod] = fullActionMap();
    } else {
      const map = emptyActionMap();
      if (grant) {
        for (const act of grant) {
          map[act] = true;
        }
      }
      matrix[mod] = map;
    }
  }
  return matrix;
}

export function fullMatrix(): PermissionMatrix {
  return makeMatrix(
    Object.fromEntries(ALL_MODULE_KEYS.map((k) => [k, "all"])) as Record<
      ModuleKey,
      "all"
    >
  );
}

export function normalizeMatrix(input: unknown): PermissionMatrix {
  const matrix = {} as PermissionMatrix;
  const src =
    input && typeof input === "object" ? (input as Record<string, unknown>) : {};

  for (const mod of ALL_MODULE_KEYS) {
    const row =
      src[mod] && typeof src[mod] === "object"
        ? (src[mod] as Record<string, unknown>)
        : {};
    const out = emptyActionMap();
    for (const act of ACTIONS) {
      out[act] = Boolean(row[act]);
    }
    matrix[mod] = out;
  }
  return matrix;
}

export function createDefaultRoles(): RoleRecord[] {
  return [
    {
      id: "super_admin",
      name: "Super Admin",
      description: "Full unrestricted access to every module, role, and setting.",
      color: "#4c1dd1",
      isSystem: true,
      isLocked: true,
      permissions: fullMatrix(),
    },
    {
      id: "admin",
      name: "Admin",
      description: "Full operational and team management access.",
      color: "#6d28d9",
      isSystem: true,
      permissions: fullMatrix(),
    },
    {
      id: "manager",
      name: "Manager",
      description: "Manages events, bookings, clubs, devices, reports, and library.",
      color: "#1565c0",
      isSystem: true,
      permissions: makeMatrix({
        dashboard: ["view"],
        events: ["view", "create", "edit", "delete", "manage", "approve", "export"],
        bookings: ["view", "create", "edit", "approve", "export"],
        ticketHistory: ["view", "export"],
        transactions: ["view", "export"],
        devices: ["view", "create", "edit"],
        clubs: ["view", "edit"],
        reports: ["view", "export"],
        logs: ["view"],
        library: ["view", "create", "edit"],
        users: ["view"],
        settings: ["view"],
      }),
    },
    {
      id: "operator",
      name: "Operator",
      description: "Operates events, devices, scanner logs, and ticket history.",
      color: "#15803d",
      isSystem: true,
      permissions: makeMatrix({
        dashboard: ["view"],
        events: ["view", "edit"],
        devices: ["view", "edit"],
        ticketHistory: ["view"],
        logs: ["view"],
      }),
    },
    {
      id: "cashier",
      name: "Cashier",
      description: "Handles ticket history, transactions, and booking checks.",
      color: "#b45309",
      isSystem: true,
      permissions: makeMatrix({
        dashboard: ["view"],
        bookings: ["view"],
        ticketHistory: ["view", "export"],
        transactions: ["view", "export"],
      }),
    },
    {
      id: "employee",
      name: "Employee",
      description: "Read-only access to events and dashboard.",
      color: "#5b6178",
      isSystem: true,
      permissions: makeMatrix({
        dashboard: ["view"],
        events: ["view"],
      }),
    },
    {
      id: "staff",
      name: "Staff",
      description: "Day-to-day viewing and ticket/booking operations.",
      color: "#0f766e",
      isSystem: true,
      permissions: makeMatrix({
        dashboard: ["view"],
        events: ["view"],
        bookings: ["view", "edit"],
        ticketHistory: ["view"],
        logs: ["view"],
      }),
    },
  ];
}

export function hasPermission(
  permissions: PermissionMatrix | undefined | null,
  moduleKey: ModuleKey,
  action: Action = "view"
): boolean {
  if (!permissions) return false;
  return Boolean(permissions[moduleKey]?.[action]);
}

export function getPermittedModules(
  permissions: PermissionMatrix | undefined | null
): ModuleKey[] {
  if (!permissions) return [];
  return ALL_MODULE_KEYS.filter((mod) => Boolean(permissions[mod]?.view));
}

export const ROUTE_RULES: {
  prefix: string;
  module: ModuleKey;
  action: Action;
}[] = [
  { prefix: "/Events/Add", module: "events", action: "create" },
  { prefix: "/Events/Details", module: "events", action: "view" },
  { prefix: "/Events", module: "events", action: "view" },
  { prefix: "/VenueandTableBooking", module: "bookings", action: "view" },
  { prefix: "/ConformPaidBooking", module: "bookings", action: "view" },
  { prefix: "/TicketHistory", module: "ticketHistory", action: "view" },
  { prefix: "/TransactionHistory", module: "transactions", action: "view" },
  { prefix: "/devices", module: "devices", action: "view" },
  { prefix: "/Clubs", module: "clubs", action: "view" },
  { prefix: "/Report", module: "reports", action: "view" },
  { prefix: "/EventEndRport", module: "reports", action: "view" },
  { prefix: "/Logs", module: "logs", action: "view" },
  { prefix: "/Library", module: "library", action: "view" },
  { prefix: "/TeamAndAccess", module: "users", action: "view" },
  { prefix: "/configurations", module: "settings", action: "view" },
];

export function getRouteRequirement(
  pathname: string
): { module: ModuleKey; action: Action } | null {
  if (pathname === "/Login" || pathname === "/ChangePassword" || pathname === "/") {
    return null;
  }
  const match = ROUTE_RULES.find(
    (r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`)
  );
  return match ? { module: match.module, action: match.action } : null;
}

export function getFirstPermittedRoute(
  permissions: PermissionMatrix | undefined | null
): string {
  if (!permissions) return "/ChangePassword";
  const order: { path: string; module: ModuleKey }[] = [
    { path: "/Events", module: "events" },
    { path: "/VenueandTableBooking", module: "bookings" },
    { path: "/TicketHistory", module: "ticketHistory" },
    { path: "/TransactionHistory", module: "transactions" },
    { path: "/devices", module: "devices" },
    { path: "/Clubs", module: "clubs" },
    { path: "/Report", module: "reports" },
    { path: "/Logs", module: "logs" },
    { path: "/Library", module: "library" },
    { path: "/TeamAndAccess", module: "users" },
  ];
  const found = order.find((item) => hasPermission(permissions, item.module, "view"));
  return found ? found.path : "/ChangePassword";
}

export const MODULE_LABEL_MAP: Record<ModuleKey, string> = Object.fromEntries(
  MODULES.map((m) => [m.key, m.label])
) as Record<ModuleKey, string>;

export const ROLE_COLORS = [
  "#4c1dd1",
  "#6d28d9",
  "#1565c0",
  "#15803d",
  "#b45309",
  "#be123c",
  "#0f766e",
  "#5b6178",
];
