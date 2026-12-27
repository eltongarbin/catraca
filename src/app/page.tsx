"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ErrorNotice, formatDate, formatMoney, LoadingState, requestJson, type PublicEvent } from "./components/shared";

function EventCard({ event, index }: { event: PublicEvent; index: number }) {
  return (
    <article className="event-card">
      <div className="event-card-art" aria-hidden="true"><span className="event-card-index">encontro {String(index + 1).padStart(2, "0")}</span></div>
      <div className="event-card-body">
        <div className="event-date-line"><span aria-hidden="true">◷</span>{formatDate(event.startsAt)}</div>
        <h3>{event.name}</h3>
        <p className="event-venue">{event.venue}</p>
        <div className="event-card-foot">
          <span className="event-price">{formatMoney(event.priceCents)}<small>por ingresso</small></span>
          <Link className="button button-secondary button-small" href={`/events/${event.id}`}>Ver evento <span aria-hidden="true">→</span></Link>
        </div>
      </div>
    </article>
  );
}

export default function HomePage() {
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void requestJson<{ events: PublicEvent[] }>("/api/events", { signal: controller.signal })
      .then((result) => setEvents(result.events))
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError("Não conseguimos carregar os eventos agora. Atualize a página para tentar novamente.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const filteredEvents = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    if (!normalized) return events;
    return events.filter((event) => `${event.name} ${event.venue}`.toLocaleLowerCase("pt-BR").includes(normalized));
  }, [events, query]);

  return (
    <div className="page-container">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">Um bom plano começa por aqui</p>
          <h1 id="hero-title">A cidade fica melhor <em>quando a gente se encontra.</em></h1>
          <p>Descubra eventos feitos com carinho, encontre sua turma e chegue com o ingresso garantido.</p>
          <a className="button button-accent" href="#eventos">Encontrar meu próximo rolê <span aria-hidden="true">→</span></a>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="ticket-illustration">
            <div className="ticket-top"><span>Seu próximo encontro</span><span className="ticket-circle" /></div>
            <div className="ticket-name">Tem lugar pra você.</div>
            <div className="ticket-sub">Ideias boas viram histórias melhores.</div>
            <div className="ticket-dash" />
            <div className="ticket-bottom"><span>Catraca · acesso garantido</span><span className="ticket-bars">{Array.from({ length: 15 }, (_, i) => <i key={i} />)}</span></div>
          </div>
        </div>
      </section>

      <section id="eventos" aria-labelledby="events-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Escolha o seu próximo capítulo</p>
            <h2 id="events-title">Eventos para sair do automático</h2>
            <p>Pequenos encontros, grandes histórias.</p>
          </div>
        </div>
        <div className="event-toolbar">
          <label className="search-wrap">
            <span className="search-icon" aria-hidden="true">⌕</span>
            <input className="input" type="search" aria-label="Buscar evento ou local" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por evento ou local" />
          </label>
          <span className="field-hint">{events.length} {events.length === 1 ? "evento publicado" : "eventos publicados"}</span>
        </div>
        <ErrorNotice>{error}</ErrorNotice>
        {loading ? <LoadingState label="Buscando eventos publicados…" /> : filteredEvents.length ? (
          <div className="event-grid">
            {filteredEvents.map((event, index) => <EventCard key={event.id} event={event} index={index} />)}
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-state-icon" aria-hidden="true">✳</span>
            <h3>{query ? "Nenhum evento encontrado" : "Ainda estamos preparando a próxima"}</h3>
            <p>{query ? "Tente buscar por outro nome ou local." : "Volte em breve para descobrir encontros novos perto de você."}</p>
            {query && <button className="button button-quiet button-small" onClick={() => setQuery("")}>Limpar busca</button>}
          </div>
        )}
      </section>
      <div className="closing-callout" style={{ marginTop: 34, padding: "16px 18px", borderRadius: 15, background: "#edf2e9", color: "#53695e", fontSize: 12 }}>
        Produz eventos? <Link className="text-link" href="/login">Acesse o painel do produtor</Link> para organizar seu próximo encontro.
      </div>
    </div>
  );
}
