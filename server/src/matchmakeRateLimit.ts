import type { IncomingMessage, ServerResponse } from "node:http";
import type { Server as HttpServer } from "node:http";
import type { Server as HttpsServer } from "node:https";
import express from "express";
import rateLimit from "express-rate-limit";
import { buildCorsHeaders } from "./cors";
import { createSlidingWindowLimiter } from "./slidingWindow";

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
 * Closest address first: the TCP peer, then X-Forwarded-For from the right.
 * `trustProxyHops` is how many of those proxies to skip.
 */
export function requestClientIp(req: IncomingMessage, trustProxyHops: number): string {
  const socketAddr = req.socket?.remoteAddress ?? "unknown";
  if (trustProxyHops <= 0) return socketAddr;

  const forwarded = req.headers["x-forwarded-for"];
  const raw = Array.isArray(forwarded) ? forwarded.join(",") : forwarded;
  const headerHops = raw ? raw.split(",").map((part) => part.trim()).filter(Boolean) : [];
  if (headerHops.length === 0) return socketAddr;

  const chain = [socketAddr, ...headerHops.reverse()];
  const index = Math.min(trustProxyHops, chain.length - 1);
  return chain[index] ?? socketAddr;
}

export interface MatchmakeLimiter {
  allow(ip: string, now: number): boolean;
  readonly size: number;
}

/** Per-IP window. Each check drops buckets whose hits have all expired. */
export function createMatchmakeLimiter(limit: number, windowMs: number): MatchmakeLimiter {
  const buckets = createSlidingWindowLimiter(limit, windowMs);
  return {
    allow(ip, now) {
      buckets.prune(now);
      return buckets.allow(ip, now);
    },
    get size() {
      return buckets.size;
    },
  };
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
