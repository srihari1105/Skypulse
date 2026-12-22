const environment = import.meta.env;

export function apiBase(configured, hostname) {
  if (configured?.trim()) return configured.trim().replace(/\/+$/, "").replace(/\/api$/, "");
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname) ? "http://127.0.0.1:8000" : "";
}

export function apiUrl(path) {
  const configured = environment?.VITE_API_URL || environment?.VITE_API_BASE_URL;
  return `${apiBase(configured, globalThis.location?.hostname)}/api/${path}`;
}

export function requestError(error) {
  if (error.name === "TimeoutError") return "The planner did not respond in time. Check backend connectivity and retry.";
  if (error instanceof TypeError) return "Could not reach the backend. Check its URL and connectivity, then retry.";
  return error.message;
}
