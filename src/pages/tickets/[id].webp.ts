import type { APIContext, GetStaticPaths } from "astro";

import { getResolvedJrTickets, getResolvedTickets } from "@/data/tickets";
import type { ResolvedJrTicket, ResolvedTrainTicket } from "@/types/ticket";
import { renderJrTicketWebp } from "@/utils/ticket/jr-renderer";
import { renderTicketWebp } from "@/utils/ticket/renderer";

export const prerender = true;

type TicketRouteProps =
	| { kind: "cr"; ticket: ResolvedTrainTicket }
	| { kind: "jr"; ticket: ResolvedJrTicket };

export const getStaticPaths: GetStaticPaths = async () => {
	const crPaths = getResolvedTickets().map((ticket) => ({
		params: { id: ticket.id },
		props: { kind: "cr" as const, ticket },
	}));
	const jrPaths = getResolvedJrTickets().map((ticket) => ({
		params: { id: ticket.id },
		props: { kind: "jr" as const, ticket },
	}));
	return [...crPaths, ...jrPaths];
};

export async function GET({ props }: APIContext<TicketRouteProps>) {
	const webp =
		props.kind === "jr"
			? await renderJrTicketWebp(props.ticket)
			: await renderTicketWebp(props.ticket);

	return new Response(new Uint8Array(webp), {
		headers: {
			"Content-Type": "image/webp",
			"Cache-Control": "public, max-age=31536000, immutable",
		},
	});
}
