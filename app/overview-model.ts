type ItemStatus = "requested" | "received" | "accepted" | "needs_replacement" | "waived" | "missing";

type OverviewInput = {
  clients: { firmId: string; active: boolean }[];
  items: { firmId: string; status: ItemStatus; required: boolean; issued: boolean }[];
  exceptions: { firmId: string; open: boolean; kind: "delivery" | "review" }[];
  messages: { firmId: string; state: "draft" | "scheduled" }[];
};

export function projectOverview(firmId: string, input: OverviewInput) {
  const items = input.items.filter(item => item.firmId === firmId && item.issued);
  const exceptions = input.exceptions.filter(exception => exception.firmId === firmId && exception.open);
  const messages = input.messages.filter(message => message.firmId === firmId);
  return {
    activeClients: input.clients.filter(client => client.firmId === firmId && client.active).length,
    needsClientAction: items.filter(item => item.required && (item.status === "requested" || item.status === "needs_replacement")).length,
    awaitingReview: items.filter(item => item.status === "received").length,
    exceptions: exceptions.length,
    deliveryFailures: exceptions.filter(exception => exception.kind === "delivery").length,
    overdueReviews: exceptions.filter(exception => exception.kind === "review").length,
    drafts: messages.filter(message => message.state === "draft").length,
    scheduled: messages.filter(message => message.state === "scheduled").length,
  };
}

export function getDemoOverview(selectedFirmId: string) {
  const firmId = "demo-northline";
  const item = (status: ItemStatus) => ({ firmId, status, required: true, issued: true });
  return projectOverview(selectedFirmId, {
    clients: Array.from({ length: 128 }, () => ({ firmId, active: true })),
    items: [
      ...Array.from({ length: 32 }, () => item("requested")),
      ...Array.from({ length: 2 }, () => item("needs_replacement")),
      ...Array.from({ length: 12 }, () => item("received")),
    ],
    exceptions: [
      { firmId, open: true, kind: "delivery" },
      { firmId, open: true, kind: "delivery" },
      { firmId, open: true, kind: "review" },
    ],
    messages: [
      ...Array.from({ length: 8 }, () => ({ firmId, state: "draft" as const })),
      ...Array.from({ length: 18 }, () => ({ firmId, state: "scheduled" as const })),
    ],
  });
}
