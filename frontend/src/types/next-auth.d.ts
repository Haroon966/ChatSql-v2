import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    accessToken?: string;
    role?: "admin" | "viewer";
  }

  interface Session {
    accessToken?: string;
    user: DefaultSession["user"] & {
      id: string;
      role: "admin" | "viewer";
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    role?: "admin" | "viewer";
  }
}
