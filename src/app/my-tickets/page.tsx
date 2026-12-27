"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ApiError,
  ErrorNotice,
  formatDate,
  formatMoney,
  LoadingState,
  requestJson,
  StatusBadge,
  TICKET_STATUS_LABELS,
  type TicketSummary,
} from "../components/shared";
import type { EventStatus } from "@/lib/domain";

interface ParticipantTicket extends TicketSummary {
  eventName: string;
  startsAt: string;
  venue: string;
  eventStatus: EventStatus;
}

function statusTone(status: TicketSummary["status"]): "neutral" | "good" | "warning" | "danger" {
  if (status === "confirmed") return "good";
  if (status === "pending") return "warning";
  if (status === "declined") return "danger";
  return "neutral";
}

export default function MyTicketsPage() {
  const router = useRouter();
  const [tickets, setTickets] = useState<ParticipantTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void requestJson<{ tickets: ParticipantTicket[] }>("/api/me/tickets", { signal: controller.signal })
      .then((result) => setTickets(result.tickets))
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        if (reason instanceof ApiError && reason.code === "unauthorized") {
          router.push(`/login?next=${encodeURIComponent("/my-tickets")}`);
          return;
        }
        setError("Não conseguimos carregar seus ingressos agora. Tente novamente.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [router]);

  return (
    <div className="page-container">
      <div className="organizer-hero">
        <div>
          <p className="eyebrow">Tudo pronto para o próximo encontro</p>
          <h1 className="page-title">Meus ingressos</h1>
          <p className="page-subtitle">Acompanhe o status dos seus pedidos e tenha seus códigos de ingresso por perto.</p>
        </div>
        <Link className="button button-secondary" href="/">Explorar eventos <span aria-hidden="true">→</span></Link>
      </div>
      <ErrorNotice>{error}</ErrorNotice>
      {loading ? <LoadingState label="Buscando seus ingressos…" /> : tickets.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon" aria-hidden="true">✳</span>
          <h3>Seu próximo encontro começa por aqui</h3>
          <p>Quando você fizer uma compra, seus ingressos e seus códigos aparecerão nesta página.</p>
          <Link className="button button-primary button-small" style={{ marginTop: 17 }} href="/">Encontrar eventos</Link>
        </div>
      ) : (
        <div className="tickets-list">
          {tickets.map((ticket) => (
            <article className="ticket-row" key={ticket.id}>
              <div className="ticket-row-main">
                <p className="eyebrow" style={{ marginBottom: 5 }}>{formatDate(ticket.startsAt)}</p>
                <h3>{ticket.eventName}</h3>
                <p>{ticket.venue}</p>
                {ticket.eventStatus === "cancelled" && <p style={{ marginTop: 5, color: "var(--danger)" }}>Este evento foi cancelado.</p>}
                <p className="ticket-code">Código: {ticket.code}</p>
                {ticket.checkedInAt && <p style={{ marginTop: 6 }}>Entrada validada em {formatDate(ticket.checkedInAt)}</p>}
              </div>
              <div className="ticket-row-side">
                <strong>{formatMoney(ticket.priceCents)}</strong>
                <StatusBadge tone={statusTone(ticket.status)}>{TICKET_STATUS_LABELS[ticket.status]}</StatusBadge>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
