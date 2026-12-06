import { expect, type APIRequestContext } from "@playwright/test";

export async function expectResponseCode200(request: APIRequestContext, url: string) {
    const response = await request.get(url);
    const { responseCode } = await response.json();

    expect(responseCode).toBe(200);
}
