import { api } from './index';

const getFreshProductData = (endpoint) => api.get(endpoint, { cache: 'no-store' });

export const productsApi = {
  getAll: (params = {}) => {
    const query = new URLSearchParams();
    if (params.page) query.set('page', params.page);
    if (params.limit) query.set('limit', params.limit);
    if (params.search) query.set('search', params.search);
    if (params.categoryId) query.set('categoryId', params.categoryId);
    if (params.minPrice) query.set('minPrice', params.minPrice);
    if (params.maxPrice) query.set('maxPrice', params.maxPrice);
    if (params.sortBy) query.set('sortBy', params.sortBy);
    if (params.sortOrder) query.set('sortOrder', params.sortOrder);
    if (params.isFeatured !== undefined) query.set('isFeatured', params.isFeatured);
    if (params.status) query.set('status', params.status);
    const qs = query.toString();
    return getFreshProductData(`/products${qs ? `?${qs}` : ''}`);
  },
  getById: (id) => getFreshProductData(`/products/${id}`),
  getBySlug: (slug) => getFreshProductData(`/products/slug/${slug}`),
  search: (params = {}) => {
    const query = new URLSearchParams();
    if (params.q) query.set('search', params.q);
    if (params.page) query.set('page', params.page);
    if (params.limit) query.set('limit', params.limit);
    const qs = query.toString();
    return getFreshProductData(`/products${qs ? `?${qs}` : ''}`);
  },
  getFacets: (params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    const qs = query.toString();
    return getFreshProductData(`/products/facets${qs ? `?${qs}` : ''}`);
  },
  create: (formData) => api.upload('/products', formData),
  update: (id, formData) => api.uploadPut(`/products/${id}`, formData),
  delete: (id) => api.delete(`/products/${id}`),
};
