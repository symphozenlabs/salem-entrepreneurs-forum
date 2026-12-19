// Event tickets and coupon codes: what admins set up on an event, shared by the
// admin form, the public pages and the server (which always works out the price).

export type Ticket = {
	id: string;
	name: string;
	/** Rupees; 0 = free. */
	price: number;
	/** What it includes, one item per line. */
	details: string;
};

export type Coupon = {
	code: string;
	kind: 'percent' | 'amount';
	/** Per cent, or rupees off. */
	value: number;
	/** How many registrations may use it; null = no limit. */
	limit: number | null;
};

export const MAX_TICKETS = 20;
export const MAX_COUPONS = 50;
const MAX_PRICE = 10_000_000;

export const newTicketId = () => Math.random().toString(36).slice(2, 10);

/** "₹1,499", or "Free". */
export const ticketPrice = (n: number) => (n ? '₹' + n.toLocaleString('en-IN') : 'Free');

type WithTickets = {
	tickets: unknown;
	fee: number;
	memberFee: number | null;
	feeDetails: string | null;
	memberFeeDetails: string | null;
};

/**
 * An event's tickets. Events saved before ticket types existed have a fee and perhaps a
 * member fee instead, which read as "Entry" and "Member package".
 */
export function ticketsOf(e: WithTickets): Ticket[] {
	const own = Array.isArray(e.tickets) ? (e.tickets as Ticket[]) : [];
	if (own.length) return own;
	const entry = { id: 'entry', name: 'Entry', price: e.fee, details: e.feeDetails ?? '' };
	return e.memberFee === null || e.memberFee === e.fee
		? [entry]
		: [
				entry,
				{
					id: 'member',
					name: 'Member package',
					price: e.memberFee,
					details: e.memberFeeDetails ?? ''
				}
			];
}

const number = (v: unknown) => {
	const s = String(v ?? '').replace(/[₹,\s]/g, '');
	return s === '' ? NaN : Number(s);
};
const text = (v: unknown) => String(v ?? '').trim();

/** Checks the tickets an admin entered. */
export function cleanTickets(raw: unknown): { tickets: Ticket[]; error?: string } {
	const list = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
	if (!list.length) return { tickets: [], error: 'Add at least one ticket.' };
	if (list.length > MAX_TICKETS)
		return { tickets: [], error: `An event can have up to ${MAX_TICKETS} tickets.` };
	const tickets: Ticket[] = [];
	const ids = new Set<string>();
	for (const [i, t] of list.entries()) {
		const name = text(t?.name).replace(/\s+/g, ' ');
		const price = number(t?.price);
		const details = text(t?.details);
		if (!name) return { tickets: [], error: `Ticket ${i + 1} needs a name.` };
		if (name.length > 60)
			return { tickets: [], error: `Keep the name of ticket ${i + 1} under 60 characters.` };
		if (tickets.some((x) => x.name.toLowerCase() === name.toLowerCase()))
			return { tickets: [], error: `Two tickets are called “${name}”. Give each its own name.` };
		if (!Number.isInteger(price) || price < 0 || price > MAX_PRICE)
			return { tickets: [], error: `Enter the price of “${name}” in whole rupees (0 for free).` };
		if (details.length > 1000)
			return { tickets: [], error: `Keep what “${name}” includes under 1000 characters.` };
		let id = /^[a-z0-9]{1,20}$/.test(text(t?.id)) ? text(t.id) : newTicketId();
		while (ids.has(id)) id = newTicketId();
		ids.add(id);
		tickets.push({ id, name, price, details });
	}
	return { tickets };
}

/** Codes are compared without spaces or letter case. */
export const couponCode = (v: unknown) => text(v).replace(/\s+/g, '').toUpperCase();

/** Checks the coupon codes an admin entered. None is fine. */
export function cleanCoupons(raw: unknown): { coupons: Coupon[]; error?: string } {
	const list = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
	if (list.length > MAX_COUPONS)
		return { coupons: [], error: `An event can have up to ${MAX_COUPONS} coupon codes.` };
	const coupons: Coupon[] = [];
	for (const [i, c] of list.entries()) {
		const code = couponCode(c?.code);
		const kind = c?.kind === 'amount' ? 'amount' : 'percent';
		const value = number(c?.value);
		const limit = text(c?.limit) === '' ? null : number(c?.limit);
		if (!/^[A-Z0-9_-]{4,24}$/.test(code))
			return {
				coupons: [],
				error: `Coupon ${i + 1}: use a code of 4 to 24 letters and numbers, e.g. SEF100.`
			};
		if (coupons.some((x) => x.code === code))
			return { coupons: [], error: `The coupon ${code} is there twice.` };
		if (!Number.isInteger(value) || value < 1 || value > (kind === 'percent' ? 100 : MAX_PRICE))
			return {
				coupons: [],
				error:
					kind === 'percent'
						? `${code}: enter a discount from 1 to 100%.`
						: `${code}: enter the discount in whole rupees.`
			};
		if (limit !== null && (!Number.isInteger(limit) || limit < 1))
			return {
				coupons: [],
				error: `${code}: enter how many times it can be used, or leave it empty.`
			};
		coupons.push({ code, kind, value, limit });
	}
	return { coupons };
}

/** Rupees a coupon takes off a price; never more than the price. */
export const couponDiscount = (c: Pick<Coupon, 'kind' | 'value'>, price: number) =>
	Math.min(price, c.kind === 'percent' ? Math.round((price * c.value) / 100) : c.value);
