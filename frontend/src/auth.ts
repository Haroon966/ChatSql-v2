import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { getApiBaseUrl } from "@/lib/constants";

/** Auth.js may pass form fields as strings or (rarely) string[] — normalize for login. */
function coerceCredential(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    const first = value.find((v) => v != null && String(v).length > 0);
    return first == null ? "" : String(first);
  }
  return String(value);
}

/** Auth.js accepts AUTH_SECRET; NextAuth historically used NEXTAUTH_SECRET. */
function resolveAuthSecret(): string | undefined {
  const fromEnv =
    process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (process.env.NODE_ENV === "development") {
    const g = globalThis as { __chatsqlAuthSecretWarned?: boolean };
    if (!g.__chatsqlAuthSecretWarned && typeof console !== "undefined" && console.warn) {
      g.__chatsqlAuthSecretWarned = true;
      console.warn(
        "[auth] AUTH_SECRET / NEXTAUTH_SECRET not set — using a local dev default. " +
          "Create frontend/.env.local from .env.example and set AUTH_SECRET (32+ random characters).",
      );
    }
    return "local-dev-only-nextauth-secret-do-not-use-in-production-32chars";
  }
  return undefined;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  secret: resolveAuthSecret(),
  trustHost: true,
  pages: {
    signIn: "/",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = coerceCredential(credentials?.email).trim();
        const password = coerceCredential(credentials?.password);
        if (!email || !password) {
          console.error("[auth] Missing email or password after normalize", {
            keys: credentials && typeof credentials === "object" ? Object.keys(credentials) : [],
          });
          return null;
        }

        let res: Response;
        try {
          res = await fetch(`${getApiBaseUrl()}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
          });
        } catch (e) {
          console.error(
            "[auth] /auth/login fetch failed (network or DNS):",
            e instanceof Error ? e.message : e,
          );
          return null;
        }

        if (!res.ok) {
          let detail = "";
          try {
            const err = (await res.json()) as {
              code?: string;
              error?: string;
              detail?: { code?: string; error?: string } | string;
            };
            if (typeof err.code === "string") detail = err.code;
            else if (typeof err.error === "string") detail = err.error;
            else if (err.detail && typeof err.detail === "object" && "code" in err.detail) {
              detail = String((err.detail as { code?: string }).code ?? "");
            }
          } catch {
            /* ignore */
          }
          console.error(
            `[auth] FastAPI /auth/login rejected sign-in: HTTP ${res.status}${detail ? ` (${detail})` : ""}`,
          );
          return null;
        }

        let data: {
          access_token: string;
          user: { id: string; email: string; name: string; role: "admin" | "viewer" };
        };
        try {
          data = (await res.json()) as typeof data;
        } catch (e) {
          console.error("[auth] /auth/login OK but invalid JSON:", e instanceof Error ? e.message : e);
          return null;
        }

        if (!data?.access_token || !data?.user?.id) {
          console.error("[auth] /auth/login response missing access_token or user.id");
          return null;
        }

        return {
          id: data.user.id,
          email: data.user.email,
          name: data.user.name,
          role: data.user.role,
          accessToken: data.access_token,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as {
          accessToken?: string;
          role?: "admin" | "viewer";
          name?: string | null;
          email?: string | null;
        };
        token.accessToken = u.accessToken;
        token.role = u.role;
        if (u.name) token.name = u.name;
        if (u.email) token.email = u.email;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.accessToken) {
        session.accessToken = token.accessToken as string;
      }
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.role = (token.role as "admin" | "viewer") ?? "viewer";
        if (token.name) session.user.name = token.name as string;
        if (token.email) session.user.email = token.email as string;
      }
      return session;
    },
  },
});
