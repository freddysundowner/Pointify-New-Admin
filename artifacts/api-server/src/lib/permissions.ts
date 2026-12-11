import type { NextFunction, Request, Response } from "express";
import { staffHeaders, upstreamFetch } from "./upstream";
import { verifyAdminSession } from "./adminAuth";

/**
 * Who may do what in the admin portal.
 *
 * A staff member has a role; a role is a list of permission keys; a super admin (no role) may do everything and is
 * the only kind who manages the team. Every request is checked here on the server, so hiding a menu item is only a
 * convenience for the person. A route this file does not know about is refused for everyone but super admins, so a new
 * page can never be open by accident.
 */

export interface Permission {
  key: string;
  label: string;
}
export interface PermissionGroup {
  title: string;
  items: Permission[];
}

export const CATALOG: PermissionGroup[] = [
  { title: "Overview", items: [
    { key: "overview.view", label: "See the dashboard and statistics" },
    { key: "insights.view", label: "See AI insights" },
  ] },
  { title: "Platform users", items: [
    { key: "users.view", label: "See users" },
    { key: "users.edit", label: "Change user details" },
    { key: "users.reset_password", label: "Reset a user's password" },
    { key: "users.delete", label: "Delete users" },
  ] },
  { title: "Shops", items: [
    { key: "shops.view", label: "See shops and shop categories" },
    { key: "shops.edit", label: "Add and change shops and categories" },
    { key: "shops.delete", label: "Delete shops and categories" },
  ] },
  { title: "Attendants", items: [
    { key: "attendants.view", label: "See attendants" },
    { key: "attendants.edit", label: "Add and change attendants, reset their passwords" },
    { key: "attendants.delete", label: "Delete attendants" },
  ] },
  { title: "Products, sales and purchases", items: [
    { key: "products.view", label: "See products" },
    { key: "products.edit", label: "Add, change and delete products and categories" },
    { key: "sales.view", label: "See sales and purchases" },
    { key: "sales.edit", label: "Change sales and record returns" },
  ] },
  { title: "Partners and leads", items: [
    { key: "partners.view", label: "See partners" },
    { key: "partners.edit", label: "Add and change partners" },
    { key: "partners.credit", label: "Add money to a partner's wallet" },
    { key: "partners.delete", label: "Delete partners" },
    { key: "leads.view", label: "See leads" },
    { key: "leads.edit", label: "Add, change and delete leads" },
  ] },
  { title: "Plans and subscriptions", items: [
    { key: "packages.view", label: "See packages" },
    { key: "packages.edit", label: "Add, change and delete packages" },
    { key: "subscriptions.view", label: "See subscriptions" },
    { key: "subscriptions.manage", label: "Renew, extend, verify and delete subscriptions" },
  ] },
  { title: "Payments", items: [
    { key: "payments.view", label: "See payments received" },
    { key: "payments.review", label: "Review and match payments" },
    { key: "payments.withdraw", label: "Send money out (withdrawals)" },
  ] },
  { title: "Messaging", items: [
    { key: "messaging.view", label: "See SMS, WhatsApp and email history" },
    { key: "messaging.send", label: "Send SMS, WhatsApp and email, top up SMS" },
  ] },
  { title: "Connections and settings", items: [
    { key: "integrations.view", label: "See API keys and connected systems" },
    { key: "integrations.manage", label: "Create and remove API keys and connected systems" },
    { key: "settings.view", label: "See settings and the password reset log" },
    { key: "settings.edit", label: "Change settings and What's New" },
  ] },
];

export const ALL_KEYS = new Set(CATALOG.flatMap((g) => g.items.map((i) => i.key)));
const VIEW_KEYS = [...ALL_KEYS].filter((k) => k.endsWith(".view"));

/** Roles created the first time the Team page opens. They are ordinary roles afterwards: rename, change or delete them. */
export const PRESET_ROLES: { name: string; permissions: string[] }[] = [
  {
    name: "Support",
    permissions: ["overview.view", "users.view", "shops.view", "attendants.view", "products.view", "sales.view", "partners.view", "leads.view", "packages.view", "subscriptions.view", "messaging.view", "messaging.send"],
  },
  {
    name: "Sales",
    permissions: ["overview.view", "users.view", "shops.view", "leads.view", "leads.edit", "partners.view", "partners.edit", "packages.view", "subscriptions.view", "subscriptions.manage", "messaging.view"],
  },
  {
    name: "Finance",
    permissions: ["overview.view", "users.view", "shops.view", "partners.view", "partners.credit", "packages.view", "subscriptions.view", "subscriptions.manage", "payments.view", "payments.review", "payments.withdraw"],
  },
  { name: "Viewer", permissions: VIEW_KEYS.filter((k) => k !== "payments.view") },
];

// ---- which permission a request needs. First match wins, so specific routes come before general ones.
type Need = string | "super" | "any";
const RULES: [string, RegExp, Need][] = [
  ["*", /^\/team(\/|$)/, "super"],
  ["GET", /^\/auth\/me$/, "any"],
  ["GET", /^\/whats-new$/, "any"],
  ["PUT", /^\/whats-new$/, "settings.edit"],

  ["GET", /^\/(analytics|statistics|shops\/stats)(\/|$)/, "overview.view"],
  ["GET", /^\/ai-logs(\/|$)/, "insights.view"],

  ["GET", /^\/admins(\/|$)/, "users.view"],
  ["POST", /^\/admins\/[^/]+\/reset-password$/, "users.reset_password"],
  ["PUT", /^\/admins\/[^/]+$/, "users.edit"],
  ["DELETE", /^\/admins\/[^/]+$/, "users.delete"],

  ["GET", /^\/(shops|shop-categories)(\/|$)/, "shops.view"],
  ["DELETE", /^\/(shops|shop-categories)\//, "shops.delete"],
  ["*", /^\/(shops|shop-categories)(\/|$)/, "shops.edit"],

  ["GET", /^\/attendants(\/|$)/, "attendants.view"],
  ["DELETE", /^\/attendants\//, "attendants.delete"],
  ["*", /^\/attendants(\/|$)/, "attendants.edit"],

  ["GET", /^\/(products|product-categories)(\/|$)/, "products.view"],
  ["*", /^\/(products|product-categories)(\/|$)/, "products.edit"],
  ["GET", /^\/(sales|purchases)(\/|$)/, "sales.view"],
  ["*", /^\/sales(\/|$)/, "sales.edit"],

  ["GET", /^\/partners(\/|$)/, "partners.view"],
  ["POST", /^\/partners\/[^/]+\/credit$/, "partners.credit"],
  ["DELETE", /^\/partners\//, "partners.delete"],
  ["*", /^\/partners(\/|$)/, "partners.edit"],
  ["GET", /^\/leads(\/|$)/, "leads.view"],
  ["*", /^\/leads(\/|$)/, "leads.edit"],

  ["GET", /^\/packages(\/|$)/, "packages.view"],
  ["*", /^\/packages(\/|$)/, "packages.edit"],
  ["GET", /^\/subscriptions(\/|$)/, "subscriptions.view"],
  ["*", /^\/subscriptions(\/|$)/, "subscriptions.manage"],

  ["GET", /^\/payments\/received$/, "payments.view"],
  ["POST", /^\/payments\/received\/review$/, "payments.review"],
  ["POST", /^\/payments\/withdraw$/, "payments.withdraw"],

  ["GET", /^\/(sms\/logs|communications|email\/status|whatsapp)(\/|$)/, "messaging.view"],
  ["*", /^\/(sms|email|whatsapp)(\/|$)/, "messaging.send"],

  ["GET", /^\/integration-(keys|apps)(\/|$)/, "integrations.view"],
  ["*", /^\/integration-(keys|apps)(\/|$)/, "integrations.manage"],

  ["GET", /^\/(settings|audit)(\/|$)/, "settings.view"],
  ["*", /^\/settings(\/|$)/, "settings.edit"],
];

export function needFor(method: string, path: string): Need {
  const clean = path.replace(/\/+$/, "") || "/";
  for (const [m, pattern, need] of RULES) {
    if ((m === "*" || m === method) && pattern.test(clean)) return need;
  }
  return "super";
}

// ---- what one signed-in person may do, asked of the POS API and remembered briefly
export interface Access {
  active: boolean;
  superAdmin: boolean;
  permissions: string[];
  roleName: string;
  name: string;
  email: string;
}

const FRESH_MS = 30_000; // a role change or switch-off takes effect within this long
const STALE_OK_MS = 5 * 60_000; // if the POS API cannot be reached, a recent answer is still used
const known = new Map<string, { at: number; access: Access }>();

export async function accessFor(staffId: string): Promise<Access | null> {
  const hit = known.get(staffId);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.access;
  try {
    const result = await upstreamFetch({ method: "GET", path: `/staff-admin/access/${encodeURIComponent(staffId)}`, headers: staffHeaders() });
    if (result.status === 200 && result.data && typeof result.data === "object") {
      const access = result.data as Access;
      known.set(staffId, { at: Date.now(), access });
      return access;
    }
  } catch {
    /* fall through to a recent answer */
  }
  return hit && Date.now() - hit.at < STALE_OK_MS ? hit.access : null; // null: cannot tell, so refuse
}

export function forgetAccess(staffId?: string): void {
  if (staffId) known.delete(staffId);
  else known.clear();
}

export const can = (access: Access, need: string) => access.superAdmin || access.permissions.includes(need);

/** Runs after the signed-in check. Refuses what the person's role does not allow. */
export async function requirePermission(req: Request, res: Response, next: NextFunction): Promise<void> {
  const session = verifyAdminSession(req.headers.authorization);
  if (!session) {
    res.status(401).json({ message: "Authorization required" });
    return;
  }
  const access = await accessFor(session.id);
  if (!access) {
    res.status(503).json({ message: "Could not check your permissions just now. Try again in a moment." });
    return;
  }
  if (!access.active) {
    res.status(401).json({ message: "This account has been switched off" });
    return;
  }
  res.locals["access"] = access;
  const need = needFor(req.method, req.path);
  if (need === "any" || (need === "super" ? access.superAdmin : can(access, need))) {
    next();
    return;
  }
  req.log?.warn({ staff: session.email, method: req.method, path: req.path, need }, "Refused: role does not allow this");
  res.status(403).json({ message: "Your role does not allow this." });
}
