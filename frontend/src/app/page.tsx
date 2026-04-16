import { Suspense } from "react";
import { redirect } from "next/navigation";

import { LoginForm } from "@/app/(auth)/login/LoginForm";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { auth } from "@/auth";

export default async function HomePage() {
  const session = await auth();
  if (session?.user) {
    redirect("/chat");
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface-1 px-4 py-10">
          <div className="mx-auto w-full max-w-md">
            <LoadingSkeleton className="h-64 w-full" aria-hidden />
          </div>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
