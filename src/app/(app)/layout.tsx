import { Suspense } from "react";
import { logout } from "../login/actions";
import { Sidebar } from "./sidebar";

function SignOut() {
  return (
    <form action={logout}>
      <button className="w-full rounded-md px-2.5 py-1.5 text-left text-base text-fg-muted hover:bg-surface-hover hover:text-fg">
        Sign out
      </button>
    </form>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen md:flex">
      <Suspense>
        <Sidebar signOut={<SignOut />} />
      </Suspense>
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-7xl px-4 py-6 md:px-6">{children}</div>
      </main>
    </div>
  );
}
