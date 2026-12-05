import { test, APIRequestContext, APIResponse } from "@playwright/test";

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

/**
 * Sends a request and attaches the request/response exchange to the running test as evidence
 * (shown in the dashboard and the Playwright HTML report), whether the test passes or fails.
 */
export async function apiRequest(
    request: APIRequestContext,
    method: HttpMethod,
    url: string,
    options: { params?: Record<string, string>; form?: Record<string, string> } = {},
): Promise<APIResponse> {
    const response = await request.fetch(url, { method, params: options.params, form: options.form });
    const evidence = {
        request: { method, url: response.url(), ...(options.form ? { form: options.form } : {}) },
        response: {
            status: response.status(),
            contentType: response.headers()["content-type"],
            body: formatBody(await response.text()),
        },
    };
    await test.info().attach(`API exchange: ${method} ${new URL(response.url()).pathname}`, {
        contentType: "application/json",
        body: JSON.stringify(evidence, null, 2),
    });
    return response;
}

export function apiGet(request: APIRequestContext, url: string, params?: Record<string, string>) {
    return apiRequest(request, "GET", url, { params });
}
