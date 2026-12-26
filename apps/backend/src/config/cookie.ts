import CONFIG from "@n8n/config";
import ms, { type StringValue } from "ms";

export function generateCookieOptions() {
    return {
      httpOnly: true,
      secure: CONFIG.NODE_ENV === "production",
      sameSite: "lax" as const,
      maxAge: ms(CONFIG.AUTH_SECRET.REFRESH_TOKEN_EXPIRY as StringValue),
    };
  }