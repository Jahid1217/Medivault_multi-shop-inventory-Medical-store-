// ============================================================
// API Client — Centralized HTTP Layer
// ============================================================
// All API communication from the frontend goes through this module.
// It handles:
//   - JWT token injection (from localStorage) into Authorization headers
//   - Automatic redirect to /login on 401 (session expired)
//   - Consistent error handling (extracts error.message from JSON responses)
//   - Type-safe request/response via generics
//
// Usage:
//   const medicines = await api.get<Medicine[]>('/medicines');
//   const result = await api.post<CheckoutResult>('/sales/checkout', cartData);
// ============================================================

/** Base URL for API requests — configurable via VITE_API_URL env var */
export const API_BASE = import.meta.env.VITE_API_URL || '/api';

/** Retrieves the JWT token from localStorage */
export function getToken(): string | null {
  return localStorage.getItem('medivault_token');
}

/**
 * Core request function — handles fetch, auth headers, 401 redirect, and error parsing.
 * @param endpoint - API path (e.g., "/medicines", "/sales/checkout")
 * @param options  - Standard fetch RequestInit options
 * @returns Parsed JSON response typed as T
 */
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.method === 'GET' ? { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } : {}),
    ...(options.headers as Record<string, string> || {}),
  };

  // Attach JWT token if available
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
    cache: options.method === 'GET' ? 'no-store' : options.cache,
  });

  const data = await response.json();

  // Auto-logout on 401: clear token and redirect to login
  if (response.status === 401) {
    localStorage.removeItem('medivault_token');
    window.location.href = '/login';
    throw new Error('Session expired. Please login again.');
  }

  // Throw with the server's error message if the response is not OK
  if (!response.ok) {
    if (response.status === 403 && data.code === 'PASSWORD_CHANGE_REQUIRED') {
      window.location.href = '/change-password-required';
    }
    const error = new Error(data.error || `Request failed with status ${response.status}`) as Error & {
      status?: number;
      retryAfterSeconds?: number;
    };
    error.status = response.status;
    error.retryAfterSeconds = data.retryAfterSeconds;
    throw error;
  }

  return data as T;
}

/**
 * Typed API methods — convenience wrappers around the request function.
 * All methods return a Promise typed with the expected response shape.
 */
export const api = {
  get: <T>(endpoint: string) => request<T>(endpoint, { method: 'GET' }),

  post: <T>(endpoint: string, body?: any) =>
    request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    }),

  put: <T>(endpoint: string, body?: any) =>
    request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    }),

  del: <T>(endpoint: string) => request<T>(endpoint, { method: 'DELETE' }),
};

// --------------------------------------------------------------
// Token Management
// --------------------------------------------------------------

/** Stores the JWT token in localStorage (called after login/register) */
export function setToken(token: string) {
  localStorage.setItem('medivault_token', token);
}

/** Removes the JWT token (called on logout) */
export function clearToken() {
  localStorage.removeItem('medivault_token');
}

/** Checks if a JWT token exists in localStorage */
export function hasToken(): boolean {
  return !!localStorage.getItem('medivault_token');
}
