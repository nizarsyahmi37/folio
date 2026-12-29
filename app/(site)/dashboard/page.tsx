import Link from "next/link";
import { Suspense } from "react";
import { FolioLogo } from "@/components/folio-logo";
import { Button } from "@/components/ui/button";
import { getAuthProvider, getViewer } from "@/lib/auth";
import { siteConfig } from "@/lib/site-config";

export const metadata = {
  title: "Workspace",
  description: "Manage your Folio workspace",
};

const code = "rounded bg-muted px-1.5 py-0.5 font-mono text-sm";

/** Who is signed in; read per request, so it streams in after the page. */
async function Account() {
  const provider = getAuthProvider()!;
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <div className="mt-6 space-y-4">
        <p className="leading-relaxed text-muted-foreground">You are not signed in.</p>
        <Button nativeButton={false} render={<a href={provider.signInHref("/dashboard")} />}>
          Sign in
        </Button>
      </div>
    );
  }
  const signOut = provider.signOutHref?.();
  return (
    <div className="mt-6 space-y-4">
      <p className="leading-relaxed text-foreground">
        Signed in as <span className="font-medium">{viewer.name ?? viewer.email ?? viewer.id}</span>
        {viewer.roles.length ? (
          <span className="text-muted-foreground"> ({viewer.roles.join(", ")})</span>
        ) : null}
        .
      </p>
      {signOut ? (
        <Button variant="outline" nativeButton={false} render={<a href={signOut} />}>
          Sign out
        </Button>
      ) : null}
    </div>
  );
}

export default function DashboardPage() {
  const provider = getAuthProvider();
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16"
    >
      <FolioLogo className="text-xl" />
      <h1 className="mt-8 font-serif text-3xl font-medium tracking-tight text-foreground">
        Workspace
      </h1>
      {provider ? (
        <>
          <p className="mt-4 leading-relaxed text-muted-foreground">
            Pages with <code className={code}>access</code> set are shown to the readers allowed to see them.
            Sign-in: {provider.name}.
          </p>
          <Suspense fallback={<p className="mt-6 text-muted-foreground">Checking who you are…</p>}>
            <Account />
          </Suspense>
        </>
      ) : (
        <p className="mt-4 leading-relaxed text-muted-foreground">
          Sign-in is off, so every page of {siteConfig.name} is public. Set an auth provider in{" "}
          <code className={code}>lib/auth/config.ts</code> to keep pages for signed-in readers or roles.
        </p>
      )}
      <div className="mt-10 flex flex-wrap gap-3">
        <Button nativeButton={false} render={<Link href="/docs" />}>
          Open docs
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href="/docs/site/access-control" />}>
          Access control
        </Button>
      </div>
    </main>
  );
}
