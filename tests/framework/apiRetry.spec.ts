import { test, expect } from "@playwright/test";
import * as http from "http";
import type { AddressInfo } from "net";
import { apiRequest } from "../support/apiClient";
import { meta } from "../support/testMeta";

/** Framework self-tests for API retry, against a local HTTP server that scripts its responses. */
const fw = (id: string, expected: string, testData: string) => meta({
    id, requirement: null, scope: "additional", relatedTo: "Test framework: API retry",
    module: "Framework › API client", layer: "framework", categories: ["functional", "error-handling"],
    priority: "High", preconditions: "Local HTTP server on 127.0.0.1 (no external network)", testData, expected,
});

async function scriptedServer(statuses: number[]) {
    let calls = 0;
    const server = http.createServer((_req, res) => {
        const status = statuses[Math.min(calls++, statuses.length - 1)];
        res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ status }));
    });
    await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/thing`;
    return { url, calls: () => calls, close: () => new Promise(r => server.close(r)) };
}

test("transient 503 is retried and recovery is recorded", fw("TC-FW-10",
    "GET returns 200 on the 3rd attempt; an api-retry annotation records 503 → 503 → 200", "Server: 503, 503, 200"),
async ({ request }) => {
    const server = await scriptedServer([503, 503, 200]);
    try {
        const response = await apiRequest(request, "GET", server.url);
        expect(response.status()).toBe(200);
        expect(server.calls()).toBe(3);
        const retry = test.info().annotations.find(a => a.type === "api-retry");
        expect(retry?.description).toContain("503 → 503 → 200");
        expect(retry?.description).toContain("recovered");
        test.info().annotations.splice(test.info().annotations.indexOf(retry!), 1); // expected here; not an env issue
    } finally {
        await server.close();
    }
});

test("non-idempotent POST is not retried", fw("TC-FW-11",
    "POST gets the 503 back after exactly 1 request (no duplicate side effects)", "Server: 503, 200"),
async ({ request }) => {
    const server = await scriptedServer([503, 200]);
    try {
        const response = await apiRequest(request, "POST", server.url);
        expect(response.status()).toBe(503);
        expect(server.calls()).toBe(1);
    } finally {
        await server.close();
    }
});

test("client errors are not retried", fw("TC-FW-12",
    "A 405 is returned on the first attempt for the test to assert on", "Server: 405"),
async ({ request }) => {
    const server = await scriptedServer([405, 200]);
    try {
        expect((await apiRequest(request, "GET", server.url)).status()).toBe(405);
        expect(server.calls()).toBe(1);
    } finally {
        await server.close();
    }
});
