import { NextRequest, NextResponse } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import type { Redis } from "@upstash/redis";
import { createRateLimitRedis } from "@/lib/server/rate-limit-redis";
import { trustedNetworkIdentifier } from "@/lib/server/rate-limit-identity";
import { recordSecuritySignal, type SecurityTelemetryCategory } from "@/lib/server/security-telemetry";

type RateLimitRequest = { headers: Pick<Headers, "get">; nextUrl: { pathname: string } };

interface RateLimitOptions {
    /** Max requests allowed in the window */
    limit: number;
    /** Window duration in milliseconds */
    windowMs: number;
    /** Optional extra key namespace (e.g. user id, action name) */
    key?: string;
    /** Optional explicit identifier override for the rate-limit bucket */
    identifier?: string;
    /** Explicit cross-route scope, for shared abuse buckets only. */
    scope?: string;
}

interface RateLimitResult {
    success: boolean;
    /** Milliseconds until the client can retry (only set when success=false) */
    retryAfterMs?: number;
}

export class RateLimitBackendUnavailableError extends Error {
    constructor(message: string, cause?: unknown) {
        super(message);
        this.name = "RateLimitBackendUnavailableError";
        if (cause) {
            this.cause = cause;
        }
    }
}

interface BestEffortRateLimitOptions extends RateLimitOptions {
    routeLabel: string;
}

interface StrictPublicRateLimitOptions extends RateLimitOptions {
    routeLabel: string;
}

interface StrictRateLimitResult extends RateLimitResult {
    unavailable?: boolean;
}

const RATE_LIMIT_UNAVAILABLE_RETRY_AFTER_MS = 60_000;

function getRateLimitKey(req: RateLimitRequest, options: RateLimitOptions): string {
    // Keep a single bounded bucket if a trusted network address is unavailable.
    const identity = options.identifier ?? trustedNetworkIdentifier(req) ?? "anonymous";
    return `${options.scope ?? req.nextUrl.pathname}::${options.key ?? "global"}::${identity}`;
}

// Module-level fallback store
const store = new Map<string, number[]>();

function fallbackRateLimit(rateKey: string, options: RateLimitOptions): RateLimitResult {
    const { limit, windowMs } = options;
    const now = Date.now();
    const windowStart = now - windowMs;

    const timestamps = (store.get(rateKey) ?? []).filter((t) => t > windowStart);

    if (timestamps.length >= limit) {
        const retryAfterMs = timestamps[0] + windowMs - now;
        return { success: false, retryAfterMs };
    }

    timestamps.push(now);
    store.set(rateKey, timestamps);

    if (store.size > 10_000) {
        for (const [k, ts] of store.entries()) {
            if (ts.every((t) => t <= windowStart)) {
                store.delete(k);
            }
        }
    }

    return { success: true };
}

// Lazy load redis to avoid cold start issues
let redis: Redis | null = null;
const ratelimits = new Map<string, Ratelimit>(); // Cache for different limiters

function hasUpstashConfig() {
    return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

function isProductionEnvironment() {
    return process.env.NODE_ENV === "production";
}

/**
 * Enterprise rate limiter using Upstash Redis.
 * Uses an in-memory sliding window only in non-production environments.
 */
export async function rateLimit(req: RateLimitRequest, options: RateLimitOptions): Promise<RateLimitResult> {
    const { limit, windowMs } = options;
    const rateKey = getRateLimitKey(req, options);

    if (!hasUpstashConfig()) {
        if (isProductionEnvironment()) {
            throw new RateLimitBackendUnavailableError(
                "Upstash Redis must be configured for rate-limited routes in production."
            );
        }

        return fallbackRateLimit(rateKey, options);
    }

    try {
        if (!redis) {
            redis = createRateLimitRedis({
                url: process.env.UPSTASH_REDIS_REST_URL!,
                token: process.env.UPSTASH_REDIS_REST_TOKEN!,
            });
        }

        const bucketKey = `${limit}:${windowMs}`;
        let limiter = ratelimits.get(bucketKey);

        if (!limiter) {
            limiter = new Ratelimit({
                redis,
                limiter: Ratelimit.slidingWindow(limit, `${windowMs} ms`),
                analytics: true,
                prefix: "netflux-ratelimit",
            });
            ratelimits.set(bucketKey, limiter);
        }

        const { success, reset, reason } = await limiter.limit(rateKey);
        // Upstash returns success=true on its default timeout. This is not admission.
        if (reason === "timeout") {
            throw new RateLimitBackendUnavailableError("Shared rate limiter timed out.");
        }

        if (!success) {
            return {
                success,
                retryAfterMs: Math.max(0, reset - Date.now()),
            };
        }

        return { success: true };
    } catch (e) {
        if (isProductionEnvironment()) {
            throw new RateLimitBackendUnavailableError(
                "Upstash Redis is unavailable for a rate-limited route in production.",
                e
            );
        }

        console.warn("Failed to use Upstash rate limiter, falling back to in-memory", e);
        return fallbackRateLimit(rateKey, options);
    }
}

export async function bestEffortRateLimit(
    req: NextRequest,
    options: BestEffortRateLimitOptions
): Promise<RateLimitResult> {
    const { routeLabel, ...rateLimitOptions } = options;

    try {
        return await rateLimit(req, rateLimitOptions);
    } catch (error) {
        if (error instanceof RateLimitBackendUnavailableError) {
            console.warn(`Rate limiting unavailable for ${routeLabel}; allowing request`, error);
            return { success: true };
        }

        throw error;
    }
}

export async function strictPublicRateLimit(
    req: RateLimitRequest,
    options: StrictPublicRateLimitOptions
): Promise<StrictRateLimitResult> {
    const { routeLabel, ...rateLimitOptions } = options;

    try {
        return await rateLimit(req, rateLimitOptions);
    } catch (error) {
        if (error instanceof RateLimitBackendUnavailableError) {
            console.error(`Rate limiting unavailable for ${routeLabel}; blocking expensive public route`, error);
            return {
                success: false,
                retryAfterMs: RATE_LIMIT_UNAVAILABLE_RETRY_AFTER_MS,
                unavailable: true,
            };
        }

        throw error;
    }
}

export function rateLimitFailureResponse(
    result: StrictRateLimitResult | RateLimitResult,
    message = "Too many requests. Please wait and try again."
) {
    const retryAfterSeconds = String(Math.max(1, Math.ceil((result.retryAfterMs ?? 60_000) / 1000)));

    if ("unavailable" in result && result.unavailable) {
        return NextResponse.json(
            {
                error: {
                    code: "RATE_LIMIT_UNAVAILABLE",
                    message: "Service temporarily unavailable.",
                },
            },
            {
                status: 503,
                headers: { "Retry-After": retryAfterSeconds },
            }
        );
    }

    return NextResponse.json(
        { error: { code: "RATE_LIMITED", message } },
        {
            status: 429,
            headers: { "Retry-After": retryAfterSeconds },
        }
    );
}

export function rateLimitFailureResponseWithTelemetry(params: {
    request: NextRequest;
    requestId?: string;
    result: StrictRateLimitResult | RateLimitResult;
    route: string;
    category: SecurityTelemetryCategory;
    userId?: string;
    authState?: "anonymous" | "authenticated" | "unknown";
    message?: string;
}) {
    const isUnavailable = "unavailable" in params.result && params.result.unavailable;

    recordSecuritySignal({
        signal: isUnavailable
            ? "rate_limit_unavailable"
            : params.category === "ai"
                ? "ai_rate_limit_exhausted"
                : "rate_limit_exhausted",
        category: params.category,
        route: params.route,
        request: params.request,
        requestId: params.requestId,
        userId: params.userId,
        authState: params.authState,
        reason: isUnavailable ? "rate_limit_unavailable" : "rate_limit_exhausted",
        retryAfterMs: params.result.retryAfterMs ?? 60_000,
    });

    return rateLimitFailureResponse(params.result, params.message);
}
