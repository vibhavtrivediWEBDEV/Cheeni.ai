export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080"
).replace(/\/$/, "");

export type Plan = {
  key: string;
  name: string;
  price: number;
  currency: string;
  durationDays: number;
  quota: number;
  description: string;
};

export type Payment = {
  status: "pending" | "paid" | "trial" | "failed";
  planKey: string;
  amount: number;
  currency: string;
  provider: string;
  paidAt: string | null;
  receiptId: string;
};

export type Account = {
  id: string;
  email: string;
  name: string;
  plan: string;
  apiKey: string | null;
  payment?: Payment;
  messagesUsed: number;
  quota: number;
  isAuthenticated?: boolean;
};

export type AuthResponse = {
  success: boolean;
  token: string;
  apiKey: string;
  user: Account;
};

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export type ProfileContext = {
  resume: {
    data: { [key: string]: JsonValue };
    source: string;
    syncedAt: string | null;
  } | null;
  jobDescription: {
    text: string;
    syncedAt: string | null;
  } | null;
  atsDraft: {
    data: { [key: string]: JsonValue };
    jobDescription: string;
    updatedAt: string | null;
  } | null;
  updatedAt: string | null;
};

const TOKEN_KEY = "smartyai_access_token";
const TUNNEL_HEADERS = { "X-Tunnel-Skip-Anti-Phishing-Page": "true" };

export function getAccessToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function saveAccessToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearAccessToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...TUNNEL_HEADERS,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error(`Cannot reach the SmartyAI service at ${API_BASE_URL}. Check that the backend is running and the API URL is correct.`);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (payload as { error?: { message?: string }; message?: string }).error?.message || (payload as { message?: string }).message || "Request failed";
    throw new Error(message);
  }
  return payload as T;
}

export async function getPlans(): Promise<Plan[]> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/plans`, {
      headers: TUNNEL_HEADERS,
      next: { revalidate: 300 },
    });
    if (!response.ok) return [];
    const payload = (await response.json()) as { plans?: Plan[] };
    return Array.isArray(payload.plans) ? payload.plans : [];
  } catch {
    return [];
  }
}