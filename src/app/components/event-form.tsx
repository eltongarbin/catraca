"use client";

import { useState, type FormEvent } from "react";
import { ErrorNotice, type PublicEvent } from "./shared";

export interface EventFormValues {
  name: string;
  startsAt: string;
  venue: string;
  capacity: number;
  priceCents: number;
}

interface EventFormProps {
  initialEvent?: PublicEvent;
  submitLabel: string;
  onSave: (values: EventFormValues) => Promise<void>;
}

function toDatetimeLocal(value?: string): string {
  const date = value ? new Date(value) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  if (!value) date.setHours(19, 0, 0, 0);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function EventForm({ initialEvent, submitLabel, onSave }: EventFormProps) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const values = new FormData(event.currentTarget);
    const name = String(values.get("name") ?? "").trim();
    const venue = String(values.get("venue") ?? "").trim();
    const startsAtInput = String(values.get("startsAt") ?? "");
    const capacity = Number(values.get("capacity"));
    const priceInput = String(values.get("price") ?? "").trim().replace(",", ".");
    const price = Number(priceInput);
    const startsAt = new Date(startsAtInput);

    if (!name || name.length > 120 || !venue || venue.length > 200) {
      setError("Informe um nome de até 120 caracteres e um local de até 200 caracteres.");
      return;
    }
    if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
      setError("Escolha uma data e horário futuros.");
      return;
    }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100_000) {
      setError("A capacidade deve ser um número inteiro entre 1 e 100.000.");
      return;
    }
    if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) {
      setError("Informe um preço maior que zero e de até R$ 1.000.000,00.");
      return;
    }

    setBusy(true);
    try {
      await onSave({
        name,
        startsAt: startsAt.toISOString(),
        venue,
        capacity,
        priceCents: Math.round(price * 100),
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível salvar o evento. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={(event) => void submit(event)}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="name">Nome do evento</label>
          <input className="input" id="name" name="name" defaultValue={initialEvent?.name ?? ""} maxLength={120} required placeholder="Ex.: Feira de pequenos produtores" />
        </div>
        <div className="field">
          <label htmlFor="venue">Local</label>
          <input className="input" id="venue" name="venue" defaultValue={initialEvent?.venue ?? ""} maxLength={200} required placeholder="Endereço ou nome do espaço" />
        </div>
        <div className="field">
          <label htmlFor="startsAt">Data e horário</label>
          <input className="input" id="startsAt" name="startsAt" type="datetime-local" defaultValue={toDatetimeLocal(initialEvent?.startsAt)} required />
          <span className="field-hint">O horário será salvo em UTC e exibido no fuso local do navegador.</span>
        </div>
        <div className="field">
          <label htmlFor="capacity">Capacidade</label>
          <input className="input" id="capacity" name="capacity" type="number" min={1} max={100_000} step={1} defaultValue={initialEvent?.capacity ?? 50} required />
        </div>
        <div className="field">
          <label htmlFor="price">Preço por ingresso (R$)</label>
          <input className="input" id="price" name="price" type="number" min="0.01" max="1000000" step="0.01" defaultValue={initialEvent ? (initialEvent.priceCents / 100).toFixed(2) : "25.00"} required />
          <span className="field-hint">Valores são armazenados em centavos inteiros.</span>
        </div>
      </div>
      <ErrorNotice>{error}</ErrorNotice>
      <div className="form-actions">
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Salvando…" : submitLabel}</button>
      </div>
    </form>
  );
}
