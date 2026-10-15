import axios from 'axios';

// The baseUrl uses relative /api which Vite proxies to http://localhost:5000 in dev
const API_URL = import.meta.env.VITE_API_URL || '/api';

export const apiClient = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('family_health_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token invalid or expired
      localStorage.removeItem('family_health_token');
      localStorage.removeItem('family_health_user');
      if (window.location.pathname !== '/login') {
        // can trigger event or state change
      }
    }
    return Promise.reject(error);
  }
);
