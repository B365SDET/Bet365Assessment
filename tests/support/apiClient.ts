import { test, APIRequestContext, APIResponse } from "@playwright/test";
import { checkSchemaDrift } from "./schemaDrift";

/** Large bodies (e.g. the full product catalogue) are truncated in the evidence to keep reports small. */
const MAX_EVIDENCE_CHARS = 4000;

/**
 * Personal-data fields masked inside `user` objects in evidence: reports get shared, and data on a
 * shared site may belong to real people. Scoped to `user` so e.g. product names stay readable.
 */
const SENSITIVE_USER_KEYS = new Set([
    "name", "first_name", "last_name", "company", "address1", "address2",
    "city", "state", "zipcode", "birth_day", "birth_month", "birth_year",
]);

function redact(value: unknown, inUser = false): unknown {
    if (Array.isArray(value)) return value.map(v => redact(v, inUser));
    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.entries(value).map(([k, v]) => [
                k,
                inUser && SENSITIVE_USER_KEYS.has(k) ? "***" : redact(v, inUser || k === "user"),
            ]),
        );
    }
    return value;
}

function formatBody(raw: string): string {
    let text: string;
    try {
        text = JSON.stringify(redact(JSON.parse(raw)), null, 2);
    } catch {
        text = raw;
    }
    return text.length > MAX_EVIDENCE_CHARS
        ? `${text.slice(0, MAX_EVIDENCE_CHARS)}\n... [truncated: ${text.length} chars total]`
        : text;
}

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export interface ApiRequestOptions {
    params?: Record<string, string>;
    form?: Record<string, string>;
    /**
     * Retry transient failures (HTTP 5xx / 429 / network errors) with exponential backoff.
     * Default: on for GET/PUT/DELETE (idempotent), off for POST unless `idempotent: true`.
     */
    idempotent?: boolean;
    retries?: number;
    /** Name of a schema baseline in tests/api/schemas to check the JSON body against for drift. */
    schema?: string;
}

const DEFAULT_RETRIES = 2;
const BASE_DELAY_MS = Number(process.env.API_RETRY_BASE_MS ?? 500);
const isTransient = (status: number) => status >= 500 || status === 429;

interface Attempt { attempt: number; status?: number; error?: string; durationMs: number }

/**
 * API client used by every API test:
 *  - resilience: retries transient failures (5xx, 429, connection errors) with exponential backoff, but
 *    only for idempotent requests, and every retry is recorded (evidence + `api-retry` annotation), so
 *    an unstable environment is visible in the report instead of silently absorbed;
 *  - schema drift: optional comparison of the response body with a committed baseline (see schemaDrift.ts);
 *  - evidence: attaches the request/response exchange (PII-masked, truncated) whether the test passes or fails.
 * A non-transient response (e.g. 404, 405) is returned on the first attempt for the test to assert on.
 */
export async function apiRequest(
    request: APIRequestContext,
    method: HttpMethod,
    url: string,
    options: ApiRequestOptions = {},
): Promise<APIResponse> {
    const retryable = options.idempotent ?? method !== "POST";
    const maxRetries = retryable ? options.retries ?? DEFAULT_RETRIES : 0;
    const attempts: Attempt[] = [];
    let response: APIResponse | undefined;

    for (let attempt = 1; ; attempt++) {
        const started = Date.now();
        try {
            response = await request.fetch(url, { method, params: options.params, form: options.form });
            attempts.push({ attempt, status: response.status(), durationMs: Date.now() - started });
            if (!isTransient(response.status()) || attempt > maxRetries) break;
        } catch (error) {
            attempts.push({ attempt, error: (error as Error).message.split("\n")[0], durationMs: Date.now() - started });
            if (attempt > maxRetries) {
                await recordRetries(method, url, attempts, false);
                throw error;
            }
        }
        await new Promise(r => setTimeout(r, BASE_DELAY_MS * 2 ** (attempt - 1)));
    }

    const finalResponse = response!;
    await recordRetries(method, url, attempts, !isTransient(finalResponse.status()));

    const raw = await finalResponse.text();
    const evidence = {
        request: { method, url: finalResponse.url(), ...(options.form ? { form: options.form } : {}) },
        ...(attempts.length > 1 ? { attempts } : {}),
        response: {
            status: finalResponse.status(),
            contentType: finalResponse.headers()["content-type"],
            body: formatBody(raw),
        },
    };
    await test.info().attach(`API exchange: ${method} ${new URL(finalResponse.url()).pathname}`, {
        contentType: "application/json",
        body: JSON.stringify(evidence, null, 2),
    });

    if (options.schema && finalResponse.ok()) {
        let body: unknown;
        try { body = JSON.parse(raw); } catch { body = undefined; }
        if (body !== undefined) await checkSchemaDrift(options.schema, body);
    }
    return finalResponse;
}

async function recordRetries(method: string, url: string, attempts: Attempt[], recovered: boolean) {
    if (attempts.length < 2) return;
    const trail = attempts.map(a => a.status ?? `error (${a.error})`).join(" → ");
    test.info().annotations.push({
        type: "api-retry",
        description: `${method} ${new URL(url).pathname}: ${attempts.length} attempts [${trail}]${recovered ? " - recovered" : " - still failing"}`,
    });
}

export function apiGet(request: APIRequestContext, url: string, params?: Record<string, string>, options: Omit<ApiRequestOptions, "params"> = {}) {
    return apiRequest(request, "GET", url, { ...options, params });
}
