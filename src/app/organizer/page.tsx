"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ApiError,
  ErrorNotice,
  EVENT_STATUS_LABELS,
  formatDate,
  formatMoney,
  LoadingState,
  requestJson,
  StatusBadge,
  type PublicEvent,
} from "../components/shared";

function eventStatusTone(status: PublicEvent["status"]): "neutral" | "good" | "warning" {
  if (status === "published") return "good";
  if (status === "draft") return "warning";
  return "neutral";
}

export default function OrganizerPage() {
  const router = useRouter();
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void requestJson<{ events: PublicEvent[] }>("/api/organizer/events", { signal: controller.signal })
      .then((result) => setEvents(result.events))
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        if (reason instanceof ApiError && reason.code === "unauthorized") {
          router.push(`/login?next=${encodeURIComponent("/organizer")}`);
          return;
        }
        setError(reason instanceof ApiError && reason.code === "forbidden"
          ? "Esta área é exclusiva para produtores."
          : "Não conseguimos carregar seus eventos agora. Tente novamente.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [router]);

  return (
    <div className="page-container">
      <div className="organizer-hero">
        <div>
          <p className="eyebrow">Seu espaço de produção</p>
          <h1 className="page-title">Painel do produtor</h1>
          <p className="page-subtitle">Crie eventos, acompanhe a publicação e gerencie a entrada do público.</p>
        </div>
        <Link className="button button-primary" href="/organizer/events/new">Criar evento <span aria-hidden="true">＋</span></Link>
      </div>

      <ErrorNotice>{error}</ErrorNotice>
      {loading ? <LoadingState label="Buscando seus eventos…" /> : events.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon" aria-hidden="true">✳</span>
          <h3>Seu próximo evento começa aqui</h3>
          <p>Crie um evento para organizar as informações, publicar ingressos e acompanhar a operação.</p>
          <Link className="button button-primary button-small" style={{ marginTop: 17 }} href="/organizer/events/new">Criar primeiro evento</Link>
        </div>
      ) : (
        <section className="organizer-list" aria-label="Seus eventos">
          {events.map((event) => (
            <article className="organizer-event-row" key={event.id}>
              <div className="organizer-event-main">
                <p className="eyebrow">{formatDate(event.startsAt)}</p>
                <h3>{event.name}</h3>
                <p>{event.venue}</p>
              </div>
              <div className="organizer-event-meta">
                <StatusBadge tone={eventStatusTone(event.status)}>{EVENT_STATUS_LABELS[event.status]}</StatusBadge>
                <strong>{formatMoney(event.priceCents)}</strong>
                <span>Capacidade: {event.capacity}</span>
              </div>
              <Link className="button button-secondary button-small" href={`/manage/${encodeURIComponent(event.id)}`}>
                Gerenciar <span aria-hidden="true">→</span>
              </Link>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
