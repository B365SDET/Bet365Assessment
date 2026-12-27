import { test, expect } from "@playwright/test";

// This could be swapped out for different testing environments
const baseURL = "https://automationexercise.com";

test("Status Code 200", async ({request}) => {
    const response = await request.get("https://automationexercise.com/api/productsList");

    const { responseCode, products } = await response.json();
    const sareeIds = [ 39, 40, 41];

    expect(responseCode).toBe(200);
    expect(products.length).toEqual(34);
    
    // The intent of this test does not appear to be to check every product--only
    // the products having category "Saree".
    for (let p of products) {
        const category = p.category;
        if (sareeIds.includes(p.id)) {
            expect(category.category).toBe("Saree");
        } else {
            expect(category.category).not.toBe("Saree");
        }
    }
})

// 1.2 FIXME
test("GET productsList succeeds", async ({ request }) => {

    const productsListResponse = await request.get(`${baseURL}/api/productsList`);
    const productsListResponseCode = (await productsListResponse.json()).responseCode;

    expect(productsListResponseCode).toBe(200);
});

test("GET brandsList succeeds", async ({ request }) => {
    const brandsListResponse = await request.get(`${baseURL}/api/brandsList`);
    const brandsListResponseCode = (await brandsListResponse.json()).responseCode;

    expect(brandsListResponseCode).toEqual(200);
});


test("GET getUserDetailByEmailResponse succeeds", async ({ request }) => {
    const getUserDetailByEmailResponse = await request.get(`${baseURL}/api/getUserDetailByEmail?email=test@test.com`);
    const getUserDetailByEmailResponseCode = (await getUserDetailByEmailResponse.json()).responseCode;

    expect(getUserDetailByEmailResponseCode).toEqual(200);
});