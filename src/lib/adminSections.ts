// The parts of the admin a sub admin can be given. Admins with full access (no list) can
// do everything, including managing other admins.

export const adminSections = [
	{
		key: 'applications',
		label: 'Applications',
		paths: ['/admin/applications', '/admin/application-photo']
	},
	{ key: 'members', label: 'Members & posters', paths: ['/admin/members'] },
	{ key: 'payments', label: 'Payments', paths: ['/admin/payments'] },
	{ key: 'events', label: 'Events & registrations', paths: ['/admin/events'] },
	{ key: 'points', label: 'Loyalty points', paths: ['/admin/points'] },
	{ key: 'enquiries', label: 'Enquiries', paths: ['/admin/enquiries'] },
	{ key: 'membership', label: 'Membership & payment settings', paths: ['/admin/membership'] },
	{ key: 'categories', label: 'Categories', paths: ['/admin/categories'] },
	{ key: 'features', label: 'Member features', paths: ['/admin/features'] }
] as const;

export type AdminSection = (typeof adminSections)[number]['key'];
/** null = full access. */
export type AdminAccess = AdminSection[] | null;

export const isAdminSection = (v: unknown): v is AdminSection =>
	adminSections.some((s) => s.key === v);

const under = (path: string, root: string) => path === root || path.startsWith(root + '/');

/**
 * Whether an admin may open this admin path. The dashboard and their own account (on the
 * Admins page) are open to every admin; payment screenshots go with Payments or Events.
 */
export function mayOpen(access: AdminAccess, path: string) {
	if (access === null) return true;
	if (path === '/admin' || under(path, '/admin/admins')) return true;
	if (under(path, '/admin/proof')) return access.includes('payments') || access.includes('events');
	const section = adminSections.find((s) => s.paths.some((p) => under(path, p)));
	return !!section && access.includes(section.key);
}

/** Which section a nav link belongs to; undefined for links every admin sees. */
export const sectionOf = (href: string) =>
	adminSections.find((s) => s.paths.some((p) => under(href, p)))?.key;
