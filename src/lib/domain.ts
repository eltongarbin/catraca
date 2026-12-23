export type UserRole = "organizer" | "participant";
export type EventStatus = "draft" | "published" | "cancelled";
export type TicketStatus = "pending" | "confirmed" | "declined" | "cancelled" | "refunded";

export interface Principal {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export interface PublicEvent {
  id: string;
  organizerId: string;
  name: string;
  startsAt: string;
  venue: string;
  capacity: number;
  priceCents: number;
  status: EventStatus;
}

export interface TicketSummary {
  id: string;
  eventId: string;
  participantId: string | null;
  code: string;
  status: TicketStatus;
  priceCents: number;
  checkedInAt: string | null;
  createdAt: string;
}

export interface PurchaseInput {
  participantName: string;
  participantEmail: string;
  cardNumber: string;
}

export interface PurchaseAccepted {
  ticketId: string;
  status: "pending";
  ticketCode: string;
  priceCents: number;
}

export const CHECK_IN_MESSAGES = {
  invalid: "Ingresso inválido para este evento",
  cancelled: "Evento cancelado",
  unconfirmed: "Ingresso não confirmado",
  used: "Ingresso já utilizado",
  accepted: "Entrada liberada",
} as const;
