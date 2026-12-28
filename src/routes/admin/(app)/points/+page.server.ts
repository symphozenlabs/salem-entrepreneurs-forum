import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { paginate } from '#lib/paging.ts';
import {
	allEntries,
	approveRedemption,
	awardPoints,
	eventAttendees,
	fullLeaderboard,
	memberBalances,
	memberChoices,
	redemptionCounts,
	redemptions,
	rejectRedemption,
	restoreEntry,
	setLevel,
	syncAutoPoints,
	voidEntry
} from '#lib/server/loyalty.ts';

import { MAX_ACTIVITY_POINTS, MAX_ACTIVITY_TITLE, standardActivities } from '#lib/loyalty.ts';
import {
	getActivityPoints,
	getActivityTitles,
	saveActivityPoints,
	saveActivityTitles
} from '#lib/server/settings.ts';

const VIEWS = ['requests', 'members', 'leaderboard', 'log', 'award'] as const;
type View = (typeof VIEWS)[number];
const STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;

export const load: PageServerLoad = async ({ url }) => {
	const param = url.searchParams.get('view');
	const view: View = VIEWS.includes(param as View) ? (param as View) : 'requests';
	await syncAutoPoints();
	const [counts, activityPoints, titles] = await Promise.all([
		redemptionCounts(),
		getActivityPoints(),
		getActivityTitles()
	]);

	if (view === 'requests') {
		const s = url.searchParams.get('show');
		const show = STATUSES.includes(s as (typeof STATUSES)[number]) ? s! : 'pending';
		const { items, pager } = paginate(await redemptions(show), url, 20);
		return {
			view: 'requests' as const,
			counts,
			activityPoints,
			titles,
			show,
			requests: items,
			pager
		};
	}
	if (view === 'leaderboard') {
		const board = (await fullLeaderboard()).map((r) => ({
			id: r.id,
			rank: r.rank,
			memberNumber: r.memberNumber,
			name: r.name,
			business: r.business,
			hub: r.hub,
			level: r.level,
			points: r.points
		}));
		return { view: 'leaderboard' as const, counts, activityPoints, titles, board };
	}
	if (view === 'members') {
		const q = (url.searchParams.get('q') ?? '').trim().slice(0, 80);
		const rows = await memberBalances(q);
		const totals = rows.reduce(
			(t, m) => ({
				balance: t.balance + m.balance,
				earned: t.earned + m.earned,
				redeemed: t.redeemed + m.redeemed
			}),
			{ balance: 0, earned: 0, redeemed: 0 }
		);
		const { items, pager } = paginate(rows, url, 25);
		return {
			view: 'members' as const,
			counts,
			activityPoints,
			titles,
			q,
			balances: items,
			totals,
			pager
		};
	}
	if (view === 'log') {
		const member = url.searchParams.get('member') || null;
		const [entries, members] = await Promise.all([allEntries(member), memberChoices()]);
		const { items, pager } = paginate(entries, url, 30);
		return {
			view: 'log' as const,
			counts,
			activityPoints,
			titles,
			member,
			entries: items,
			members,
			pager
		};
	}
	const [members, events] = await Promise.all([memberChoices(), eventAttendees()]);
	return { view: 'award' as const, counts, activityPoints, titles, members, events };
};

const id = (data: FormData) => Number(data.get('id'));
const note = (data: FormData) =>
	String(data.get('note') ?? '')
		.trim()
		.slice(0, 500);

export const actions: Actions = {
	rates: async ({ request }) => {
		const data = await request.formData();
		const rates = Object.fromEntries(
			standardActivities.map((k) => [k, Number(data.get(`rate-${k}`))])
		);
		if (Object.values(rates).some((n) => !Number.isInteger(n) || n < 1 || n > MAX_ACTIVITY_POINTS))
			return fail(400, {
				error: `Enter each activity’s points as a whole number from 1 to ${MAX_ACTIVITY_POINTS.toLocaleString('en-IN')}.`
			});
		const titles = Object.fromEntries(
			standardActivities.map((k) => [
				k,
				String(data.get(`title-${k}`) ?? '')
					.trim()
					.replace(/\s+/g, ' ')
			])
		);
		const names = Object.values(titles);
		if (names.some((t) => !t || t.length > MAX_ACTIVITY_TITLE))
			return fail(400, {
				error: `Give every activity a title of up to ${MAX_ACTIVITY_TITLE} characters.`
			});
		if (new Set(names.map((t) => t.toLowerCase())).size !== names.length)
			return fail(400, { error: 'Two activities have the same title. Give each its own.' });
		await Promise.all([saveActivityPoints(rates), saveActivityTitles(titles)]);
		return { done: 'Activities updated. Points already given stay the same.' };
	},

	approve: async ({ request, locals }) => {
		const data = await request.formData();
		const r = await approveRedemption(id(data), locals.user!.id, note(data));
		if ('error' in r) return fail(400, { error: r.error });
		return { done: 'Approved — the points have been taken off the member’s balance.' };
	},

	reject: async ({ request, locals }) => {
		const data = await request.formData();
		const r = await rejectRedemption(id(data), locals.user!.id, note(data));
		if ('error' in r) return fail(400, { error: r.error });
		return { done: 'Request declined — the member keeps their points.' };
	},

	award: async ({ request, locals }) => {
		const data = await request.formData();
		const date = String(data.get('date') ?? '');
		// The date picker gives a calendar day; read it as midday in India.
		const occurredAt = /^\d{4}-\d{2}-\d{2}$/.test(date)
			? new Date(`${date}T12:00:00+05:30`)
			: new Date(NaN);
		const r = await awardPoints(locals.user!.id, {
			memberIds: data.getAll('member').map(String),
			awards: [...new Set(data.getAll('kind').map(String))].map((kind) => ({
				kind,
				points: Number(data.get(`points-${kind}`)),
				times: Number(data.get(`times-${kind}`) ?? 1)
			})),
			note: note(data),
			occurredAt
		});
		if ('error' in r) return fail(400, { error: r.error });
		return {
			done: `${r.each > 0 ? '+' : ''}${r.each.toLocaleString('en-IN')} points saved for ${
				r.count === 1 ? '1 member' : `each of ${r.count} members`
			}.`
		};
	},

	level: async ({ request }) => {
		const data = await request.formData();
		const level = String(data.get('level') ?? '');
		const r = await setLevel(String(data.get('member') ?? ''), level || null);
		if ('error' in r) return fail(400, { error: r.error });
		return {
			done: level
				? 'Member moved. Their level goes up by itself when their points reach a higher one.'
				: 'Level now follows the member’s points.'
		};
	},

	void: async ({ request, locals }) => {
		const r = await voidEntry(id(await request.formData()), locals.user!.id);
		if ('error' in r) return fail(400, { error: r.error });
		return { done: 'Entry cancelled — it no longer counts towards the balance.' };
	},

	restore: async ({ request }) => {
		const r = await restoreEntry(id(await request.formData()));
		if ('error' in r) return fail(400, { error: r.error });
		return { done: 'Entry restored.' };
	}
};
