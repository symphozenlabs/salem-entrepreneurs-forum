// Registering for an event through our own form, shared by the public register page
// and the member portal. Everyone chooses from the same tickets; saying they're a member
// only lets them use a coupon code.
import { fail } from '@sveltejs/kit';
import { and, eq, gt, ne, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { eventRegistration, memberProfile, user } from '#lib/server/db/schema.ts';
import { couponsOf, type eventBySlug } from '#lib/server/events.ts';
import { couponUses, register, seatsTaken } from '#lib/server/registrations.ts';
import type { getMe } from '#lib/server/network.ts';
import { getPayment } from '#lib/server/settings.ts';
import { upiQrSvg } from '#lib/server/qr.ts';
import { readImage } from '#lib/server/uploads.ts';
import { isEmail } from '#lib/server/admin.ts';
import { registrationState } from '#lib/events.ts';
import { cleanFields, readAnswers } from '#lib/forms.ts';
import { couponCode, couponDiscount, ticketsOf } from '#lib/tickets.ts';
import { cleanUtr, isUtr, phoneDigits } from '#lib/membership.ts';

type Ev = NonNullable<Awaited<ReturnType<typeof eventBySlug>>>;
type Me = NonNullable<Awaited<ReturnType<typeof getMe>>>;

// An event's own "Are you an SEF member?" question, from before the form asked it itself.
const asksMember = /^are you an?\b.*\bmember\b/i;

/** The tickets, the questions they answer, and the active member registering, if signed in. */
export function signup(ev: Ev, member: Me | undefined) {
	const activeMember = !!member && member.expiresAt > new Date();
	return {
		ev,
		member: activeMember ? member : undefined,
		tickets: ticketsOf(ev),
		fields: cleanFields(ev.formFields).fields.filter(
			(f) => !(ev.askMember && f.type === 'yesno' && asksMember.test(f.label))
		)
	};
}

export type Signup = ReturnType<typeof signup>;

const COUPON_UNKNOWN = 'That coupon code isn’t valid for this event.';
const COUPON_USED_UP = 'This coupon has been used the maximum number of times.';

/** A ticket's price with a coupon applied, or why the code can't be used. */
export async function priceWithCoupon(ev: Ev, price: number, typed: string) {
	const code = couponCode(typed);
	const coupon = (await couponsOf(ev.id)).find((c) => c.code === code);
	if (!coupon) return { error: COUPON_UNKNOWN };
	if (coupon.limit !== null && (await couponUses(ev.id, code)) >= coupon.limit)
		return { error: COUPON_USED_UP };
	const discount = couponDiscount(coupon, price);
	return { coupon, discount, amount: price - discount };
}

const paymentNote = (ev: Ev) => `SEF event ${ev.slug}`.slice(0, 50);

/** What the form shows after "Apply": the new amount and a payment QR for it. */
export async function couponQuote({ ev, tickets }: Signup, ticketId: string, typed: string) {
	const ticket = tickets.find((t) => t.id === ticketId);
	if (!ticket) return { error: 'Choose a ticket first.' };
	if (!ev.askMember) return { error: COUPON_UNKNOWN };
	const r = await priceWithCoupon(ev, ticket.price, typed);
	if ('error' in r) return { error: r.error };
	return {
		code: r.coupon.code,
		discount: r.discount,
		amount: r.amount,
		qrSvg: r.amount > 0 ? await upiQrSvg(await getPayment(), r.amount, paymentNote(ev)) : null
	};
}

/** An active member with this mobile number or email, for a member who hasn't signed in. */
async function activeMemberByContact(phone: string, email: string) {
	const digits = phoneDigits(phone);
	const [m] = await db
		.select({ id: memberProfile.userId })
		.from(memberProfile)
		.innerJoin(user, eq(user.id, memberProfile.userId))
		.where(
			and(
				gt(memberProfile.expiresAt, new Date()),
				or(
					digits
						? sql`right(regexp_replace(${memberProfile.phone}, '[^0-9]', '', 'g'), 10) = ${digits}`
						: undefined,
					email ? eq(user.email, email) : undefined
				)
			)
		)
		.limit(1);
	return m?.id ?? null;
}

/** Everything the registration form needs to show. */
export async function signupPageData({ ev, member, tickets, fields }: Signup) {
	const [taken, coupons] = await Promise.all([seatsTaken(ev.id), couponsOf(ev.id)]);
	const payment = tickets.some((t) => t.price > 0) ? await getPayment() : null;
	const note = paymentNote(ev);
	const qrs: Record<string, string | null> = {};
	for (const t of tickets)
		qrs[t.id] = payment && t.price > 0 ? await upiQrSvg(payment, t.price, note) : null;
	return {
		event: ev,
		fields,
		tickets,
		qrs,
		// Whether there are codes at all; the codes themselves stay on the server.
		hasCoupons: coupons.length > 0,
		isMember: !!member,
		prefill: member ? { name: member.name, email: member.email, phone: member.phone } : null,
		state: registrationState(ev, taken),
		seatsLeft: ev.seats ? Math.max(0, ev.seats - taken) : null,
		payment,
		note
	};
}

/** The member's own registration for an event that still stands (pending or confirmed). */
export async function myRegistration(eventId: number, userId: string) {
	const [r] = await db
		.select({
			code: eventRegistration.code,
			status: eventRegistration.status,
			amount: eventRegistration.amount
		})
		.from(eventRegistration)
		.where(
			and(
				eq(eventRegistration.eventId, eventId),
				eq(eventRegistration.userId, userId),
				ne(eventRegistration.status, 'rejected')
			)
		);
	return r;
}

/**
 * Reads and saves a submitted registration. With `identity` (the member portal), the
 * member registers as themselves: name, email and phone come from their profile, not the form.
 */
export async function submitSignup(
	{ ev, member, tickets, fields }: Signup,
	request: Request,
	identity?: { userId: string; name: string; email: string; phone: string }
) {
	const data = await request.formData();
	const name =
		identity?.name ??
		String(data.get('name') ?? '')
			.trim()
			.slice(0, 120);
	const email =
		identity?.email ??
		String(data.get('email') ?? '')
			.trim()
			.toLowerCase();
	const phone =
		identity?.phone ??
		String(data.get('phone') ?? '')
			.trim()
			.slice(0, 30);
	const utr = cleanUtr(String(data.get('utr') ?? ''));
	// Everything typed, for redisplay if something needs fixing.
	const values: Record<string, string | string[]> = {};
	for (const key of new Set(data.keys())) {
		if (key === 'proof') continue;
		const all = data.getAll(key).map(String);
		values[key] = all.length > 1 ? all : all[0];
	}

	if (String(data.get('company_url') ?? '')) return { ok: true, code: '', confirmed: false };
	if (registrationState(ev, await seatsTaken(ev.id)) !== 'open')
		return fail(400, { values, errors: { form: 'Registration for this event is closed.' } });
	if (identity && (await myRegistration(ev.id, identity.userId)))
		return fail(400, { values, errors: { form: 'You’re already registered for this event.' } });

	const { answers, errors } = readAnswers(fields, data);
	const fieldErrors: Record<string, string> = { ...errors };
	if (!name) fieldErrors.name = 'Enter your name.';
	if (!isEmail(email)) fieldErrors.email = 'Enter a valid email — your confirmation is sent here.';
	if (phone.replace(/\D/g, '').length < 10) fieldErrors.phone = 'Enter a 10-digit mobile number.';
	let proof = null;
	{
		const upload = await readImage(data, 'proof', 4);
		if (upload && 'error' in upload) fieldErrors.proof = upload.error;
		else proof = upload;
	}
	if (Object.keys(fieldErrors).length) return fail(400, { values, errors: fieldErrors });

	const ticket =
		tickets.find((t) => t.id === data.get('ticket')) ??
		(tickets.length === 1 ? tickets[0] : undefined);
	if (!ticket) return fail(400, { values, errors: { ticket: 'Choose a ticket.' } });

	// Being a member doesn't change the price: it only lets them use a coupon code.
	const answer = String(data.get('memberAnswer') ?? '');
	if (ev.askMember && !member && answer !== 'yes' && answer !== 'no')
		return fail(400, { values, errors: { memberAnswer: 'Choose Yes or No.' } });
	const saysMember = ev.askMember ? !!member || answer === 'yes' : null;
	const typedCoupon = saysMember ? couponCode(data.get('coupon')) : '';
	let amount = ticket.price;
	let discount = 0;
	let couponLimit: number | null = null;
	if (typedCoupon) {
		const priced = await priceWithCoupon(ev, ticket.price, typedCoupon);
		if ('error' in priced) return fail(400, { values, errors: { coupon: priced.error! } });
		({ amount, discount } = priced);
		couponLimit = priced.coupon.limit;
	}
	// Someone who says they're a member is linked to their record when it can be found.
	const memberId = member?.id ?? (saysMember ? await activeMemberByContact(phone, email) : null);
	if (amount > 0 && !isUtr(utr))
		return fail(400, {
			values,
			errors: { utr: 'Enter the UPI transaction ID (UTR) — usually 12 digits.' }
		});

	const result = await register(ev, {
		name,
		email,
		phone,
		answers,
		amount,
		ticket: ticket.name,
		coupon: typedCoupon || null,
		couponLimit,
		discount,
		saysMember,
		userId: identity?.userId ?? memberId,
		utr: amount > 0 ? utr : null,
		proof: amount > 0 ? proof : null
	});
	if ('error' in result)
		return fail(400, { values, errors: { [result.field ?? 'form']: result.error } });
	return { ok: true, code: result.code, confirmed: result.confirmed };
}
