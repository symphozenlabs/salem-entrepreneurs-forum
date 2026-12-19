import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { eventBySlug } from '#lib/server/events.ts';
import { couponQuote, signup } from '#lib/server/eventSignup.ts';

/** "Apply" on the registration form: the price of a ticket with a coupon code. */
export const POST: RequestHandler = async ({ params, locals, request }) => {
	const ev = await eventBySlug(params.slug, locals.user?.role === 'admin');
	if (!ev || ev.registration !== 'form') error(404, 'No such event.');
	const body = (await request.json().catch(() => null)) as {
		ticket?: unknown;
		code?: unknown;
	} | null;
	const result = await couponQuote(
		signup(ev, undefined),
		String(body?.ticket ?? ''),
		String(body?.code ?? '').slice(0, 60)
	);
	return json(result, { status: 'error' in result ? 400 : 200 });
};
