/**
 * JWT Authentication Helpers for DS Aqua CRM
 * Validates token expiration, safely clears stale credentials,
 * and redirects to login when the backend becomes unreachable.
 */
import axios from "axios";

const PUBLIC_AUTH_PATHS = ["/login", "/register", "/forgot-password"];
const PUBLIC_AUTH_API_PATHS = [
  "/auth/dj-rest-auth/login/",
  "/auth/dj-rest-auth/registration/",
  "/auth/password-reset/",
  "/lead/public-metrics/",
];

let rawFetchRef = null;
let guardInstalled = false;
let inFlightVerifyPromise = null;
let lastVerifiedAt = 0;

export function isPublicAuthPath(pathname = "") {
  return (
    PUBLIC_AUTH_PATHS.includes(pathname) ||
    pathname.startsWith("/password-reset-confirm/")
  );
}

export function clearAuthSession() {
  const hadAuth = !!(
    localStorage.getItem("access") ||
    localStorage.getItem("access_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("refresh") ||
    localStorage.getItem("crm_user_info")
  );
  localStorage.removeItem("access");
  localStorage.removeItem("access_token");
  localStorage.removeItem("token");
  localStorage.removeItem("refresh");
  localStorage.removeItem("crm_user_info");

  lastVerifiedAt = 0;

  if (hadAuth && typeof window !== "undefined") {
    window.dispatchEvent(new Event("authChange"));
  }
}

export function getValidAccessToken() {
  const token = localStorage.getItem("access") || localStorage.getItem("token");
  if (!token) return null;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) {
      clearAuthSession();
      return null;
    }

    // Safely decode Base64Url payload with unicode support
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const payload = JSON.parse(jsonPayload);

    // Check expiration (exp is in seconds)
    if (payload && payload.exp && Date.now() >= payload.exp * 1000) {
      clearAuthSession();
      return null;
    }

    return token;
  } catch {
    clearAuthSession();
    return null;
  }
}

export function isUserLoggedIn() {
  return !!getValidAccessToken();
}

export async function verifyBackendSession(baseApi, { force = false } = {}) {
  if (typeof window === "undefined") return false;
  if (isPublicAuthPath(window.location.pathname)) return false;

  const token = getValidAccessToken();
  if (!token) return false;

  const now = Date.now();
  if (!force && now - lastVerifiedAt < 3000) {
    return true;
  }

  if (inFlightVerifyPromise) {
    return inFlightVerifyPromise;
  }

  const fetchImpl = rawFetchRef || window.fetch.bind(window);
  inFlightVerifyPromise = (async () => {
    const attemptVerify = async () => {
      const res = await fetchImpl(`${baseApi}/auth/me/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        return { ok: false, confirmed401: true };
      }
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        return { ok: false, confirmed401: false };
      }
      return { ok: true, confirmed401: false };
    };

    try {
      let result = await attemptVerify().catch((err) => {
        if (err?.name === "AbortError") throw err;
        return { ok: false, confirmed401: false };
      });

      if (result.confirmed401) {
        clearAuthSession();
        return false;
      }

      if (!result.ok) {
        // Retry once after a short delay so a transient 502/504 worker restart doesn't log users out
        await new Promise((r) => setTimeout(r, 600));
        result = await attemptVerify().catch((err) => {
          if (err?.name === "AbortError") throw err;
          return { ok: false, confirmed401: false };
        });
        if (!result.ok) {
          clearAuthSession();
          return false;
        }
      }

      lastVerifiedAt = Date.now();
      return true;
    } catch {
      return true;
    } finally {
      inFlightVerifyPromise = null;
    }
  })();

  return inFlightVerifyPromise;
}

export function installBackendAuthGuard(baseApi) {
  if (typeof window === "undefined" || guardInstalled) return;
  guardInstalled = true;

  rawFetchRef = window.fetch.bind(window);
  const originalFetch = rawFetchRef;

  const isPublicApiCall = (url) =>
    PUBLIC_AUTH_API_PATHS.some((path) => url.includes(path));

  const handleBackendFailure = (url, status = null) => {
    if (!url || !url.startsWith(baseApi)) return;
    if (isPublicAuthPath(window.location.pathname) || isPublicApiCall(url)) return;
    if (!getValidAccessToken()) return;

    const isSessionEndpoint =
      url.includes("/auth/me/") || url.includes("/auth/dj-rest-auth/user/");

    if (isSessionEndpoint && status === 401) {
      clearAuthSession();
      return;
    }

    if (
      status === 401 ||
      status === null ||
      status === 502 ||
      status === 503 ||
      status === 504
    ) {
      verifyBackendSession(baseApi, { force: true });
    }
  };

  window.fetch = async function guardedFetch(input, init) {
    const url = typeof input === "string" ? input : input?.url || "";
    try {
      const res = await originalFetch(input, init);
      if (
        res.status === 401 ||
        res.status === 502 ||
        res.status === 503 ||
        res.status === 504
      ) {
        handleBackendFailure(url, res.status);
      }
      return res;
    } catch (err) {
      if (err?.name !== "AbortError") {
        handleBackendFailure(url, null);
      }
      throw err;
    }
  };

  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      if (!axios.isCancel(error) && error?.code !== "ERR_CANCELED") {
        const reqUrl = error?.config?.url || "";
        const fullUrl = reqUrl.startsWith("http")
          ? reqUrl
          : `${error?.config?.baseURL || ""}${reqUrl}`;
        const status = error?.response?.status ?? null;
        handleBackendFailure(fullUrl, status);
      }
      return Promise.reject(error);
    }
  );
}

export default {
  getValidAccessToken,
  clearAuthSession,
  isUserLoggedIn,
  isPublicAuthPath,
  verifyBackendSession,
  installBackendAuthGuard,
};

