"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { EventForm, type EventFormValues } from "../../components/event-form";
import {
  ApiError,
  ErrorNotice,
  errorMessage,
  EVENT_STATUS_LABELS,
  type EventMetrics,
  formatDate,
  formatMoney,
  LoadingState,
  requestJson,
  StatusBadge,
  SuccessNotice,
  type PublicEvent,
  type TicketSummary,
} from "../../components/shared";

function eventStatusTone(status: PublicEvent["status"]): "neutral" | "good" | "warning" {
  if (status === "published") return "good";
  if (status === "draft") return "warning";
  return "neutral";
}

export default function ManageEventPage() {
  const { eventId } = useParams<{ eventId: string }>();
  return <ManageEventContent key={eventId} eventId={eventId} />;
}

function ManageEventContent({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [metrics, setMetrics] = useState<EventMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [metricsError, setMetricsError] = useState("");
  const [operationError, setOperationError] = useState("");
  const [operationNotice, setOperationNotice] = useState("");
  const [checkInMessage, setCheckInMessage] = useState("");
  const [busyAction, setBusyAction] = useState<"publish" | "cancel" | "check-in" | null>(null);

  const reloadMetrics = useCallback(async (signal?: AbortSignal) => {
    try {
      const nextMetrics = await requestJson<EventMetrics>(
        `/api/organizer/events/${encodeURIComponent(eventId)}/metrics`,
        { signal },
      );
      setMetrics(nextMetrics);
      setMetricsError("");
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      if (reason instanceof ApiError && reason.code === "unauthorized") {
        router.push(`/login?next=${encodeURIComponent(`/manage/${eventId}`)}`);
        return;
      }
      setMetricsError("Não foi possível carregar as métricas agora.");
    }
  }, [eventId, router]);

  useEffect(() => {
    const controller = new AbortController();
    void requestJson<{ event: PublicEvent }>(
      `/api/organizer/events/${encodeURIComponent(eventId)}`,
      { signal: controller.signal },
    )
      .then(({ event: loadedEvent }) => {
        setEvent(loadedEvent);
        void reloadMetrics(controller.signal);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        if (reason instanceof ApiError && reason.code === "unauthorized") {
          router.push(`/login?next=${encodeURIComponent(`/manage/${eventId}`)}`);
          return;
        }
        setLoadError(reason instanceof ApiError && reason.code === "not_found"
          ? "Este evento não existe ou você não tem permissão para gerenciá-lo."
          : errorMessage(reason));
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [eventId, reloadMetrics, router]);

  async function saveEvent(values: EventFormValues) {
    try {
      const result = await requestJson<{ event: PublicEvent }>(
        `/api/organizer/events/${encodeURIComponent(eventId)}`,
        { method: "PATCH", body: JSON.stringify(values) },
      );
      setEvent(result.event);
      setOperationError("");
      setOperationNotice("As informações do evento foram atualizadas.");
      await reloadMetrics();
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "unauthorized") {
        router.push(`/login?next=${encodeURIComponent(`/manage/${eventId}`)}`);
        return;
      }
      throw new Error(errorMessage(reason));
    }
  }

  async function updateEventStatus(action: "publish" | "cancel") {
    if (action === "cancel") {
      const accepted = window.confirm(
        `Cancelar “${event?.name ?? "este evento"}”? Esta ação não pode ser desfeita e os ingressos serão tratados conforme as regras de cancelamento.`,
      );
      if (!accepted) return;
    }

    setBusyAction(action);
    setOperationError("");
    setOperationNotice("");
    try {
      const result = await requestJson<{ event: PublicEvent }>(
        `/api/organizer/events/${encodeURIComponent(eventId)}/${action}`,
        { method: "POST" },
      );
      setEvent(result.event);
      setOperationNotice(action === "publish" ? "O evento foi publicado." : "O evento foi cancelado.");
      await reloadMetrics();
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "unauthorized") {
        router.push(`/login?next=${encodeURIComponent(`/manage/${eventId}`)}`);
        return;
      }
      setOperationError(errorMessage(reason));
    } finally {
      setBusyAction(null);
    }
  }

  async function submitCheckIn(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const form = formEvent.currentTarget;
    const ticketCode = String(new FormData(form).get("ticketCode") ?? "").trim();
    setCheckInMessage("");
    setOperationError("");
    setBusyAction("check-in");
    try {
      const result = await requestJson<{ message: string }>(
        `/api/organizer/events/${encodeURIComponent(eventId)}/check-in`,
        { method: "POST", body: JSON.stringify({ ticketCode }) },
      );
      setCheckInMessage(result.message);
      form.reset();
      await reloadMetrics();
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "unauthorized") {
        router.push(`/login?next=${encodeURIComponent(`/manage/${eventId}`)}`);
        return;
      }
      setOperationError(errorMessage(reason));
    } finally {
      setBusyAction(null);
    }
  }

  if (loading) return <div className="page-container"><LoadingState label="Carregando evento…" /></div>;
  if (loadError || !event) {
    return (
      <div className="page-container">
        <Link className="back-link" href="/organizer">← Voltar ao painel</Link>
        <ErrorNotice>{loadError || "Não encontramos este evento."}</ErrorNotice>
      </div>
    );
  }

  return (
    <div className="page-container">
      <Link className="back-link" href="/organizer">← Voltar aos eventos</Link>
      <div className="organizer-hero">
        <div>
          <p className="eyebrow">Gerenciamento do evento</p>
          <h1 className="page-title">{event.name}</h1>
          <p className="page-subtitle">{formatDate(event.startsAt)} · {event.venue}</p>
        </div>
        <StatusBadge tone={eventStatusTone(event.status)}>{EVENT_STATUS_LABELS[event.status]}</StatusBadge>
      </div>

      <ErrorNotice>{operationError}</ErrorNotice>
      <SuccessNotice>{operationNotice}</SuccessNotice>

      <section className="panel manage-actions" aria-label="Ações do evento">
        <div>
          <h2>Publicação</h2>
          <p>{event.status === "draft"
            ? "Revise as informações e publique quando o evento estiver pronto."
            : event.status === "published"
              ? "O evento está visível na vitrine pública."
              : "O evento foi cancelado e não pode voltar a ser publicado."}</p>
        </div>
        <div className="form-actions">
          {event.status === "draft" && (
            <button className="button button-primary" type="button" disabled={busyAction !== null} onClick={() => void updateEventStatus("publish")}>
              {busyAction === "publish" ? "Publicando…" : "Publicar evento"}
            </button>
          )}
          {event.status !== "cancelled" && (
            <button className="button button-danger" type="button" disabled={busyAction !== null} onClick={() => void updateEventStatus("cancel")}>
              {busyAction === "cancel" ? "Cancelando…" : "Cancelar evento"}
            </button>
          )}
        </div>
      </section>

      <section className="manage-section" aria-labelledby="event-edit-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Detalhes e condições</p>
            <h2 id="event-edit-heading">Informações do evento</h2>
          </div>
        </div>
        {event.status === "cancelled" ? (
          <p className="notice">Eventos cancelados não podem ser editados.</p>
        ) : (
          <EventForm key={JSON.stringify(event)} initialEvent={event} submitLabel="Salvar alterações" onSave={saveEvent} />
        )}
      </section>

      <section className="manage-section" aria-labelledby="checkin-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Recepção</p>
            <h2 id="checkin-heading">Validar ingresso</h2>
            <p className="page-subtitle">Informe o código apresentado pelo participante. A validação não altera o status do ingresso.</p>
          </div>
        </div>
        <form className="panel checkin-form" onSubmit={(formEvent) => void submitCheckIn(formEvent)}>
          <label className="field" htmlFor="ticketCode">
            <span>Código do ingresso</span>
            <input className="input" id="ticketCode" name="ticketCode" autoComplete="off" maxLength={64} required placeholder="Ex.: CAT-…" />
          </label>
          <button className="button button-primary" type="submit" disabled={busyAction !== null || event.status === "cancelled"}>
            {busyAction === "check-in" ? "Validando…" : "Validar entrada"}
          </button>
          {checkInMessage && (checkInMessage === "Entrada liberada"
            ? <SuccessNotice>{checkInMessage}</SuccessNotice>
            : <ErrorNotice>{checkInMessage}</ErrorNotice>)}
        </form>
      </section>

      <section className="manage-section" aria-labelledby="metrics-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Visão da operação</p>
            <h2 id="metrics-heading">Métricas</h2>
          </div>
        </div>
        <ErrorNotice>{metricsError}</ErrorNotice>
        {!metrics && !metricsError ? <LoadingState label="Carregando métricas…" /> : metrics && (
          <>
            <div className="metrics-grid">
              <article className="metric-card"><span className="metric-label">Ingressos ocupados</span><strong className="metric-value">{metrics.occupied} / {metrics.capacity}</strong></article>
              <article className="metric-card"><span className="metric-label">Vagas disponíveis</span><strong className="metric-value">{metrics.available}</strong></article>
              <article className="metric-card"><span className="metric-label">Entradas validadas</span><strong className="metric-value">{metrics.checkIns}</strong></article>
              <article className="metric-card"><span className="metric-label">Receita bruta</span><strong className="metric-value">{formatMoney(metrics.grossRevenueCents)}</strong></article>
              <article className="metric-card"><span className="metric-label">Estornos</span><strong className="metric-value">{formatMoney(metrics.refundsCents)}</strong></article>
              <article className="metric-card"><span className="metric-label">Receita líquida</span><strong className="metric-value">{formatMoney(metrics.netRevenueCents)}</strong></article>
            </div>
            <div className="status-table-wrap">
              <table className="status-table">
                <caption>Ingressos por status</caption>
                <thead><tr><th scope="col">Status</th><th scope="col">Quantidade</th></tr></thead>
                <tbody>
                  {Object.entries({
                    pending: "Aguardando pagamento",
                    confirmed: "Confirmado",
                    declined: "Pagamento recusado",
                    cancelled: "Cancelado",
                    refunded: "Estornado",
                  } satisfies Record<TicketSummary["status"], string>).map(([status, label]) => (
                    <tr key={status}>
                      <th scope="row">{label}</th>
                      <td>{metrics.byStatus[status as TicketSummary["status"]]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
