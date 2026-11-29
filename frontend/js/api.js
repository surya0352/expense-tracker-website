const API_BASE = window.KHATA_API_BASE || "";
const TOKEN_KEY = "khata_token";

export const auth = {
  get token() { return localStorage.getItem(TOKEN_KEY); },
  set(t) { localStorage.setItem(TOKEN_KEY, t); },
  clear() { localStorage.removeItem(TOKEN_KEY); },
};

export const qs = (params) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== "" && v != null) p.set(k, v); });
  return p.toString();
};

async function request(path, { method = "GET", body, raw = false, signal } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  const res = await fetch(API_BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  const isAuthAttempt = path === "/api/auth/login" || path === "/api/auth/register";
  if (res.status === 401 && auth.token && !isAuthAttempt) {
    window.dispatchEvent(new Event("khata:logout"));
    throw new Error("Your session has expired. Please log in again.");
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const j = await res.json();
      if (typeof j.detail === "string") msg = j.detail;
      else if (Array.isArray(j.detail)) {
        msg = j.detail.map((d) => `${(d.loc || []).slice(1).join(".")}: ${d.msg}`).join("; ");
      }
    } catch { /* keep default message */ }
    throw new Error(msg);
  }
  if (raw) return res;
  return res.status === 204 ? null : res.json();
}

export const api = {
  get: (p, opts) => request(p, opts),
  post: (p, b, opts) => request(p, { method: "POST", body: b, ...opts }),
  put: (p, b, opts) => request(p, { method: "PUT", body: b, ...opts }),
  del: (p, opts) => request(p, { method: "DELETE", ...opts }),
  raw: (p, opts) => request(p, { raw: true, ...opts }),
};
