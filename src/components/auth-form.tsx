"use client";

import Image from "next/image";
import { FormEvent, useState, useSyncExternalStore } from "react";
import { Button } from "react-aria-components";

const emptySubscribe = () => () => {};

interface AuthFormProps {
  mode: "setup" | "login";
}

export function AuthForm({ mode }: AuthFormProps) {
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSetup = mode === "setup";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = isSetup ? "/api/auth/setup" : "/api/auth/login";
      const payload = isSetup
        ? { username, displayName, password }
        : { username, password };

      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        error?: string;
        redirectTo?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "Terjadi kesalahan autentikasi.");
        setSubmitting(false);
        return;
      }

      window.location.assign(data.redirectTo || "/dashboard");
    } catch {
      setError("Koneksi ke server gagal.");
      setSubmitting(false);
    }
  }

  return (
    <main className="rp-safe-top flex flex-1 items-center justify-center bg-[#f5f5f7] px-4 py-10 text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7]">
      <section className="w-full max-w-sm rounded-[28px] border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-[#1c1c1e] sm:p-7">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <Image
            src="/api/brand/WHITE.png"
            alt="RentalPlus"
            width={168}
            height={29}
            priority
            unoptimized
            className="hidden h-7 w-auto object-contain dark:block"
          />
          <Image
            src="/api/brand/BLACK.png"
            alt="RentalPlus"
            width={168}
            height={29}
            priority
            unoptimized
            className="block h-7 w-auto object-contain dark:hidden"
          />
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              {isSetup ? "Inisialisasi Admin Tunggal" : "Masuk RentalPlus"}
            </h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {isSetup
                ? "Buat akun admin pertama langsung ke database MySQL."
                : "Masuk untuk mengelola operasional, WhatsApp, dan keuangan."}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="username"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Username
            </label>
            <input
              id="username"
              type="text"
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="admin"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2.5 text-sm placeholder:text-zinc-400 focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:placeholder:text-zinc-600 dark:focus:border-[#0a84ff]"
            />
          </div>

          {isSetup && (
            <div className="space-y-1.5">
              <label
                htmlFor="displayName"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Nama Tampilan
              </label>
              <input
                id="displayName"
                type="text"
                required
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Pemilik RentalPlus"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2.5 text-sm placeholder:text-zinc-400 focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:placeholder:text-zinc-600 dark:focus:border-[#0a84ff]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Kata Sandi
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              autoComplete={isSetup ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2.5 text-sm placeholder:text-zinc-400 focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:placeholder:text-zinc-600 dark:focus:border-[#0a84ff]"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </p>
          )}

          <Button
            type="submit"
            isDisabled={!hydrated || submitting}
            className="w-full cursor-pointer rounded-xl bg-[#007aff] px-4 py-2.5 text-sm font-medium text-white transition-opacity data-[hovered]:opacity-90 data-[pressed]:scale-[0.99] data-[disabled]:opacity-50 dark:bg-[#0a84ff] focus:outline-none"
          >
            {!hydrated
              ? "Menyiapkan..."
              : submitting
                ? "Memproses..."
                : isSetup
                  ? "Simpan Admin & Masuk"
                  : "Masuk"}
          </Button>
        </form>
      </section>
    </main>
  );
}
