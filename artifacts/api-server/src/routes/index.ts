import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { verifyAdminSession } from "../lib/adminAuth";
import healthRouter from "./health";
import authRouter from "./auth";
import analyticsRouter from "./analytics";
import statisticsRouter from "./statistics";
import adminsRouter from "./admins";
import shopsRouter from "./shops";
import partnersRouter from "./partners";
import portalRouter from "./portal";
import productsRouter from "./products";
import attendantsRouter from "./attendants";
import salesRouter from "./sales";
import purchasesRouter from "./purchases";
import packagesRouter from "./packages";
import subscriptionsRouter from "./subscriptions";
import paymentsRouter from "./payments";
import smsRouter from "./sms";
import emailRouter from "./email";
import aiLogsRouter from "./ai-logs";
import settingsRouter from "./settings";
import whatsNewRouter from "./whats-new";
import leadAnalysisRouter from "./lead-analysis";
import whatsappRouter from "./whatsapp";
import auditRouter from "./audit";
import integrationKeysRouter from "./integration-keys";
import integrationAppsRouter from "./integration-apps";
import teamRouter from "./team";
import { requirePermission } from "../lib/permissions";

const router: IRouter = Router();

/**
 * Everything below the public routes requires a valid operator session (the token minted by
 * POST /auth/login). Public: health check, operator login, the partner portal (its own partner
 * session, verified in routes/portal.ts) and the read-only "What's New" page data.
 */
function requireAdminSession(req: Request, res: Response, next: NextFunction): void {
  if (req.path.startsWith("/portal/")) return next();
  if (req.method === "GET" && req.path === "/whats-new") return next();
  if (!verifyAdminSession(req.headers.authorization)) {
    res.status(401).json({ message: "Authorization required" });
    return;
  }
  next();
}

router.use(healthRouter);
router.use(authRouter);
router.use(portalRouter);
router.use(requireAdminSession);
router.use(requirePermission);
router.use(teamRouter);
router.use(analyticsRouter);
router.use(auditRouter);
router.use(statisticsRouter);
router.use(adminsRouter);
router.use(shopsRouter);
router.use(partnersRouter);
router.use(productsRouter);
router.use(attendantsRouter);
router.use(salesRouter);
router.use(purchasesRouter);
router.use(packagesRouter);
router.use(subscriptionsRouter);
router.use(paymentsRouter);
router.use(smsRouter);
router.use(emailRouter);
router.use(aiLogsRouter);
router.use(settingsRouter);
router.use(whatsNewRouter);
router.use(leadAnalysisRouter);
router.use(whatsappRouter);
router.use(integrationKeysRouter);
router.use(integrationAppsRouter);

export default router;
