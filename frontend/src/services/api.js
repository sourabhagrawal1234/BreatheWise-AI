import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('bw_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const code = err.response?.data?.error?.code;
    if (code === 'ACCOUNT_DISABLED' && window.location.pathname !== '/account-disabled') {
      localStorage.removeItem('bw_token');
      window.location.assign('/account-disabled');
    } else if (code === 'MAINTENANCE_MODE' && window.location.pathname !== '/maintenance') {
      window.location.assign('/maintenance');
    } else if (
      status === 401 &&
      ['SESSION_REVOKED', 'INVALID_TOKEN'].includes(code) &&
      localStorage.getItem('bw_token')
    ) {
      localStorage.removeItem('bw_token');
      if (
        window.location.pathname.startsWith('/dashboard') ||
        window.location.pathname.startsWith('/staff') ||
        window.location.pathname.startsWith('/admin')
      ) {
        window.location.assign('/login');
      }
    }
    return Promise.reject(err);
  }
);

export function getApiErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const details = err?.response?.data?.error?.details;
  if (Array.isArray(details) && details.length > 0) {
    return details.map((d) => d.message).filter(Boolean).join('; ');
  }
  return (
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}
