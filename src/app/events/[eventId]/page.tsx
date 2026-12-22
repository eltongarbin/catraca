"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  ApiError,
  ErrorNotice,
  formatDate,
  formatMoney,
  LoadingState,
  requestJson,
  SuccessNotice,
  type PublicEvent,
} from "../../components/shared";

interface PurchaseAccepted {
  ticketId: string;
  status: "pending";
  ticketCode: string;
  priceCents: number;
}

export default function PublicEventPage() {
  const { eventId } = useParams<{ eventId: string }>();
  return <PublicEventDetails key={eventId} eventId={eventId} />;
}

function PublicEventDetails({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [purchaseError, setPurchaseError] = useState("");
  const [purchase, setPurchase] = useState<PurchaseAccepted | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void requestJson<{ event: PublicEvent }>(`/api/events/${encodeURIComponent(eventId)}`, { signal: controller.signal })
      .then((result) => setEvent(result.event))
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setLoadError(reason instanceof ApiError && reason.code === "not_found"
          ? "Este evento não está disponível publicamente."
          : "Não conseguimos carregar este evento agora. Tente novamente.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [eventId]);

  async function submitPurchase(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setPurchaseError("");
    setPurchase(null);
    const form = formEvent.currentTarget;
    const cardNumber = String(new FormData(form).get("cardNumber") ?? "");
    setBusy(true);
    try {
      const accepted = await requestJson<PurchaseAccepted>(`/api/events/${encodeURIComponent(eventId)}/purchases`, {
        method: "POST",
        body: JSON.stringify({ cardNumber }),
      });
      setPurchase(accepted);
      form.reset();
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "unauthorized") {
        router.push(`/login?next=${encodeURIComponent(`/events/${eventId}`)}`);
        return;
      }
      setPurchaseError(reason instanceof ApiError && reason.code === "sold_out"
        ? "Os ingressos disponíveis se esgotaram."
        : reason instanceof ApiError && reason.code === "event_not_available"
          ? "Este evento não está mais disponível para compra."
          : "Não foi possível iniciar a compra. Confira o número do cartão e tente novamente.");
    } finally {
      const cardInput = form.elements.namedItem("cardNumber");
      if (cardInput instanceof HTMLInputElement) cardInput.value = "";
      setBusy(false);
    }
  }

  if (loading) return <div className="page-container"><LoadingState label="Carregando evento…" /></div>;
  if (loadError || !event) {
    return (
      <div className="page-container">
        <Link className="back-link" href="/">← Voltar aos eventos</Link>
        <ErrorNotice>{loadError || "Este evento não está disponível publicamente."}</ErrorNotice>
      </div>
    );
  }

  return (
    <div className="page-container">
      <Link className="back-link" href="/">← Todos os eventos</Link>
      <div className="detail-layout">
        <section className="detail-main" aria-labelledby="event-title">
          <div className="detail-cover" aria-hidden="true"><span className="detail-cover-mark">c.</span></div>
          <p className="eyebrow" style={{ marginTop: 22 }}>Um encontro para guardar</p>
          <h1 className="detail-heading" id="event-title">{event.name}</h1>
          <p className="detail-description">Uma experiência organizada para reunir pessoas e criar boas histórias.</p>
          <div className="event-facts">
            <div className="event-fact">
              <span className="fact-icon" aria-hidden="true">◷</span>
              <div><strong>Data e horário</strong><span>{formatDate(event.startsAt)}</span></div>
            </div>
            <div className="event-fact">
              <span className="fact-icon" aria-hidden="true">⌖</span>
              <div><strong>Local</strong><span>{event.venue}</span></div>
            </div>
            <div className="event-fact">
              <span className="fact-icon" aria-hidden="true">♙</span>
              <div><strong>Capacidade</strong><span>{event.capacity} {event.capacity === 1 ? "pessoa" : "pessoas"}</span></div>
            </div>
          </div>
        </section>

        <aside className="panel purchase-panel" aria-labelledby="purchase-title">
          <p className="eyebrow">Garanta seu lugar</p>
          <h2 id="purchase-title">Seu ingresso</h2>
          <p className="purchase-price">{formatMoney(event.priceCents)}<small> / ingresso</small></p>
          <div className="purchase-separator" />
          <div className="purchase-summary"><span>Ingresso individual</span><strong>{formatMoney(event.priceCents)}</strong></div>
          {purchase ? (
            <div className="ticket-confirmation">
              <strong>Pedido recebido · pagamento em processamento</strong>
              <code>{purchase.ticketCode}</code>
              <p>O status será atualizado em “Meus ingressos”.</p>
              <Link className="text-link" href="/my-tickets">Acompanhar meus ingressos</Link>
            </div>
          ) : (
            <form onSubmit={(formEvent) => void submitPurchase(formEvent)}>
              <div className="field" style={{ marginTop: 20 }}>
                <label htmlFor="cardNumber">Cartão de teste</label>
                <input className="input" id="cardNumber" name="cardNumber" type="text" inputMode="numeric" autoComplete="cc-number" minLength={16} maxLength={16} pattern="[0-9]{16}" required placeholder="16 dígitos, sem espaços" aria-describedby="card-hint" />
                <span className="field-hint" id="card-hint">A compra é simulada. O número não é armazenado.</span>
              </div>
              <ErrorNotice>{purchaseError}</ErrorNotice>
              <button className="button button-primary button-full" style={{ marginTop: 18 }} type="submit" disabled={busy}>
                {busy ? "Enviando pedido…" : `Continuar · ${formatMoney(event.priceCents)}`}
              </button>
              <p className="purchase-note">É necessário entrar como participante. O pagamento é processado de forma assíncrona.</p>
            </form>
          )}
          {purchase && <SuccessNotice>Seu pedido foi aceito com status pendente.</SuccessNotice>}
        </aside>
      </div>
    </div>
  );
}
