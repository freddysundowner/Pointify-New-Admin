import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import { verifyAdminSession } from "./adminAuth";
import { upstreamFetch, authHeaderFrom } from "./upstream";
import { logger } from "./logger";

/**
 * Who reset whose password, from the operator console.
 *
 * Resets are proxied to the upstream POS API, which overwrites the account's password and SMSes the
 * new one to the owner. The upstream keeps no record of who asked, so the proxy writes one: an
 * append-only JSON-lines file next to the server (same place and reasoning as the What's New file).
 * The password itself is never logged.
 */
// At runtime __dirname is artifacts/api-server/dist (bundled output), so "../data" is
// artifacts/api-server/data — kept out of git.
const AUDIT_FILE = process.env["AUDIT_LOG_FILE"]?.trim()
  ? path.resolve(process.env["AUDIT_LOG_FILE"]!.trim())
  : path.resolve(__dirname, "../data/password-resets.jsonl");

export interface PasswordResetEntry {
  at: string;
  kind: "owner" | "attendant";
  targetId: string;
  targetName?: string;
  staffId: string;
  staffEmail: string;
  ip: string;
  userAgent: string;
  /** HTTP status the upstream answered with (200 = the password was changed). */
  status: number;
}

function clientIp(req: Request): string {
  const fwd = req.headers["x-forwarded-for"];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(",")[0]?.trim();
  return first || req.socket.remoteAddress || "";
}

function append(entry: PasswordResetEntry): void {
  try {
    fs.mkdirSync(path.dirname(AUDIT_FILE), { recursive: true });
    fs.appendFileSync(AUDIT_FILE, JSON.stringify(entry) + "\n", "utf8");
  } catch (err) {
    logger.error({ err, file: AUDIT_FILE }, "could not write the password-reset audit log");
  }
}

/** Call before proxying a reset: records one entry when the response finishes, whatever its outcome. */
export function auditPasswordReset(req: Request, res: Response, kind: "owner" | "attendant", targetId: string): void {
  const session = verifyAdminSession(req.headers.authorization);
  const base = {
    at: new Date().toISOString(),
    kind,
    targetId,
    staffId: session?.id ?? "",
    staffEmail: session?.email ?? "",
    ip: clientIp(req),
    userAgent: String(req.headers["user-agent"] ?? "").slice(0, 200),
  };
  res.on("finish", () => {
    void (async () => {
      let targetName: string | undefined;
      try {
        // best effort, after the response has gone: a readable name beside the id
        const r = await upstreamFetch({
          method: "GET",
          path: kind === "owner" ? `/admin/${targetId}` : `/attendants/${targetId}`,
          authHeader: authHeaderFrom(req),
        });
        const d = r.data as { username?: unknown; name?: unknown } | null;
        const n = d?.username ?? d?.name;
        if (typeof n === "string" && n) targetName = n.slice(0, 120);
      } catch {
        // the id is still recorded
      }
      append({ ...base, ...(targetName ? { targetName } : {}), status: res.statusCode });
    })();
  });
}

/** Newest first. */
export function readPasswordResets(limit: number): PasswordResetEntry[] {
  let raw: string;
  try {
    raw = fs.readFileSync(AUDIT_FILE, "utf8");
  } catch {
    return [];
  }
  const out: PasswordResetEntry[] = [];
  const lines = raw.split("\n");
  for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
    const line = lines[i]?.trim();
    if (!line) continue;
    try {
      out.push(JSON.parse(line) as PasswordResetEntry);
    } catch {
      // a torn line from a crash mid-write: skip it
    }
  }
  return out;
}
