// Auth options
import AzureADProvider from "next-auth/providers/azure-ad";
import { JWT } from "next-auth/jwt";

const scopes = [
  "openid",
  "profile",
  "email",
  "offline_access",
  "Mail.Read",
  "User.Read",
].join(" ");

async function refreshAccessToken(token) {
  try {
    const url = `https://login.microsoftonline.com/${process.env.AZURE_AD_TENANT_ID}/oauth2/v2.0/token`;
    const body = new URLSearchParams({
      client_id: process.env.AZURE_AD_CLIENT_ID,
      client_secret: process.env.AZURE_AD_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: token.refresh_token,
    });
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error_description || "Refresh failed");

    return {
      ...token,
      access_token: data.access_token,
      expires_at: Math.floor(Date.now() / 1000) + data.expires_in - 60,
      refresh_token: data.refresh_token ?? token.refresh_token,
    };
  } catch (e) {
    console.error("Token refresh error:", e.message);
    return { ...token, error: "RefreshAccessTokenError" };
  }
}

export const authOptions = {
  providers: [
    AzureADProvider({
      clientId: process.env.AZURE_AD_CLIENT_ID,
      clientSecret: process.env.AZURE_AD_CLIENT_SECRET,
      tenantId: process.env.AZURE_AD_TENANT_ID,
      authorization: {
        params: { scope: scopes },
      },
    }),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account?.access_token) {
        token.access_token = account.access_token;
        token.refresh_token = account.refresh_token;
        token.expires_at =
          Math.floor(Date.now() / 1000) + (account.expires_in ?? 3600) - 60;
      }
      // Refresh if expired or near expiry
      if (token.expires_at && Date.now() / 1000 > token.expires_at) {
        token = await refreshAccessToken(token);
      }
      if (profile?.tid) token.tenantId = profile.tid; // sometimes present
      return token;
    },
    async session({ session, token }) {
      session.accessToken = token.access_token;
      session.error = token.error;
      session.user.email = session.user.email || token.email;
      session.tenantId = token.tenantId;
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
};
