import { fork, type ChildProcess } from "node:child_process";
import http from "node:http";
import type { IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createMatchmakeLimiter,
  installMatchmakeRateLimit,
  isMatchmakePath,
  MATCHMAKE_RATE_LIMIT_MAX,
  requestClientIp,
  resolveTrustProxyHops,
} from "../server/src/matchmakeRateLimit";

/** draft-7 uses `limit`/`remaining`/`reset`; draft-8 uses `r`/`t` on one RateLimit header. */
function expectStandardRateLimitHeaders(headers: IncomingHttpHeaders): void {
  const raw = headers.ratelimit;
  const value = Array.isArray(raw) ? raw.join(", ") : raw ?? "";
  const draft7 = /limit=\d+/.test(value) && /remaining=\d+/.test(value) && /reset=\d+/.test(value);
  const draft8 = /(?:^|[;\s])r=\d+/.test(value) && /(?:^|[;\s])t=\d+/.test(value);
  expect(draft7 || draft8, `RateLimit header ${JSON.stringify(value)}`).toBe(true);
  expect(headers["ratelimit-policy"]).toBeTruthy();
  expect(headers["x-ratelimit-limit"]).toBeUndefined();
}

describe("isMatchmakePath", () => {
  it("matches the matchmake prefix only", () => {
    expect(isMatchmakePath("/matchmake")).toBe(true);
    expect(isMatchmakePath("/matchmake/joinOrCreate/orbital_lobby")).toBe(true);
    expect(isMatchmakePath("/health")).toBe(false);
    expect(isMatchmakePath("/matchmake-extra")).toBe(false);
  });
});

describe("resolveTrustProxyHops", () => {
  it("defaults to one hop in production and the socket in development", () => {
    expect(resolveTrustProxyHops(undefined, true)).toBe(1);
    expect(resolveTrustProxyHops("  ", false)).toBe(0);
    expect(resolveTrustProxyHops("2", false)).toBe(2);
  });

  it("rejects a hop count that is not a non-negative integer", () => {
    expect(() => resolveTrustProxyHops("-1", true)).toThrow(/TRUST_PROXY_HOPS/);
    expect(() => resolveTrustProxyHops("1.5", true)).toThrow(/TRUST_PROXY_HOPS/);
  });
});

describe("requestClientIp", () => {
  it("walks X-Forwarded-For by the configured hop count", () => {
    const req = {
      headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.8" },
      socket: { remoteAddress: "127.0.0.1" },
    } as http.IncomingMessage;
    expect(requestClientIp(req, 0)).toBe("127.0.0.1");
    expect(requestClientIp(req, 1)).toBe("10.0.0.8");
    expect(requestClientIp(req, 2)).toBe("1.2.3.4");
    expect(requestClientIp(req, 4)).toBe("1.2.3.4");
  });
});

describe("createMatchmakeLimiter", () => {
  it("drops IP buckets once every hit is outside the window", () => {
    const limiter = createMatchmakeLimiter(5, 1000);
    expect(limiter.allow("1.1.1.1", 0)).toBe(true);
    expect(limiter.allow("2.2.2.2", 500)).toBe(true);
    expect(limiter.size).toBe(2);

    expect(limiter.allow("3.3.3.3", 1000)).toBe(true);
    expect(limiter.size).toBe(2);

    expect(limiter.allow("4.4.4.4", 1500)).toBe(true);
    expect(limiter.size).toBe(2);
  });
});

describe("installMatchmakeRateLimit", () => {
  it("caps /matchmake per IP and leaves other routes alone", async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("ok");
    });
    installMatchmakeRateLimit(server, {
      trustProxyHops: 0,
      isAllowedOrigin: () => true,
      max: 2,
      windowMs: 60_000,
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const port = (server.address() as AddressInfo).port;

    const hit = (path: string) => new Promise<{ status: number; headers: IncomingHttpHeaders }>((resolve, reject) => {
      const req = http.get({ hostname: "127.0.0.1", port, path }, (res) => {
        res.resume();
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers }));
      });
      req.on("error", reject);
    });

    try {
      expect((await hit("/health")).status).toBe(200);
      expect((await hit("/matchmake/joinOrCreate/orbital_lobby")).status).toBe(200);
      expect((await hit("/matchmake/create/orbital_browser_lobby")).status).toBe(200);
      const limited = await hit("/matchmake/join/orbital_lobby");
      expect(limited.status).toBe(429);
      expectStandardRateLimitHeaders(limited.headers);
      expect((await hit("/health")).status).toBe(200);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });
});

describe("Colyseus /matchmake rate limit", () => {
  it("returns 429 and standard RateLimit headers for GET and POST once one IP is over the limit", async () => {
    const child: ChildProcess = fork(fileURLToPath(new URL("./fixtures/matchmakeRateChild.cjs", import.meta.url)), [], {
      execArgv: [],
      silent: true,
      env: {
        ...process.env,
        NODE_ENV: "production",
        PORT: "0",
        CLIENT_ORIGIN: "https://orbital-breach.vercel.app",
        TRUST_PROXY_HOPS: "",
        ...(process.platform === "linux" ? { LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH } : {}),
      },
    });
    child.stdout?.resume();
    child.stderr?.resume();
    const port = await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(new Error("server startup timed out")); }, 15000);
      const onMessage = (message: { ready?: number }) => { if (message.ready) { cleanup(); resolve(message.ready); } };
      const onExit = (code: number | null) => { cleanup(); reject(new Error(`server exited ${code} before ready`)); };
      const cleanup = () => { clearTimeout(timer); child.off("message", onMessage); child.off("exit", onExit); };
      child.on("message", onMessage);
      child.once("exit", onExit);
    });

    const hit = (method: "GET" | "POST", path: string, forwardedFor: string) => new Promise<{ status: number; headers: IncomingHttpHeaders }>((resolve, reject) => {
      const req = http.request({
        hostname: "127.0.0.1",
        port,
        path,
        method,
        headers: { "x-forwarded-for": forwardedFor, "content-type": "application/json" },
      }, (res) => {
        res.resume();
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers }));
      });
      req.on("error", reject);
      req.end(method === "POST" ? "{}" : undefined);
    });

    try {
      const client = "203.0.113.9";
      const gets = [];
      for (let i = 0; i < MATCHMAKE_RATE_LIMIT_MAX + 1; i++) gets.push(await hit("GET", "/matchmake", client));
      const posts = [];
      for (let i = 0; i < MATCHMAKE_RATE_LIMIT_MAX + 1; i++) posts.push(await hit("POST", "/matchmake/join/DoesNotExistQA", client));

      const limitedGet = gets.find((response) => response.status === 429);
      const limitedPost = posts.find((response) => response.status === 429);
      expect(limitedGet, "GET /matchmake over the limit").toBeTruthy();
      expect(limitedPost, "POST /matchmake/join/:id over the limit").toBeTruthy();
      expectStandardRateLimitHeaders(limitedGet!.headers);
      expectStandardRateLimitHeaders(limitedPost!.headers);

      const otherClient = await hit("POST", "/matchmake/join/DoesNotExistQA", "203.0.113.10");
      expect(otherClient.status).not.toBe(429);
      expect((await hit("GET", "/health", client)).status).toBe(200);
    } finally {
      child.kill();
    }
  }, 20_000);
});
