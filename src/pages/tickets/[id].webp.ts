import type { APIContext, GetStaticPaths } from "astro";

import { getResolvedTickets } from "@/data/tickets";
import type { ResolvedTrainTicket } from "@/types/ticket";
import { renderTicketWebp } from "@/utils/ticket/renderer";

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
	const tickets = getResolvedTickets();
	return tickets.map((ticket) => ({
		params: { id: ticket.id },
		props: { ticket },
	}));
};

export async function GET({
	props,
}: APIContext<{ ticket: ResolvedTrainTicket }>) {
	const webp = await renderTicketWebp(props.ticket);

	return new Response(new Uint8Array(webp), {
		headers: {
			"Content-Type": "image/webp",
			"Cache-Control": "public, max-age=31536000, immutable",
		},
	});
}
