import { Router, type IRouter } from "express";
import { staffProxy } from "../lib/upstream";
import { verifyAdminSession } from "../lib/adminAuth";

// API keys that let outside systems work with the shops of an account. staffProxy checks our session before attaching the staff key.
const router: IRouter = Router();
const segment = (value: unknown) => encodeURIComponent(String(value));

router.get("/integration-keys/catalog", async (req, res) => {
  await staffProxy(req, res, { method: "GET", path: "/integration-keys/catalog" });
});

router.get("/integration-keys", async (req, res) => {
  await staffProxy(req, res, { method: "GET", path: "/integration-keys", query: { ownerId: req.query["ownerId"] } });
});

router.post("/integration-keys", async (req, res) => {
  const session = verifyAdminSession(req.headers.authorization);
  await staffProxy(req, res, { method: "POST", path: "/integration-keys", body: { ...req.body, by: session?.email } });
});

router.put("/integration-keys/:id", async (req, res) => {
  await staffProxy(req, res, { method: "PUT", path: `/integration-keys/${segment(req.params["id"])}`, body: req.body });
});

router.post("/integration-keys/:id/revoke", async (req, res) => {
  await staffProxy(req, res, { method: "POST", path: `/integration-keys/${segment(req.params["id"])}/revoke`, body: {} });
});

export default router;
