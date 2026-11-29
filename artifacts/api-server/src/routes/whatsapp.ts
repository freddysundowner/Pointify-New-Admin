import { Router, type IRouter } from "express";
import { verifyAdminSession } from "../lib/adminAuth";

/**
 * Proxy to the standalone WhatsApp assistant service (pointify-whatsapp-bot).
 *
 *   browser (staff session)  ->  /api/whatsapp/<area>/...  ->  WHATSAPP_BOT_URL/admin/<area>/...
 *
 * - Staff only: the proxy session token is verified here; the bot's admin key (WHATSAPP_BOT_ADMIN_KEY) never reaches the browser.
 * - Only the areas the admin pages use are forwarded.
 * - New campaigns and discounts are stamped with the staff member's email (`created_by`).
 */
const router: IRouter = Router();

const AREAS = new Set(["status", "settings", "connections", "templates", "campaigns", "offers", "conversations", "llm", "leadintel", "knowledge"]);
const TIMEOUT_MS = 60_000;

router.use("/whatsapp", async (req, res) => {
  const session = verifyAdminSession(req.headers.authorization);
  if (!session) {
    res.status(401).json({ message: "Authorization required" });
    return;
  }
  const base = (process.env["WHATSAPP_BOT_URL"] ?? "").trim().replace(/\/+$/, "");
  const key = (process.env["WHATSAPP_BOT_ADMIN_KEY"] ?? "").trim();
  if (!base || !key) {
    res.status(503).json({ message: "The WhatsApp assistant is not configured (set WHATSAPP_BOT_URL and WHATSAPP_BOT_ADMIN_KEY on the admin server)." });
    return;
  }
  const area = req.path.split("/").filter(Boolean)[0] ?? "";
  if (!AREAS.has(area)) {
    res.status(404).json({ message: "Unknown WhatsApp area" });
    return;
  }

  const qs = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
  const method = req.method.toUpperCase();
  let body: unknown = req.body;
  if (method === "POST" && /^\/(campaigns|offers)\/?$/.test(req.path) && body && typeof body === "object") {
    body = { ...(body as Record<string, unknown>), created_by: session.email };
  }
  const hasBody = !["GET", "HEAD", "DELETE"].includes(method) && body !== undefined && body !== null;

  try {
    const upstream = await fetch(`${base}/admin${req.path}${qs}`, {
      method,
      headers: { "X-Bot-Admin-Key": key, Accept: "application/json", ...(hasBody ? { "Content-Type": "application/json" } : {}) },
      body: hasBody ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await upstream.text();
    res.status(upstream.status);
    if (!text) {
      res.end();
      return;
    }
    try {
      res.json(JSON.parse(text));
    } catch {
      res.type("text/plain").send(text);
    }
  } catch (err) {
    req.log.error({ err, area }, "WhatsApp bot request failed");
    res.status(502).json({ message: "The WhatsApp assistant did not respond" });
  }
});

export default router;
