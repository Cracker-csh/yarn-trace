import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

/**
 * Resolve the YarnTrace API base URL.
 *
 * Local development:
 *   http://localhost:4000/api/v1
 *
 * Production:
 *   NEXT_PUBLIC_API_URL
 *
 * Browser fallback:
 *   same-origin /api/v1
 */
export const getApiBaseUrl = (): string => {
  const rawEnv = process.env.NEXT_PUBLIC_API_URL?.trim();

  // Browser/client-side execution
  if (typeof window !== "undefined") {
    const hostname = window.location.hostname;

    const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1";

    // Local development
    if (isLocalhost) {
      return "http://localhost:4000/api/v1";
    }

    // Explicit public API URL
    if (rawEnv && rawEnv.startsWith("http") && !rawEnv.includes("trycloudflare.com")) {
      return rawEnv.replace(/\/+$/, "");
    }

    // Same-origin reverse-proxy fallback
    return `${window.location.origin}/api/v1`;
  }

  // Server-side rendering
  if (rawEnv && !rawEnv.includes(",") && !rawEnv.includes("trycloudflare.com")) {
    return rawEnv.replace(/\/+$/, "");
  }

  return "http://localhost:4000/api/v1";
};

export const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

let refreshPromise: Promise<string | null> | null = null;

const isTokenExpiringSoon = (token: string, bufferMs = 60_000): boolean => {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64));
    if (!payload?.exp) return false;
    return payload.exp * 1000 - Date.now() <= bufferMs;
  } catch {
    return false;
  }
};

const clearSessionAndRedirect = () => {
  if (typeof window === "undefined") return;
  localStorage.removeItem("yarntrace_access_token");
  localStorage.removeItem("yarntrace_refresh_token");
  localStorage.removeItem("yarntrace_user");
  document.cookie =
    "yarntrace_access_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";

  if (!window.location.pathname.startsWith("/login")) {
    window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
  }
};

const performTokenRefresh = async (): Promise<string | null> => {
  if (typeof window === "undefined") return null;
  if (refreshPromise) return refreshPromise;

  const refreshToken = localStorage.getItem("yarntrace_refresh_token");
  if (!refreshToken) {
    clearSessionAndRedirect();
    return null;
  }

  refreshPromise = (async () => {
    const currentBaseUrl = getApiBaseUrl();
    const response = await axios.post(`${currentBaseUrl}/auth/refresh`, {
      refreshToken,
    });

    const {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      user,
    } = response.data.data;

    localStorage.setItem("yarntrace_access_token", newAccessToken);
    localStorage.setItem("yarntrace_refresh_token", newRefreshToken);
    document.cookie = `yarntrace_access_token=${encodeURIComponent(newAccessToken)}; path=/; max-age=604800; SameSite=Lax`;

    if (user) {
      localStorage.setItem("yarntrace_user", JSON.stringify(user));
    }

    return newAccessToken as string;
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
};

/**
 * Request interceptor
 *
 * Dynamically resolves the API URL, proactively refreshes expiring tokens,
 * and attaches the current access token when available.
 */
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    config.baseURL = getApiBaseUrl();

    if (typeof window !== "undefined") {
      let token = localStorage.getItem("yarntrace_access_token");
      const isAuthEndpoint =
        config.url?.includes("/auth/login") ||
        config.url?.includes("/auth/refresh") ||
        config.url?.includes("/auth/register");

      if (token && !isAuthEndpoint && isTokenExpiringSoon(token)) {
        try {
          const refreshed = await performTokenRefresh();
          if (refreshed) token = refreshed;
        } catch {
          // Allow normal 401 response flow to handle invalid refresh tokens
        }
      }

      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Response interceptor
 *
 * Automatically refreshes the access token when
 * the backend returns HTTP 401.
 */
apiClient.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & {
          _retry?: boolean;
        })
      | undefined;

    // Not a 401 or request already retried
    if (
      !error.response ||
      error.response.status !== 401 ||
      !originalRequest ||
      originalRequest._retry
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    if (typeof window === "undefined") {
      return Promise.reject(error);
    }

    try {
      const newAccessToken = await performTokenRefresh();
      if (!newAccessToken) {
        return Promise.reject(error);
      }

      if (originalRequest.headers) {
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      }

      return apiClient(originalRequest);
    } catch (refreshError) {
      clearSessionAndRedirect();
      return Promise.reject(refreshError);
    }
  }
);
