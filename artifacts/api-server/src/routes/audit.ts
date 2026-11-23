import { Router, type IRouter } from "express";
import { readPasswordResets } from "../lib/auditLog";

const router: IRouter = Router();

// Behind requireAdminSession (see routes/index.ts): operators only.
router.get("/audit/password-resets", (req, res) => {
  const limit = Math.min(Math.max(Number(req.query["limit"]) || 50, 1), 500);
  res.json({ data: readPasswordResets(limit) });
});

export default router;
