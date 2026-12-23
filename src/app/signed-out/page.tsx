import Link from "next/link";

export const metadata = {
  title: "Signed out · PostForge",
  robots: { index: false, follow: false },
};

export default function SignedOutPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-6">
      <h1 className="text-3xl font-semibold">You’re signed out</h1>
      <p>Sign in again when you’re ready to return to PostForge.</p>
      <div className="flex gap-6">
        <Link href="/login" prefetch={false} className="font-medium underline">Sign in again</Link>
        <Link href="/" prefetch={false} className="underline">Visit site</Link>
      </div>
    </main>
  );
}
