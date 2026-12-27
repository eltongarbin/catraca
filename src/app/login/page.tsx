"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiError, ErrorNotice, requestJson, type Principal } from "../components/shared";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const values = new FormData(event.currentTarget);
    try {
      const result = await requestJson<{ principal: Principal }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: values.get("email"), password: values.get("password") }),
      });
      const next = new URLSearchParams(window.location.search).get("next");
      const safeNext = next?.startsWith("/") && !next.startsWith("//") ? next : null;
      router.push(safeNext ?? (result.principal.role === "organizer" ? "/organizer" : "/my-tickets"));
      router.refresh();
    } catch (reason) {
      setError(reason instanceof ApiError && reason.code === "invalid_credentials" ? "E-mail ou senha incorretos." : "Não foi possível entrar. Confira os dados e tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-container-narrow">
      <div className="auth-layout">
        <aside className="auth-aside">
          <div>
            <p className="eyebrow">Que bom ter você de volta</p>
            <h2>Seu próximo encontro está a um ingresso de distância.</h2>
            <p>Entre para acessar seus ingressos ou cuidar dos eventos que você produz.</p>
          </div>
          <span className="auth-aside-note">Catraca · encontros que movimentam a cidade</span>
        </aside>
        <section className="auth-form-side" aria-labelledby="login-title">
          <h1 id="login-title">Entrar na Catraca</h1>
          <p>Use seus dados para continuar.</p>
          <form onSubmit={(event) => void submit(event)}>
            <div className="field">
              <label htmlFor="email">E-mail</label>
              <input className="input" id="email" name="email" type="email" autoComplete="email" maxLength={254} required placeholder="voce@exemplo.com" />
            </div>
            <div className="field">
              <label htmlFor="password">Senha</label>
              <input className="input" id="password" name="password" type="password" autoComplete="current-password" maxLength={200} required placeholder="Sua senha" />
            </div>
            <ErrorNotice>{error}</ErrorNotice>
            <div className="form-actions" style={{ marginTop: 21 }}>
              <button className="button button-primary button-full" type="submit" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
            </div>
          </form>
          <p className="auth-footnote">Ainda não tem conta? <Link className="text-link" href="/register">Criar conta de participante</Link></p>
        </section>
      </div>
    </div>
  );
}
