"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Key = { name: string; id: string; scopes: string[]; expires: string; lastUsed: string };

type Props = {
  keys: Key[];
  enabled: boolean;
  hostedShowcase: boolean;
};

export function KeyPanel({ keys, enabled, hostedShowcase }: Props) {
  const router = useRouter();
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function send(input: object) {
    setBusy(true);
    setError(false);
    setSecret("");
    try {
      const response = await fetch("/api/admin/article-mcp/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error();
      setSecret((await response.json()).rawKey ?? "");
      router.refresh();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void send({ action: "create", name: data.get("name"), expiryDays: Number(data.get("days")), scopes: data.getAll("scope") });
  }
  return (
    <section className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--card)] p-5">
      <h2 className="text-lg font-semibold">
        {hostedShowcase ? "Machine-to-machine API keys" : "Secure Auth API keys"}
      </h2>
      <p>Connect to <code>/api/mcp</code> using a bearer key. Create a separate key for each client.</p>
      {error && <p role="alert">Key management failed. Refresh the page and check your access.</p>}
      {secret ? (
        <div role="status" className="space-y-2">
          <p>Save this key in your secret manager now. It cannot be displayed again.</p>
          <code className="block break-all select-all">{secret}</code>
          <button type="button" className="underline" onClick={() => setSecret("")}>Hide key</button>
        </div>
      ) : enabled && (
        <form className="space-y-3" onSubmit={create}>
          <div className="flex flex-wrap gap-3">
            <label>Client name <input className="block rounded border p-2" name="name" required maxLength={100} /></label>
            <label>Expires in days <input className="block rounded border p-2" name="days" type="number" min={1} max={365} defaultValue={30} required /></label>
          </div>
          <fieldset className="space-y-1 text-sm">
            <legend>Includes article writing and submission. Optional permissions</legend>
            <label className="block"><input type="checkbox" name="scope" value="articles:assets" /> Manage article files</label>
            <label className="block"><input type="checkbox" name="scope" value="articles:taxonomy" /> Create categories and tags</label>
            {!hostedShowcase && <label className="block"><input type="checkbox" name="scope" value="articles:publish" /> Publish without review when server policy allows</label>}
          </fieldset>
          <button disabled={busy} className="rounded bg-[var(--primary)] px-4 py-2 text-white">Create key</button>
        </form>
      )}
      <ul className="divide-y divide-[var(--border)]">
        {keys.map((key) => (
          <li key={key.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm break-all">
            <div><strong>{key.name}</strong> · {key.id}
              <p>{key.scopes.join(", ")}</p>
              <p>Expires {key.expires} · Last used {key.lastUsed}</p>
            </div>
            <button disabled={busy} className="underline" onClick={() => {
              if (window.confirm("Revoke this key permanently?")) void send({ action: "revoke", keyId: key.id });
            }}>Revoke</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
