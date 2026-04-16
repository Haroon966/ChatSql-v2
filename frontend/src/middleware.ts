import { auth } from "@/auth";

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const isAuthed = !!req.auth;

  if (pathname === "/login") {
    const url = req.nextUrl.clone();
    if (isAuthed) {
      url.pathname = "/chat";
      url.search = "";
      return Response.redirect(url);
    }
    url.pathname = "/";
    return Response.redirect(url);
  }

  const isProtected =
    pathname.startsWith("/chat") || pathname.startsWith("/schema") || pathname.startsWith("/reports");

  if (!isAuthed && isProtected) {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    url.searchParams.set("callbackUrl", pathname);
    return Response.redirect(url);
  }

  if (isAuthed && pathname === "/") {
    const url = req.nextUrl.clone();
    url.pathname = "/chat";
    url.search = "";
    return Response.redirect(url);
  }

  return undefined;
});

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
