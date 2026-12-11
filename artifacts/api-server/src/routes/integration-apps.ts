import { Router, type IRouter } from "express";
import { staffProxy } from "../lib/upstream";
import { verifyAdminSession } from "../lib/adminAuth";

// Outside systems that account owners can connect to with "Connect Pointify". staffProxy checks our session first.
const router: IRouter = Router();
const segment = (value: unknown) => encodeURIComponent(String(value));

router.get("/integration-apps", async (req, res) => {
  await staffProxy(req, res, { method: "GET", path: "/integration-apps" });
});

router.post("/integration-apps", async (req, res) => {
  const session = verifyAdminSession(req.headers.authorization);
  await staffProxy(req, res, { method: "POST", path: "/integration-apps", body: { ...req.body, by: session?.email } });
});

router.put("/integration-apps/:id", async (req, res) => {
  await staffProxy(req, res, { method: "PUT", path: `/integration-apps/${segment(req.params["id"])}`, body: req.body });
});

router.post("/integration-apps/:id/revoke", async (req, res) => {
  await staffProxy(req, res, { method: "POST", path: `/integration-apps/${segment(req.params["id"])}/revoke`, body: {} });
});

export default router;
