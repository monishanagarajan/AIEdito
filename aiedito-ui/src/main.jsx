import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/design-tokens.css';
import App from './App.jsx';
import { API_BASE_URL } from './config/api';

// Remove any legacy localStorage JWT tokens so HTTP-only cookies act as the sole credential store
try {
  localStorage.removeItem("aieditoToken");
} catch {
  // ignore storage errors
}

// Automatically attach HTTP-only session credentials & CSRF header to backend API requests
const originalFetch = window.fetch.bind(window);
window.fetch = (input, init = {}) => {
  const url = typeof input === "string" ? input : input?.url || "";
  if (url.startsWith(`${API_BASE_URL}/api`)) {
    const nextInit = { ...init, credentials: "include" };
    const headers = new Headers(init.headers || (typeof input !== "string" ? input.headers : undefined) || {});

    // Strip placeholder empty Bearer headers so backend reads the HTTP-only session cookie
    const auth = headers.get("Authorization");
    if (auth && (auth === "Bearer " || auth === "Bearer null" || auth === "Bearer undefined")) {
      headers.delete("Authorization");
    }

    const method = (nextInit.method || "GET").toUpperCase();
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
      const match = document.cookie.match(/(?:^|;\s*)aieditoCsrf=([^;]+)/);
      if (match && !headers.has("X-CSRF-Token")) {
        headers.set("X-CSRF-Token", decodeURIComponent(match[1]));
      }
    }

    nextInit.headers = headers;
    return originalFetch(input, nextInit);
  }
  return originalFetch(input, init);
};

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
