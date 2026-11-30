import axios from 'axios';

const TOKEN_KEY = 'propertyhub.accessToken';
export const API_URL = import.meta.env.VITE_API_URL || '/api';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
};

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshPromise = null;

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_URL}/auth/refresh`, {}, { withCredentials: true })
      .then((res) => {
        const token = res.data?.data?.accessToken;
        if (token) setToken(token);
        return token;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const url = original?.url || '';
    const isAuthCall = /\/auth\/(login|register|refresh|forgot-password|verify-reset-otp|reset-password|verify-email)/.test(url);

    if (status === 401 && original && !original._retry && !isAuthCall && getToken()) {
      original._retry = true;
      try {
        const token = await refreshAccessToken();
        if (token) {
          original.headers = { ...original.headers, Authorization: `Bearer ${token}` };
          return api(original);
        }
      } catch {
        /* fall through to logout */
      }
      setToken(null);
      window.dispatchEvent(new CustomEvent('propertyhub:logout'));
    }

    const data = error.response?.data;
    const message =
      data?.message ||
      (error.code === 'ERR_NETWORK' ? 'Cannot reach the server. Make sure the API is running.' : error.message) ||
      'Something went wrong';
    const normalized = new Error(message);
    normalized.status = status;
    normalized.code = data?.code || error.code;
    normalized.order = data?.order || error.order;
    normalized.details = data?.details;
    normalized.data = data;
    return Promise.reject(normalized);
  }
);

export const getErrorMessage = (err) => {
  if (!err) return 'Something went wrong';
  if (err.details?.length) return err.details[0].message || err.message;
  return err.message || 'Something went wrong';
};

export const getFieldErrors = (err) => {
  const map = {};
  (err?.details || []).forEach((d) => {
    if (d.field) map[d.field] = d.message;
  });
  return map;
};

export async function downloadFile(path, fallbackName = 'document.pdf') {
  const res = await api.get(path, { responseType: 'blob' });
  const blob = new Blob([res.data], { type: res.headers['content-type'] || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const disposition = res.headers['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  a.download = match?.[1] || fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function uploadFiles(files, { folder = 'properties' } = {}) {
  const form = new FormData();
  Array.from(files).forEach((f) => form.append('images', f));
  if (folder) form.append('folder', folder);
  const res = await api.post('/uploads/images', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.data;
}

export default api;
