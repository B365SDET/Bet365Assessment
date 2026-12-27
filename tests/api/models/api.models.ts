export interface ApiResponse {
  responseCode: number;
}

export interface Product {
  id: number;
  name: string;
  price: string;
  brand: string;
  category: {
    usertype: {
      usertype: string;
    };
    category: string;
  };
}

export interface ProductsResponse extends ApiResponse {
  products: Product[];
}
