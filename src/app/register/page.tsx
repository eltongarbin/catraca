"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiError, ErrorNotice, requestJson } from "../components/shared";

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const values = new FormData(event.currentTarget);
    try {
      await requestJson<unknown>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          displayName: values.get("displayName"),
          email: values.get("email"),
          password: values.get("password"),
        }),
      });
      router.push("/my-tickets");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof ApiError && reason.code === "email_in_use"
        ? "Este e-mail já está cadastrado. Entre na sua conta para continuar."
        : "Não foi possível criar sua conta. Confira os dados e tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-container-narrow">
      <div className="auth-layout">
        <aside className="auth-aside">
          <div>
            <p className="eyebrow">Chegue mais perto</p>
            <h2>Tem sempre um lugar esperando por você.</h2>
            <p>Uma conta simples para descobrir eventos e manter seus ingressos sempre à mão.</p>
          </div>
          <span className="auth-aside-note">Grátis para participar. Sem complicação.</span>
        </aside>
        <section className="auth-form-side" aria-labelledby="register-title">
          <h1 id="register-title">Criar sua conta</h1>
          <p>Leva menos de um minuto.</p>
          <form onSubmit={(event) => void submit(event)}>
            <div className="field">
              <label htmlFor="displayName">Como podemos chamar você?</label>
              <input className="input" id="displayName" name="displayName" autoComplete="name" maxLength={100} required placeholder="Seu nome" />
            </div>
            <div className="field">
              <label htmlFor="email">E-mail</label>
              <input className="input" id="email" name="email" type="email" autoComplete="email" maxLength={254} required placeholder="voce@exemplo.com" />
            </div>
            <div className="field">
              <label htmlFor="password">Senha</label>
              <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required placeholder="Pelo menos 8 caracteres" />
              <span className="field-hint">Use no mínimo 8 caracteres.</span>
            </div>
            <ErrorNotice>{error}</ErrorNotice>
            <div className="form-actions" style={{ marginTop: 21 }}>
              <button className="button button-primary button-full" type="submit" disabled={busy}>{busy ? "Criando conta…" : "Criar conta"}</button>
            </div>
          </form>
          <p className="auth-footnote">Já tem uma conta? <Link className="text-link" href="/login">Entrar</Link></p>
        </section>
      </div>
    </div>
  );
}
