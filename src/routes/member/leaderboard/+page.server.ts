import type { PageServerLoad } from './$types';
import { leaderboard } from '#lib/server/loyalty.ts';

export const load: PageServerLoad = async ({ locals }) => ({
	board: await leaderboard(locals.user!.id)
});
