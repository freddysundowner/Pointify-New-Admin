import { Router, type IRouter } from "express";
import { proxy, payoutHeaders, staffProxy } from "../lib/upstream";
import { verifyAdminSession } from "../lib/adminAuth";
import { normalizeKenyanMsisdn } from "../lib/phone";

const router: IRouter = Router();

// Every M-Pesa confirmation the POS API has received (read only).
router.get("/payments/received", async (req, res) => {
  await staffProxy(req, res, { method: "GET", path: "/payment/received", query: req.query as Record<string, unknown> });
});

// Accept an unassigned payment (or undo). The name recorded comes from the signed-in session, never from the browser.
router.post("/payments/received/review", async (req, res) => {
  const session = verifyAdminSession(req.headers.authorization);
  const { key, action, note } = (req.body ?? {}) as Record<string, unknown>;
  await staffProxy(req, res, { method: "POST", path: "/payment/received/review", body: { key, action, note, by: session?.email } });
});

router.post("/payments/withdraw", async (req, res) => {
  // this moves real money: only a signed-in staff member
  if (!verifyAdminSession(req.headers.authorization)) {
    res.status(401).json({ message: "Authorization required" });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  // Safaricom B2C rejects local phone formats (e.g. 07XXXXXXXX) with a 400
  // "Invalid PartyB", and the upstream forwards the number unchanged — so
  // normalize to MSISDN (2547XXXXXXXX) here before proxying.
  const phone = normalizeKenyanMsisdn(String(body["phonenumber"] ?? ""));
  if (!phone) {
    res.status(400).json({
      message: "Enter a valid Kenyan M-Pesa number, e.g. 0712345678.",
    });
    return;
  }
  await proxy(req, res, {
    method: "POST",
    path: "/payments/mpesa/withdraw",
    body: { ...body, phonenumber: phone },
    headers: payoutHeaders(),
  });
});

export default router;
