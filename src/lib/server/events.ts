import { cleanCoupons, cleanTickets, type Coupon } from '#lib/tickets.ts';
import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { DEFAULT_FORUM, STATE_FORUM, isForumId, type ForumId } from '#lib/forums.ts';
import { db } from '#lib/server/db/index.ts';
import { event, eventCover, eventRegistration } from '#lib/server/db/schema.ts';
import { categories, fromLocalInput, registrationModes, type PublicEvent } from '#lib/events.ts';
import { cleanFields } from '#lib/forms.ts';
import { readImage } from '#lib/server/uploads.ts';

const endOf = sql`coalesce(${event.endsAt}, ${event.startsAt})`;

/** Event columns plus a cache-busting cover version (null when there's no cover). */
const columns = {
	id: event.id,
	slug: event.slug,
	title: event.title,
	category: event.category,
	summary: event.summary,
	description: event.description,
	startsAt: event.startsAt,
	endsAt: event.endsAt,
	venue: event.venue,
	address: event.address,
	mapUrl: event.mapUrl,
	price: event.price,
	seats: event.seats,
	registrationUrl: event.registrationUrl,
	registration: event.registration,
	fee: event.fee,
	memberFee: event.memberFee,
	feeDetails: event.feeDetails,
	memberFeeDetails: event.memberFeeDetails,
	tickets: event.tickets,
	askMember: event.askMember,
	registrationClosesAt: event.registrationClosesAt,
	forum: event.forum,
	coverVersion: sql<number | null>`floor(extract(epoch from ${eventCover.updatedAt}))::int`,
	/** Seats held through our form (pending or confirmed), for "Fully booked" on cards. */
	taken: sql<number>`(select count(*) from ${eventRegistration} where ${eventRegistration.eventId} = ${event.id} and ${eventRegistration.status} in ('pending', 'confirmed'))::int`
};

const withCover = () =>
	db.select(columns).from(event).leftJoin(eventCover, eq(eventCover.eventId, event.id));

/**
 * Events listed on a forum's site. Tamil Nadu is the state-wide forum, so it lists every
 * event; a city forum lists its own events and those marked for all forums.
 */
const onForum = (forum?: ForumId) =>
	!forum || forum === STATE_FORUM ? undefined : inArray(event.forum, [forum, 'all']);

export async function upcomingEvents(limit = 50, forum?: ForumId): Promise<PublicEvent[]> {
	return withCover()
		.where(and(eq(event.published, true), gte(endOf, new Date()), onForum(forum)))
		.orderBy(asc(event.startsAt))
		.limit(limit);
}

export async function pastEvents(limit = 50, forum?: ForumId): Promise<PublicEvent[]> {
	return withCover()
		.where(and(eq(event.published, true), lt(endOf, new Date()), onForum(forum)))
		.orderBy(desc(event.startsAt))
		.limit(limit);
}

/** Published events that take registrations through our form. */
const forMembers = and(eq(event.published, true), eq(event.registration, 'form'));

/** Events members can register for in the member portal: not yet started. */
export async function memberEvents(): Promise<PublicEvent[]> {
	return withCover()
		.where(and(forMembers, gt(event.startsAt, new Date())))
		.orderBy(asc(event.startsAt));
}

/** How many member events are open for registration that this member hasn't signed up for. */
export async function openMemberEventCount(userId: string) {
	const now = new Date();
	const [row] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(event)
		.where(
			and(
				forMembers,
				gt(event.startsAt, now),
				or(isNull(event.registrationClosesAt), gt(event.registrationClosesAt, now)),
				sql`(${event.seats} is null or ${columns.taken} < ${event.seats})`,
				sql`not exists (select 1 from ${eventRegistration} where ${eventRegistration.eventId} = ${event.id} and ${eventRegistration.userId} = ${userId} and ${eventRegistration.status} <> 'rejected')`
			)
		);
	return row.n;
}

/** A member event by slug (see `memberEvents`), including ones that have started. */
export async function memberEventBySlug(slug: string) {
	const [row] = await db
		.select({ ...columns, published: event.published, formFields: event.formFields })
		.from(event)
		.leftJoin(eventCover, eq(eventCover.eventId, event.id))
		.where(and(forMembers, eq(event.slug, slug)));
	return row;
}

/** A published event by slug; `drafts` also finds unpublished ones (admin preview). */
export async function eventBySlug(slug: string, drafts = false) {
	const [row] = await db
		.select({ ...columns, published: event.published, formFields: event.formFields })
		.from(event)
		.leftJoin(eventCover, eq(eventCover.eventId, event.id))
		.where(drafts ? eq(event.slug, slug) : and(eq(event.published, true), eq(event.slug, slug)));
	return row;
}

/** Every event, newest first, for the admin. */
export async function allEvents() {
	return db
		.select({ ...columns, published: event.published, updatedAt: event.updatedAt })
		.from(event)
		.leftJoin(eventCover, eq(eventCover.eventId, event.id))
		.orderBy(desc(event.startsAt));
}

/** An event's coupon codes, for the server to check; never part of a page's data. */
export async function couponsOf(eventId: number): Promise<Coupon[]> {
	const [row] = await db
		.select({ coupons: event.coupons })
		.from(event)
		.where(eq(event.id, eventId));
	return Array.isArray(row?.coupons) ? (row.coupons as Coupon[]) : [];
}

/** One event with everything the admin edits, coupon codes included: admin pages only. */
export async function eventById(id: number) {
	const [row] = await db
		.select({
			...columns,
			published: event.published,
			formFields: event.formFields,
			coupons: event.coupons
		})
		.from(event)
		.leftJoin(eventCover, eq(eventCover.eventId, event.id))
		.where(eq(event.id, id));
	return row;
}

/** A slug that no other event uses yet: "monthly-conclave", "monthly-conclave-2", … */
export async function uniqueSlug(base: string) {
	const taken = new Set(
		(
			await db
				.select({ slug: event.slug })
				.from(event)
				.where(sql`${event.slug} = ${base} or ${event.slug} like ${base + '-%'}`)
		).map((r) => r.slug)
	);
	if (!taken.has(base)) return base;
	for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

// ---- Admin form ------------------------------------------------------------

const str = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const optional = (data: FormData, key: string) => str(data, key) || null;

function url(value: string | null) {
	if (!value) return null;
	try {
		const u = new URL(value);
		return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : undefined;
	} catch {
		return undefined;
	}
}

export type EventInput = Omit<typeof event.$inferInsert, 'id' | 'slug' | 'createdAt' | 'updatedAt'>;
export type CoverChange = { mime: string; data: string } | 'remove' | null;

/**
 * Reads and validates the admin event form. On failure returns the field errors and
 * the raw values so the form can be shown again without losing what was typed.
 */
export async function parseEventForm(data: FormData) {
	const errors: Record<string, string> = {};
	const raw = Object.fromEntries(
		[...data.entries()].filter(([, v]) => typeof v === 'string') as [string, string][]
	);

	const title = str(data, 'title');
	// "Other" saves what the admin typed instead, e.g. "Member meetup".
	const picked = str(data, 'category');
	const category = picked === 'Other' ? str(data, 'categoryOther').slice(0, 40) : picked;
	const summary = str(data, 'summary');
	const venue = str(data, 'venue');
	const startsAt = fromLocalInput(str(data, 'startsAt'));
	const endsAtRaw = str(data, 'endsAt');
	const endsAt = endsAtRaw ? fromLocalInput(endsAtRaw) : null;
	const seatsRaw = str(data, 'seats');
	const seats = seatsRaw ? Number(seatsRaw) : null;
	const mapUrl = url(optional(data, 'mapUrl'));
	const registrationUrl = url(optional(data, 'registrationUrl'));

	if (!title) errors.title = 'Give the event a title.';
	else if (title.length > 120) errors.title = 'Keep the title under 120 characters.';
	if (picked === 'Other' && !category) errors.category = 'Say what kind of event this is.';
	else if (picked !== 'Other' && !(categories as readonly string[]).includes(category))
		errors.category = 'Choose a category.';
	if (!summary) errors.summary = 'Add a one-line summary for the event cards.';
	else if (summary.length > 240) errors.summary = 'Keep the summary under 240 characters.';
	if (!venue) errors.venue = 'Where is it happening?';
	if (!startsAt) errors.startsAt = 'Pick the start date and time.';
	if (endsAtRaw && !endsAt) errors.endsAt = 'That end time isn’t valid.';
	else if (startsAt && endsAt && endsAt <= startsAt)
		errors.endsAt = 'The end must be after the start.';
	if (seats !== null && (!Number.isInteger(seats) || seats < 1 || seats > 100000))
		errors.seats = 'Seats must be a whole number.';
	if (mapUrl === undefined) errors.mapUrl = 'Paste a full link starting with https://';
	if (registrationUrl === undefined && str(data, 'registration') === 'link')
		errors.registrationUrl = 'Paste a full link starting with https://';

	// Registration: how people sign up, and for our own form its fee, deadline and questions.
	const registration = str(data, 'registration') || 'whatsapp';
	const forumPicked = str(data, 'forum') || DEFAULT_FORUM;
	if (forumPicked !== 'all' && !isForumId(forumPicked)) errors.forum = 'Choose a forum.';
	const closesRaw = str(data, 'registrationClosesAt');
	const registrationClosesAt = closesRaw ? fromLocalInput(closesRaw) : null;
	let formFields: ReturnType<typeof cleanFields>['fields'] = [];
	if (!(registration in registrationModes)) errors.registration = 'Choose how people register.';
	if (registration === 'link' && !registrationUrl)
		errors.registrationUrl = 'Paste the registration link, or choose another way to register.';
	// The form's settings are kept even while another way to register is chosen, so
	// switching back doesn't lose them; they're only checked strictly when in use.
	const strict = registration === 'form';
	const list = (key: string): unknown => {
		try {
			return JSON.parse(str(data, key) || '[]');
		} catch {
			return [];
		}
	};
	const { tickets, error: ticketError } = cleanTickets(list('tickets'));
	const { coupons, error: couponError } = cleanCoupons(list('coupons'));
	if (strict && ticketError) errors.tickets = ticketError;
	if (strict && couponError) errors.coupons = couponError;
	if (strict && closesRaw && !registrationClosesAt)
		errors.registrationClosesAt = 'That date isn’t valid.';
	let parsed: unknown = [];
	try {
		parsed = JSON.parse(str(data, 'formFields') || '[]');
	} catch {
		if (strict) errors.formFields = 'The form couldn’t be read. Please try again.';
	}
	const cleaned = cleanFields(parsed);
	if (strict && cleaned.error) errors.formFields = cleaned.error;
	formFields = cleaned.error ? [] : cleaned.fields;

	let cover: CoverChange = null;
	const image = await readImage(data, 'cover');
	if (image && 'error' in image) errors.cover = image.error;
	else if (image) cover = image;
	else if (data.get('removeCover') === 'on') {
		cover = 'remove';
	}

	if (Object.keys(errors).length) return { ok: false as const, errors, values: raw };

	const values: EventInput = {
		title,
		category,
		summary,
		description: optional(data, 'description'),
		startsAt: startsAt!,
		endsAt,
		venue,
		address: optional(data, 'address'),
		mapUrl: mapUrl ?? null,
		price: optional(data, 'price'),
		seats,
		registrationUrl: registrationUrl ?? null,
		registration,
		// Tickets carry the prices now; `fee` keeps the lowest, and the older columns are cleared.
		fee: tickets.length ? Math.min(...tickets.map((t) => t.price)) : 0,
		memberFee: null,
		feeDetails: null,
		memberFeeDetails: null,
		tickets,
		coupons,
		askMember: data.getAll('askMember').includes('on'),
		registrationClosesAt,
		formFields,
		forum: forumPicked,
		published: data.get('published') === 'on'
	};
	return { ok: true as const, values, cover };
}

export async function saveCover(eventId: number, cover: CoverChange) {
	if (!cover) return;
	if (cover === 'remove') {
		await db.delete(eventCover).where(eq(eventCover.eventId, eventId));
		return;
	}
	const row = { eventId, ...cover, updatedAt: new Date() };
	await db
		.insert(eventCover)
		.values(row)
		.onConflictDoUpdate({
			target: eventCover.eventId,
			set: { mime: row.mime, data: row.data, updatedAt: row.updatedAt }
		});
}

/** How many published events are still to come (the dashboard figure). */
export async function upcomingCount() {
	const [row] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(event)
		.where(and(eq(event.published, true), gte(endOf, new Date())));
	return row.n;
}
