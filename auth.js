// auth.js (project root)
// Auth.js v5 configuration for Azure AD (Entra ID) with tenant-specific endpoints.

import NextAuth from "next-auth";
import AzureAD from "next-auth/providers/azure-ad";

const TENANT = process.env.AZURE_AD_TENANT_ID; // GUID (Directory/Tenant ID)
const scopes = [
  "openid",
  "profile",
  "email",
  "offline_access",
  "Mail.Read",
  "User.Read",
].join(" ");

// Refresh the Microsoft Graph access token using the refresh token
async function refreshAccessToken(token) {
  try {
    const url = `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/token`;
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

    if (!res.ok) {
      throw new Error(data.error_description || data.error || "Refresh failed");
    }

    return {
      ...token,
      access_token: data.access_token,
      expires_at: Math.floor(Date.now() / 1000) + data.expires_in - 60, // 60s skew
      refresh_token: data.refresh_token ?? token.refresh_token,
    };
  } catch (e) {
    console.error("Token refresh error:", e.message);
    return { ...token, error: "RefreshAccessTokenError" };
  }
}

export const authConfig = {
  // IMPORTANT for v5 middleware + handlers
  secret: process.env.AUTH_SECRET, // also set NEXTAUTH_SECRET with the same value

  providers: [
    AzureAD({
      clientId: process.env.AZURE_AD_CLIENT_ID,
      clientSecret: process.env.AZURE_AD_CLIENT_SECRET,

      // Force tenant-specific endpoints (avoid /common and AADSTS50194)
      tenantId: TENANT,
      issuer: `https://login.microsoftonline.com/${TENANT}/v2.0`,
      authorization: {
        url: `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/authorize`,
        params: { scope: scopes },
      },
      token: {
        url: `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/token`,
      },
    }),
  ],

  session: { strategy: "jwt" },
  pages: { signIn: "/login" },

  callbacks: {
    // Persist/refresh tokens
    async jwt({ token, account, profile }) {
      // First login
      if (account?.access_token) {
        token.access_token = account.access_token;
        token.refresh_token = account.refresh_token;
        token.expires_at =
          Math.floor(Date.now() / 1000) + (account.expires_in ?? 3600) - 60;
      }

      // Refresh if expired
      if (token.expires_at && Date.now() / 1000 > token.expires_at) {
        token = await refreshAccessToken(token);
      }

      if (profile?.tid) token.tenantId = profile.tid; // sometimes present
      return token;
    },

    // Expose the access token on the session
    async session({ session, token }) {
      session.accessToken = token.access_token;
      session.error = token.error;
      session.tenantId = token.tenantId;
      // ensure email present
      if (!session.user?.email && token.email) {
        session.user.email = token.email;
      }
      return session;
    },

    // Middleware auth gate (used by `export { auth as middleware }` with a matcher)
    authorized({ auth, request }) {
      if (auth) return true; // session exists

      // Only block protected areas; your middleware matcher should target them
      const { pathname } = request.nextUrl;
      if (pathname.startsWith("/dashboard")) return false;

      // allow everything else
      return true;
    },
  },
};

// Expose helpers for routes, middleware, and server usage
export const { auth, handlers, signIn, signOut } = NextAuth(authConfig);
