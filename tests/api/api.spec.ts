import { test, expect } from '@playwright/test';
import type { ApiResponse, ProductsResponse } from './models/api.models';

const API_ENDPOINTS = {
  products: '/api/productsList',
  brands: '/api/brandsList',
  userByEmail: '/api/getUserDetailByEmail',
} as const;

// 1.1 FIXED
test('GET productsList returns all required categories', async ({ request }) => {
  const expectedCategories = [
    'Tops',
    'Tshirts',
    'Dress',
    'Tops & Shirts',
    'Jeans',
    'Saree',
  ];

  const response = await request.get(API_ENDPOINTS.products);
  expect(response.status()).toBe(200);

  const body: ProductsResponse = await response.json();
  expect(body.responseCode).toBe(200);
  expect(Array.isArray(body.products)).toBe(true);

  const actualCategories = body.products.map(product => product.category.category);

  expect(actualCategories, 'All required product categories should be present')
    .toEqual(expect.arrayContaining(expectedCategories));
});

// 1.2 FIXED
interface EndpointTestCase {
  endpoint: string;
  params?: Record<string, string>;
}

const testCases: EndpointTestCase[] = [
  { endpoint: API_ENDPOINTS.products },
  { endpoint: API_ENDPOINTS.brands },
  {
    endpoint: API_ENDPOINTS.userByEmail,
    params: { email: 'test@test.com' },
  },
];

for (const { endpoint, params } of testCases) {
  test.describe(`API response status validation for GET ${endpoint}`, () => {
    test('HTTP status and responseCode are both 200', async ({ request }) => {
      const response = await request.get(endpoint, { params });
      expect(response.status()).toBe(200);

      const body: ApiResponse = await response.json();
      expect(body.responseCode).toBe(200);
    });
  });
}
