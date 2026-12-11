import { Router, type IRouter } from "express";
import { upstreamFetch } from "../lib/upstream";
import { signAdminSession } from "../lib/adminAuth";
import { accessFor, forgetAccess } from "../lib/permissions";

const router: IRouter = Router();

// Operator login for the super-admin panel authenticates against the upstream
// Staff collection (POST /staff), not the Admin (shop-owner) collection.
// On success the proxy replaces the upstream JWT with its own signed session
// token (see lib/adminAuth.ts) so proxy-gated endpoints can verify callers.
router.post("/auth/login", async (req, res) => {
  try {
    const result = await upstreamFetch({
      method: "POST",
      path: "/staff",
      body: req.body,
    });
    if (result.status >= 400) {
      res.status(result.status).json(result.data);
      return;
    }
    const body = (result.data ?? {}) as Record<string, unknown>;
    const userdata = (body["userdata"] ?? {}) as Record<string, unknown>;
    const id = typeof userdata["_id"] === "string" ? userdata["_id"] : "";
    const email = typeof userdata["email"] === "string" ? userdata["email"] : "";
    const upstreamToken = typeof body["token"] === "string" ? body["token"] : "";
    if (!id || !email || !upstreamToken) {
      req.log.error({ status: result.status }, "Unexpected upstream login response shape");
      res.status(502).json({ message: "Unexpected response from the POS API" });
      return;
    }
    forgetAccess(id);
    const access = await accessFor(id);
    if (!access) {
      res.status(503).json({ message: "Could not check your permissions just now. Try again in a moment." });
      return;
    }
    if (!access.active) {
      res.status(403).json({ message: "This account has been switched off" });
      return;
    }
    res.status(200).json({
      ...body,
      access: { name: access.name, roleName: access.roleName, superAdmin: access.superAdmin, permissions: access.permissions },
      token: signAdminSession({ id, email, ut: upstreamToken }),
    });
  } catch (err) {
    req.log.error({ err }, "Login proxy failed");
    res.status(502).json({ message: "Upstream request failed" });
  }
});

export default router;
