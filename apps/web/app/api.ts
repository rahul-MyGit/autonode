export const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3003";

export async function api<T>(path: string, method = "GET", data?: unknown): Promise<T> {
    const response = await fetch(base + "/api/v1" + path, {
        credentials: "include", method,
        headers: data ? { "Content-Type": "application/json" } : {},
        body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Request failed");
    return result.data;
}

export type User = { name: string; email: string; createdAt: string };
export type Credential = { id: string; application: string; name: string };
export type Summary = { id: number; name: string; active: boolean; updatedAt: string };
