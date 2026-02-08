const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

async function request(method: string, path: string, body?: any) {
  const url = `${BACKEND_URL}/api${path}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  } catch (e: any) {
    return { ok: false, status: 0, data: { detail: e.message || 'Network error' } };
  }
}

export const apiGet = (path: string) => request('GET', path);
export const apiPost = (path: string, body?: any) => request('POST', path, body);
