"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

export interface Principal {
  id: string;
  email: string;
  displayName: string;
  role: "organizer" | "participant";
}

export interface PublicEvent {
  id: string;
  organizerId: string;
  name: string;
  startsAt: string;
  venue: string;
  capacity: number;
  priceCents: number;
  status: "draft" | "published" | "cancelled";
}

export interface TicketSummary {
  id: string;
  eventId: string;
  participantId: string | null;
  code: string;
  status: "pending" | "confirmed" | "declined" | "cancelled" | "refunded";
  priceCents: number;
  checkedInAt: string | null;
  createdAt: string;
}

export interface EventMetrics {
  eventId: string;
  capacity: number;
  occupied: number;
  available: number;
  byStatus: Record<TicketSummary["status"], number>;
  checkIns: number;
  grossRevenueCents: number;
  refundsCents: number;
  netRevenueCents: number;
}

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("content-type")) headers.set("content-type", "application/json");

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: "same-origin",
  });

  if (response.status === 204) {
    if (!response.ok) throw new ApiError("internal_error", response.status);
    return undefined as T;
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code =
      payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : "internal_error";
    throw new ApiError(code, response.status);
  }
  return payload as T;
}

export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Não foi possível concluir. Tente novamente.";
  const messages: Record<string, string> = {
    invalid_request: "Confira os dados informados e tente novamente.",
    unauthorized: "Sua sessão expirou. Entre novamente para continuar.",
    forbidden: "Você não tem permissão para acessar este conteúdo.",
    not_found: "Não encontramos este conteúdo.",
    event_not_available: "Este evento não está disponível para compra.",
    sold_out: "Os ingressos disponíveis se esgotaram.",
    email_already_registered: "Este e-mail já está cadastrado. Tente entrar.",
    invalid_credentials: "E-mail ou senha incorretos.",
    event_cancelled: "Este evento foi cancelado.",
    internal_error: "Ocorreu um erro. Tente novamente em instantes.",
  };
  return messages[error.code] ?? "Não foi possível concluir. Confira os dados e tente novamente.";
}

export function formatMoney(priceCents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(priceCents / 100);
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Data a confirmar";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
}

export function formatShortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Data a confirmar";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export const TICKET_STATUS_LABELS: Record<TicketSummary["status"], string> = {
  pending: "Aguardando pagamento",
  confirmed: "Confirmado",
  declined: "Pagamento recusado",
  cancelled: "Cancelado",
  refunded: "Estornado",
};

export const EVENT_STATUS_LABELS: Record<PublicEvent["status"], string> = {
  draft: "Rascunho",
  published: "Publicado",
  cancelled: "Cancelado",
};

export function StatusBadge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warning" | "danger" }) {
  return <span className={`status-badge status-${tone}`}>{children}</span>;
}

export function ErrorNotice({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="notice notice-error" role="alert">{children}</p>;
}

export function SuccessNotice({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="notice notice-success" role="status">{children}</p>;
}

export function LoadingState({ label = "Carregando…" }: { label?: string }) {
  return <p className="loading-state" role="status"><span className="loading-dot" aria-hidden="true" />{label}</p>;
}

export function SessionNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [principal, setPrincipal] = useState<Principal | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/auth/me", { credentials: "same-origin", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          setPrincipal(null);
          return;
        }
        const payload = (await response.json()) as { principal: Principal };
        setPrincipal(payload.principal);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setPrincipal(null);
      });
    return () => controller.abort();
  }, [pathname]);

  async function signOut() {
    try {
      await requestJson<void>("/api/auth/logout", { method: "POST" });
    } finally {
      setPrincipal(null);
      router.push("/");
      router.refresh();
    }
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" href="/" aria-label="Catraca — início">
          <span className="brand-mark" aria-hidden="true">c</span>
          <span>catraca<span className="brand-period">.</span></span>
        </Link>
        <nav className="main-nav" aria-label="Navegação principal">
          <Link href="/" className={pathname === "/" ? "nav-link active" : "nav-link"}>Explorar eventos</Link>
          {principal?.role === "participant" && <Link href="/my-tickets" className={pathname === "/my-tickets" ? "nav-link active" : "nav-link"}>Meus ingressos</Link>}
          {principal?.role === "organizer" && <Link href="/organizer" className={pathname.startsWith("/organizer") ? "nav-link active" : "nav-link"}>Painel do produtor</Link>}
        </nav>
        <div className="header-actions">
          {principal ? (
            <>
              <span className="header-greeting">Olá, {principal.displayName.split(" ")[0]}</span>
              <button className="button button-quiet button-small" onClick={() => void signOut()}>Sair</button>
            </>
          ) : (
            <>
              <Link className="button button-quiet button-small" href="/login">Entrar</Link>
              <Link className="button button-primary button-small" href="/register">Criar conta</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
