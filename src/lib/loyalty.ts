// Loyalty points: what members earn points for and what they can redeem them for.
// Shared by the member area and the admin.

/**
 * Ways to earn points. Admins award them (Admin → Loyalty points → Award points), except that
 * a member whose referral is approved gets the `induction` points automatically;
 * `points` is the amount filled in for the activity, which the admin can change. Any
 * activity can be given to a member as often as the admin likes.
 */
export const activities = {
	induction: { label: 'New member induction', points: 500 },
	meeting: { label: 'Monthly meeting attendance', points: 200 },
	retreat: { label: 'Business retreat participation', points: 300 },
	intercity: { label: 'Intercity meeting', points: 200 },
	sports: { label: 'Sports meetup participation', points: 100 },
	'on-time': { label: 'On-time event registration', points: 100 },
	profile: { label: 'Complete member profile', points: 200 },
	discussion: { label: 'Group discussion participation', points: 100 },
	other: { label: 'Other activity', points: 0 }
} as const;

export type Activity = keyof typeof activities;
export const isActivity = (v: unknown): v is Activity =>
	typeof v === 'string' && Object.hasOwn(activities, v);

/** The activities with a standard amount, which an admin can change. */
export const standardActivities = (Object.keys(activities) as Activity[]).filter(
	(k) => activities[k].points > 0
);
export type ActivityPoints = Record<string, number>;
export const defaultActivityPoints = (): ActivityPoints =>
	Object.fromEntries(standardActivities.map((k) => [k, activities[k].points]));
export const MAX_ACTIVITY_POINTS = 100_000;
export const MAX_ACTIVITY_TITLE = 60;

/** Kinds from the earlier, automatic points rules, so old history still reads well. */
const earlierKinds: Record<string, string> = {
	referral: 'Business referral',
	collaboration: 'Collaboration',
	introduction: 'Member introduction',
	renewal: 'Membership renewal'
};

/** Every kind of ledger entry: the activities plus corrections and redemptions. */
export const entryKinds: Record<string, string> = {
	...earlierKinds,
	...Object.fromEntries(Object.entries(activities).map(([k, a]) => [k, a.label])),
	adjustment: 'Adjustment',
	redemption: 'Redeemed'
};

// ---- Member levels ----------------------------------------------------------------

/**
 * Levels by points earned in all (redeeming doesn't lower a level), lowest first.
 * An admin can also move a member to any level; see `levelFor`.
 */
export const levels = [
	{ key: 'basic', label: 'Basic', min: 0, about: 'Every member starts here' },
	{ key: 'bronze', label: 'Bronze', min: 2_000, about: 'Active participation' },
	{ key: 'silver', label: 'Silver', min: 5_000, about: 'Regular participation and networking' },
	{ key: 'gold', label: 'Gold', min: 10_000, about: 'Consistent contribution and referrals' }
] as const;

export type Level = (typeof levels)[number];
export type LevelKey = Level['key'];
export const isLevelKey = (v: unknown): v is LevelKey => levels.some((l) => l.key === v);

/** Badge colours per level. */
export const levelTone: Record<LevelKey, string> = {
	basic: 'bg-[#e7e3da] text-[#4f4a40]',
	bronze: 'bg-[#f3e3d3] text-[#8a5a2b]',
	silver: 'bg-slate-100 text-slate-700',
	gold: 'bg-amber-100 text-amber-800'
};

/** "0–1,999 points", "10,000+ points" */
export function levelRange(l: Level) {
	const i = levels.findIndex((x) => x.key === l.key);
	const next = levels[i + 1];
	return next ? `${pts(l.min)}–${pts(next.min - 1)} points` : `${pts(l.min)}+ points`;
}

const levelReached = (points: number): Level =>
	[...levels].reverse().find((l) => points >= l.min) ?? levels[0];

/** How an admin's choice is stored: the level, and the one points had reached at the time. */
export const levelChoice = (level: LevelKey, points: number) =>
	`${level}:${levelReached(points).key}`;

/**
 * A member's level: the one their points have reached, unless an admin moved them (up or
 * down). The admin's choice holds until their points reach a new level above it; from then
 * on the level follows their points again. `next` is the level their points reach next.
 */
export function levelFor(points: number, override?: string | null) {
	const reached = levelReached(points);
	const [key, from] = (override ?? '').split(':');
	const chosen = levels.find((l) => l.key === key);
	// Choices saved before `from` was recorded count as made at the lowest level.
	const fromMin = levels.find((l) => l.key === from)?.min ?? 0;
	const outgrown = !!chosen && reached.min > chosen.min && reached.min > fromMin;
	const set = outgrown ? undefined : chosen;
	const level = set ?? reached;
	const next = levels.find((l) => l.min > points && l.min > level.min);
	return { level, manual: !!set, next, toNext: next ? next.min - points : 0 };
}

/**
 * What members can spend their points on, cheapest first. Requests keep the name and cost
 * they were made at, so changing this list doesn't touch them.
 */
export const rewards = [
	{
		key: 'event-discount',
		label: 'Event Fee Discount',
		cost: 1_000,
		hint: 'A discount on a forum event’s fee'
	},
	{
		key: 'insta-promotion',
		label: 'Business Promotion on SEF Insta',
		cost: 2_000,
		hint: 'Your business featured on the SEF Instagram page'
	},
	{
		key: 'merchandise',
		label: 'SEF Premium Merchandise',
		cost: 2_000,
		hint: 'Premium merchandise from the forum'
	},
	{
		key: 'podcast',
		label: 'Podcast Video Slot',
		cost: 3_000,
		hint: 'A video slot on the forum’s podcast'
	},
	{
		key: 'brand-reel',
		label: 'Brand Promotion Reel',
		cost: 4_000,
		hint: 'A reel promoting your brand'
	},
	{
		key: 'event-stall',
		label: 'Event Stall (Preferred Slot)',
		cost: 5_000,
		hint: 'A stall at a forum event, in a preferred slot'
	},
	{
		key: 'business-retreat',
		label: 'Business Retreat (2N 3D) Entry',
		cost: 8_000,
		hint: 'Entry to a business retreat: 2 nights, 3 days'
	},
	{
		key: 'yercaud-stay',
		label: 'Yercaud Stay (1 Night, 2A + 1K)',
		cost: 10_000,
		hint: 'One night in Yercaud for 2 adults and 1 child'
	}
] as const;

export type Reward = (typeof rewards)[number];
export const rewardByKey = (key: string): Reward | undefined => rewards.find((r) => r.key === key);

export const redemptionStatus = {
	pending: 'Waiting for approval',
	approved: 'Approved',
	rejected: 'Not approved',
	cancelled: 'Cancelled'
} as const;

export type RedemptionStatus = keyof typeof redemptionStatus;

/** "3,250" */
export const pts = (n: number) => n.toLocaleString('en-IN');

/** The cheapest reward the member can't redeem yet, if any. */
export const nextReward = (available: number) => rewards.find((r) => r.cost > available);

/** 1 → "1st", 12 → "12th", 23 → "23rd" */
export function ordinal(n: number) {
	const teen = n % 100 >= 11 && n % 100 <= 13;
	return n + (teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
}
