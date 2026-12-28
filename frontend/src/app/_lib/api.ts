import axios from "axios";

export const api = axios.create({ baseURL: "/api", withCredentials: true, timeout: 10000 });


let accessToken: string | null = null;

export function saveSession(token: string) {
  accessToken = token;
}

export function clearSession() {
  accessToken = null;
  if (typeof window !== "undefined") localStorage.removeItem(BRANCH_KEY);
}

// The owner's chosen branch, sent with every request. Missing = all branches.
// The backend only trusts it for the owner; everyone else is locked to their own branch.
export const BRANCH_KEY = "branchId";

let refreshInProgress: Promise<string> | null = null;

async function getNewAccessToken() {
  const res = await api.post("/auth/refresh");
  accessToken = res.data.accessToken;
  return res.data.accessToken as string;
}

function refreshOnce() {
  if (!refreshInProgress) {
    refreshInProgress = getNewAccessToken().finally(() => {
      refreshInProgress = null; 
    });
  }
  return refreshInProgress;
}


api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  const branchId = typeof window !== "undefined" ? localStorage.getItem(BRANCH_KEY) : null;
  if (branchId) config.headers["X-Branch-Id"] = branchId;
  return config;
});


const NO_RETRY = ["/auth/login", "/auth/refresh"];

api.interceptors.response.use(
  (response) => response, 
  async (error) => {
    const request = error.config;
    const tokenExpired = error.response?.status === 401;
    const skip = NO_RETRY.includes(request.url);
    const alreadyRetried = request._retry === true;
    if (!tokenExpired || skip || alreadyRetried) {
      return Promise.reject(error); 
    }
    request._retry = true;
    try {
      const newToken = await refreshOnce();
      request.headers.Authorization = `Bearer ${newToken}`;
      return api(request); 
    } catch (refreshError) {
      clearSession();
      // Blocked or access expired: tell them why on the login page (e.g. "Your account has been blocked…").
      const reason = axios.isAxiosError(refreshError) && refreshError.response?.status === 403 ? refreshError.response.data?.message : null;
      if (reason) sessionStorage.setItem("authNotice", reason);
      window.location.href = "/login";
      return Promise.reject(error);
    }
  },
);
export function errorMessage(err: unknown) {
  if (axios.isAxiosError(err)) {
    if (!err.response) return "Can't reach the server"; // no answer at all (server down, network)
    return err.response.data?.message ?? `Request failed (${err.response.status})`; // e.g. 404 for a missing route
  }
  return "Something went wrong";
}
