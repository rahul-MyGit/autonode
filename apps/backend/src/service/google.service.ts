import { OAuth2Client } from "google-auth-library";
import { CustomError } from "@n8n/auth";
import { prisma } from "@n8n/db";
import { credentialService } from "./credential.service";
import { authService } from "./auth.service";

function client() {
    const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI } = process.env;
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REDIRECT_URI) {
        throw new CustomError(400, "Google login is not configured");
    }
    return new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI);
}

export function googleUrl(state: string, link: boolean) {
    const scope = ["openid", "email", "profile"];
    if (link) scope.push("https://www.googleapis.com/auth/gmail.readonly");
    return client().generateAuthUrl({
        state, scope, access_type: link ? "offline" : "online",
        prompt: link ? "consent" : "select_account"
    });
}

export async function googleAccount(code: string, userId?: number) {
    const google = client();
    const { tokens } = await google.getToken(code);
    const ticket = await google.verifyIdToken({ idToken: tokens.id_token!, audience: process.env.GOOGLE_CLIENT_ID });
    const profile = ticket.getPayload();
    if (!profile?.email_verified || !profile.email) throw new CustomError(401, "Verify your Google email");

    const email = profile.email;
    if (userId) {
        await credentialService.save(userId, {
            name: email, application: "Gmail", data: { refreshToken: tokens.refresh_token }
        });
        return;
    }
    const user = await prisma.user.upsert({
        where: { email }, create: { email, name: profile.name }, update: {}
    });
    return authService.createSession(user);
}
