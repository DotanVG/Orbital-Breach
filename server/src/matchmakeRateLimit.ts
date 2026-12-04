import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from "node:http";
import type { Server as HttpServer } from "node:http";
import type { Server as HttpsServer } from "node:https";
import { isIP } from "node:net";
import express from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { buildCorsHeaders } from "./cors";

/** Join/create bursts from one address. A player uses a handful; this stops floods. */
export const MATCHMAKE_RATE_LIMIT_MAX = 240;
export const MATCHMAKE_RATE_LIMIT_WINDOW_MS = 60_000;

type RequestServer = HttpServer | HttpsServer;

export function isMatchmakePath(pathname: string): boolean {
  return pathname === "/matchmake" || pathname.startsWith("/matchmake/");
}

/**
 * Unset matches the previous behavior: one Render proxy in production, and the
 * socket address in development. `0` ignores X-Forwarded-For. `1` is the
 * right-most forwarded hop. Larger values walk further toward the original client,
 * same as Express `trust proxy` set to that hop count.
 */
export function resolveTrustProxyHops(value: string | undefined, isProd: boolean): number {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") return isProd ? 1 : 0;
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`TRUST_PROXY_HOPS must be a non-negative integer, received ${JSON.stringify(value)}`);
  }
  return Number(trimmed);
}

/**
 * Cloudflare's single visitor address. A list, a duplicate header, or any
 * non-IP is not that value — the caller falls back to `req.ip`.
 */
export function cloudflareConnectingIp(header: string | string[] | undefined): string | undefined {
  if (typeof header !== "string") return undefined;
  const value = header.trim();
  return isIP(value) ? value : undefined;
}

/**
 * Rate-limit key. Behind a trusted proxy, Render's public edge is Cloudflare,
 * which sets `CF-Connecting-IP` to the visitor. `X-Forwarded-For` is not used
 * here: hop 1 is the rotating edge address, and earlier entries can be client
 * supplied. With zero trusted hops the header is ignored, because the client
 * can set it on a direct socket. Otherwise the key is Express `req.ip`.
 */
export function rateLimitClientKey(
  req: { ip?: string; headers: IncomingHttpHeaders; socket?: { remoteAddress?: string | null } },
  trustProxyHops: number,
): string {
  const fromEdge = trustProxyHops > 0 ? cloudflareConnectingIp(req.headers["cf-connecting-ip"]) : undefined;
  return ipKeyGenerator(fromEdge ?? req.ip ?? req.socket?.remoteAddress ?? "unknown");
}

export function installMatchmakeRateLimit(
  server: RequestServer,
  options: {
    trustProxyHops: number;
    isAllowedOrigin: (origin: string | null | undefined) => boolean;
    max?: number;
    windowMs?: number;
  },
): void {
  // Colyseus prepends its own /matchmake listener and removes the Express app
  // from the HTTP server, so an Express route middleware never sees those
  // requests. This gate runs first and only counts matchmake paths.
  const gate = express();
  gate.disable("x-powered-by");
  gate.set("trust proxy", options.trustProxyHops);

  const limiter = rateLimit({
    windowMs: options.windowMs ?? MATCHMAKE_RATE_LIMIT_WINDOW_MS,
    limit: options.max ?? MATCHMAKE_RATE_LIMIT_MAX,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => rateLimitClientKey(req, options.trustProxyHops),
    skip: (req) => !isMatchmakePath(req.path),
    handler: (req, res) => {
      const originHeader = req.headers.origin;
      const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
      res.status(429);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      for (const [key, value] of Object.entries(buildCorsHeaders(origin, options.isAllowedOrigin))) {
        res.setHeader(key, value);
      }
      res.end(JSON.stringify({ ok: false, error: "rate_limited" }));
    },
  });
  gate.use(limiter);

  const listeners = server.listeners("request") as Array<(req: IncomingMessage, res: ServerResponse) => void>;
  server.removeAllListeners("request");
  // Express runs as `fn(req, res, next)` here. Its published call signature omits `next`.
  const handle = gate as unknown as (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
  server.on("request", (req, res) => {
    const pathname = (req.url ?? "/").split("?")[0];
    handle(req, res, () => {
      if (isMatchmakePath(pathname)) remapCloudflareReservedStatus(res);
      for (const listener of listeners) {
        listener.call(server, req, res);
      }
    });
  });
}

/**
 * Colyseus uses its matchmaking ErrorCode (520-524) as the HTTP status. Cloudflare,
 * in front of Render, reserves 520-527 and replaces those responses with its own
 * error page (no CORS headers), so browsers only see "Failed to fetch". Keep the
 * Colyseus code in the JSON body and send a 4xx that Cloudflare passes through.
 */
const MATCHMAKE_STATUS_REMAP: Record<number, number> = { 520: 404, 521: 404, 522: 410, 523: 400, 524: 410 };
function remapCloudflareReservedStatus(res: ServerResponse): void {
  const writeHead = res.writeHead;
  res.writeHead = function (this: ServerResponse, statusCode: number, ...rest: unknown[]) {
    return (writeHead as (...a: unknown[]) => ServerResponse).call(this, MATCHMAKE_STATUS_REMAP[statusCode] ?? statusCode, ...rest);
  } as typeof res.writeHead;
}
