import type { RequestHandler } from './$types';
import { csvDay as day, csvResponse } from '#lib/server/csv.ts';
import { memberList } from '#lib/server/member-list.ts';
import { memberBalances } from '#lib/server/loyalty.ts';
import { levelFor } from '#lib/loyalty.ts';
import { isLifetimeMember, isPhoneLogin, phoneDigits } from '#lib/membership.ts';

/** The members matching the page's search and filters, as a spreadsheet. Never passwords. */
export const GET: RequestHandler = async ({ url }) => {
	const [{ rows }, balances] = await Promise.all([
		memberList(url.searchParams),
		memberBalances('')
	]);
	const points = new Map(balances.map((b) => [b.id, b]));
	return csvResponse('members', [
		[
			'Member number',
			'Name',
			'Email',
			'Phone',
			'Business',
			'Category',
			'Hub',
			'Joining date',
			'Designation',
			'City',
			'Business address',
			'Instagram',
			'Website',
			'Membership',
			'Level',
			'Points balance',
			'Points earned',
			'Has signed in'
		],
		...rows.map((m) => {
			const b = points.get(m.id);
			return [
				m.memberNumber,
				m.name,
				isPhoneLogin(m.email) ? '' : m.email,
				phoneDigits(m.phone) || m.phone,
				m.business,
				m.industry,
				m.hub,
				day(m.joinedAt),
				m.designation,
				m.city,
				m.address,
				m.instagram,
				m.website,
				isLifetimeMember(m.expiresAt) ? 'Lifetime' : `Till ${day(m.expiresAt)}`,
				levelFor(b?.levelPoints ?? 0, m.levelOverride).level.label,
				b?.balance ?? 0,
				b?.earned ?? 0,
				m.mustChangePassword ? 'No' : 'Yes'
			];
		})
	]);
};
