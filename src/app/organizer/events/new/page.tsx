"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, errorMessage, type PublicEvent } from "../../../components/shared";
import { EventForm, type EventFormValues } from "../../../components/event-form";
import { requestJson } from "../../../components/shared";

export default function NewOrganizerEventPage() {
  const router = useRouter();

  async function createEvent(values: EventFormValues) {
    try {
      const result = await requestJson<{ event: PublicEvent }>("/api/organizer/events", {
        method: "POST",
        body: JSON.stringify(values),
      });
      router.push(`/manage/${encodeURIComponent(result.event.id)}`);
    } catch (reason) {
      if (reason instanceof ApiError && reason.code === "unauthorized") {
        router.push(`/login?next=${encodeURIComponent("/organizer/events/new")}`);
        return;
      }
      throw new Error(errorMessage(reason));
    }
  }

  return (
    <div className="page-container page-container-narrow">
      <Link className="back-link" href="/organizer">← Voltar ao painel</Link>
      <div className="organizer-hero">
        <div>
          <p className="eyebrow">Um novo encontro</p>
          <h1 className="page-title">Criar evento</h1>
          <p className="page-subtitle">O evento será salvo como rascunho. Você poderá revisar e publicar depois.</p>
        </div>
      </div>
      <EventForm submitLabel="Criar rascunho" onSave={createEvent} />
    </div>
  );
}
