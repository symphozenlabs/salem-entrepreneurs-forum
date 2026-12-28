import type { RequestHandler } from './$types';
import { csvResponse } from '#lib/server/csv.ts';
import { fullLeaderboard } from '#lib/server/loyalty.ts';

/** The whole leaderboard as a spreadsheet. */
export const GET: RequestHandler = async () =>
	csvResponse('leaderboard', [
		['Rank', 'Member number', 'Name', 'Business', 'Hub', 'Level', 'Points earned'],
		...(await fullLeaderboard()).map((r) => [
			r.rank,
			r.memberNumber,
			r.name,
			r.business,
			r.hub,
			r.level.label,
			r.points
		])
	]);
