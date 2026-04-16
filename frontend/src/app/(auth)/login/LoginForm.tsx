"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AppLogo } from "@/components/AppLogo";
import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const LoginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

type LoginValues = z.infer<typeof LoginSchema>;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCallback = searchParams.get("callbackUrl");
  const callbackUrl =
    rawCallback &&
    rawCallback.startsWith("/") &&
    !rawCallback.startsWith("//") &&
    !rawCallback.includes("://")
      ? rawCallback
      : ROUTES.chat;

  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<LoginValues>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginValues) {
    setFormError(null);
    const res = await signIn("credentials", {
      email: values.email,
      password: values.password,
      redirect: false,
    });

    if (res?.error) {
      setFormError("Invalid email or password.");
      return;
    }

    router.push(callbackUrl.startsWith("/") ? callbackUrl : ROUTES.chat);
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-surface-0 px-4 py-10">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-surface-1 p-6 shadow-[var(--shadow)]">
        <div className="mb-6">
          <AppLogo variant="login" priority />
          <p className="mt-3 font-mono text-xs text-text-secondary">NL → SQL Engine</p>
          <h1 className="sr-only">ChatSQL — sign in</h1>
          <p className="text-body text-text-secondary mt-3">Sign in to query your database in plain English.</p>
        </div>

        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <div>
            <label className="text-small font-medium text-text-primary" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              aria-invalid={!!form.formState.errors.email}
              className={cn(
                "mt-1 w-full rounded-lg border bg-surface-0 px-3 py-2 text-body text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2",
                form.formState.errors.email ? "border-error" : "border-border",
              )}
              {...form.register("email")}
            />
            {form.formState.errors.email?.message ? (
              <p className="text-small text-error mt-1">{form.formState.errors.email.message}</p>
            ) : null}
          </div>

          <div>
            <label className="text-small font-medium text-text-primary" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!form.formState.errors.password}
              className={cn(
                "mt-1 w-full rounded-lg border bg-surface-0 px-3 py-2 text-body text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2",
                form.formState.errors.password ? "border-error" : "border-border",
              )}
              {...form.register("password")}
            />
            {form.formState.errors.password?.message ? (
              <p className="text-small text-error mt-1">{form.formState.errors.password.message}</p>
            ) : null}
          </div>

          {formError ? (
            <p className="text-small text-error" role="alert">
              {formError}
            </p>
          ) : null}

          <button
            type="submit"
            className="w-full rounded-[10px] bg-brand-500 px-4 py-2.5 text-small font-semibold text-white shadow-[0_2px_12px_rgba(240,78,35,0.25)] transition hover:bg-brand-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-60"
            disabled={form.formState.isSubmitting}
          >
            {form.formState.isSubmitting ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="text-micro text-muted mt-6">
          Default dev user (after `docker compose up`):{" "}
          <span className="text-text-secondary">admin@chatsql.local</span> /{" "}
          <span className="text-text-secondary">password</span>
        </p>
      </div>
    </div>
  );
}
