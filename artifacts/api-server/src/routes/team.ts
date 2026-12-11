import { Router, type IRouter } from "express";
import { CATALOG, ALL_KEYS, PRESET_ROLES, forgetAccess, type Access } from "../lib/permissions";
import { staffHeaders, upstreamFetch, staffProxy } from "../lib/upstream";

// The signed-in person's own access (any staff), and the team and roles pages (super admin only: see lib/permissions.ts).
const router: IRouter = Router();
const segment = (value: unknown) => encodeURIComponent(String(value));

router.get("/auth/me", (_req, res) => {
  const a = res.locals["access"] as Access;
  res.json({ name: a.name, email: a.email, roleName: a.roleName, superAdmin: a.superAdmin, permissions: a.permissions });
});

router.get("/team/catalog", (_req, res) => {
  res.json({ groups: CATALOG });
});

// keep only permissions that exist, so a typo or an old key can never be saved
const clean = (body: Record<string, unknown>) => ({
  name: body["name"],
  permissions: (Array.isArray(body["permissions"]) ? body["permissions"] : []).filter((k): k is string => typeof k === "string" && ALL_KEYS.has(k)),
});

router.get("/team/roles", async (req, res) => {
  const list = async () => upstreamFetch({ method: "GET", path: "/staff-admin/roles", headers: staffHeaders() });
  try {
    let result = await list();
    // first time: create the starter roles (a second person opening it at once just hits the unique name)
    if (result.status === 200 && Array.isArray((result.data as { data?: unknown[] })?.data) && !(result.data as { data: unknown[] }).data.length) {
      for (const role of PRESET_ROLES) {
        await upstreamFetch({ method: "POST", path: "/staff-admin/roles", body: role, headers: staffHeaders() });
      }
      result = await list();
    }
    res.status(result.status).json(result.data);
  } catch {
    res.status(502).json({ message: "Upstream request failed" });
  }
});

router.post("/team/roles", async (req, res) => {
  await staffProxy(req, res, { method: "POST", path: "/staff-admin/roles", body: clean(req.body ?? {}) });
});

router.put("/team/roles/:id", async (req, res) => {
  await staffProxy(req, res, { method: "PUT", path: `/staff-admin/roles/${segment(req.params["id"])}`, body: clean(req.body ?? {}) });
  forgetAccess();
});

router.delete("/team/roles/:id", async (req, res) => {
  await staffProxy(req, res, { method: "DELETE", path: `/staff-admin/roles/${segment(req.params["id"])}` });
});

router.get("/team/members", async (req, res) => {
  await staffProxy(req, res, { method: "GET", path: "/staff-admin/members" });
});

router.post("/team/members", async (req, res) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  await staffProxy(req, res, { method: "POST", path: "/staff-admin/members", body: { name: b["name"], email: b["email"], password: b["password"], roleId: b["roleId"] } });
});

router.put("/team/members/:id", async (req, res) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  await staffProxy(req, res, { method: "PUT", path: `/staff-admin/members/${segment(req.params["id"])}`, body: { name: b["name"], roleId: b["roleId"], active: b["active"] } });
  forgetAccess(String(req.params["id"]));
});

router.post("/team/members/:id/password", async (req, res) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  await staffProxy(req, res, { method: "POST", path: `/staff-admin/members/${segment(req.params["id"])}/password`, body: { password: b["password"] } });
});

export default router;
