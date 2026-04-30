import axios from "axios";

const API_URL = process.env.REACT_APP_BACKEND_URL;

const client = axios.create({
  baseURL: `${API_URL}/api`,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

function formatApiError(detail) {
  if (!detail) return "Something went wrong. Please try again.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail.map((e) => (e && typeof e.msg === "string" ? e.msg : JSON.stringify(e))).join(" ");
  if (detail && typeof detail.msg === "string") return detail.msg;
  return String(detail);
}

// Track whether a token refresh is already in progress to prevent concurrent refresh loops.
let isRefreshing = false;
let refreshQueue = [];

function processRefreshQueue(error, token = null) {
  refreshQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(token);
  });
  refreshQueue = [];
}

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;

    // Only attempt refresh on 401 errors that haven't already been retried
    if (
      error.response?.status === 401 &&
      !original._retry &&
      window.location.pathname !== "/login"
    ) {
      // If a refresh is already running, queue this request
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          refreshQueue.push({ resolve, reject });
        }).then(() => client(original));
      }

      original._retry = true;
      isRefreshing = true;

      try {
        // Try to get a new access token using the refresh token cookie
        await axios.post(`${API_URL}/api/auth/refresh`, {}, { withCredentials: true });
        processRefreshQueue(null);
        isRefreshing = false;
        // Retry the original request with the new token
        return client(original);
      } catch (refreshError) {
        // Refresh also failed — session is fully expired, send to login
        processRefreshQueue(refreshError);
        isRefreshing = false;
        window.location.href = "/login";
        return Promise.reject(refreshError);
      }
    }

    const msg = formatApiError(error.response?.data?.detail);
    error.userMessage = msg;
    return Promise.reject(error);
  }
);

export default client;
export { formatApiError };
