import { login } from "./actions";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const error = sp.error === "1";
  const next = typeof sp.next === "string" ? sp.next : "/";
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form action={login} className="card w-full max-w-sm space-y-4">
        <h1 className="text-lg font-semibold">life-os</h1>
        <input type="hidden" name="next" value={next} />
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" className="input" autoFocus required />
        </div>
        {error && <p className="text-sm text-red-600">Wrong password.</p>}
        <button className="btn w-full">Sign in</button>
      </form>
    </main>
  );
}
