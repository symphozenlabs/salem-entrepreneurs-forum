import type { RequestHandler } from './$types';
import { memberList } from '#lib/server/member-list.ts';
import { memberBalances } from '#lib/server/loyalty.ts';
import { levelFor } from '#lib/loyalty.ts';
import { isLifetimeMember, isPhoneLogin, phoneDigits } from '#lib/membership.ts';

const day = (d: Date) =>
	new Intl.DateTimeFormat('en-GB', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		timeZone: 'Asia/Kolkata'
	})
		.format(d)
		.replaceAll('/', '-');

/** One CSV cell. Text a spreadsheet would run as a formula is kept as plain text. */
function cell(value: string | number | null) {
	let v = String(value ?? '');
	if (typeof value === 'string' && /^\s*[=+\-@\t\r]/.test(v)) v = `'${v}`;
	return `"${v.replace(/"/g, '""')}"`;
}

/** The members matching the page's search and filters, as a spreadsheet. Never passwords. */
export const GET: RequestHandler = async ({ url }) => {
	const [{ rows }, balances] = await Promise.all([
		memberList(url.searchParams),
		memberBalances('')
	]);
	const points = new Map(balances.map((b) => [b.id, b]));
	const table: (string | number | null)[][] = [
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
	];
	const today = day(new Date()).split('-').reverse().join('-');
	// The byte-order mark makes Excel read Tamil and other non-English text correctly.
	return new Response('﻿' + table.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n', {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="members-${today}.csv"`,
			'cache-control': 'private, no-store'
		}
	});
};
