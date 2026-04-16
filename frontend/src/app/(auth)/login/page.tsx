import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<{ callbackUrl?: string }>;
};

/** Legacy URL: sign-in lives at `/` per PRD Phase 2. */
export default async function LoginRedirectPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = new URLSearchParams();
  if (sp.callbackUrl) {
    q.set("callbackUrl", sp.callbackUrl);
  }
  const suffix = q.toString() ? `?${q.toString()}` : "";
  redirect(`/${suffix}`);
}
