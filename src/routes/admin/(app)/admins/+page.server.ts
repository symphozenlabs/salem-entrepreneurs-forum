import { fail } from '@sveltejs/kit';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { APIError } from 'better-auth/api';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { adminAccess, user } from '#lib/server/db/schema.ts';
import { auth, createAccount, MAX_PASSWORD, MIN_PASSWORD } from '#lib/server/auth.ts';
import { isEmail } from '#lib/server/admin.ts';
import { accessOf } from '#lib/server/admin-access.ts';
import { isAdminSection, type AdminSection } from '#lib/adminSections.ts';

export const load: PageServerLoad = async ({ locals }) => {
	const myAccess = await accessOf(locals.user!.id);
	// Sub admins only see their own account here.
	if (myAccess) return { full: false as const, admins: [] };
	const rows = await db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			createdAt: user.createdAt,
			sections: adminAccess.sections
		})
		.from(user)
		.leftJoin(adminAccess, eq(adminAccess.userId, user.id))
		.where(eq(user.role, 'admin'))
		.orderBy(asc(user.createdAt));
	return {
		full: true as const,
		admins: rows.map(({ sections, ...a }) => ({
			...a,
			// null = full access
			access: Array.isArray(sections) ? (sections as string[]).filter(isAdminSection) : null
		}))
	};
};

/** The access chosen on a form: null for full access, else the ticked sections. */
function chosenAccess(data: FormData): AdminSection[] | null | { error: string } {
	if (data.get('level') !== 'limited') return null;
	const sections = [...new Set(data.getAll('sections').map(String))].filter(isAdminSection);
	return sections.length ? sections : { error: 'Tick at least one section they can manage.' };
}

/** Admins with full access, who can manage the site's admins. */
async function fullAdminIds() {
	const rows = await db
		.select({ id: user.id })
		.from(user)
		.leftJoin(adminAccess, eq(adminAccess.userId, user.id))
		.where(and(eq(user.role, 'admin'), isNull(adminAccess.userId)));
	return rows.map((r) => r.id);
}

const onlyFull = () => fail(403, { error: 'Only an admin with full access can do that.' });

const field = (data: FormData, key: string) => String(data.get(key) ?? '').trim();

export const actions: Actions = {
	add: async ({ request, locals }) => {
		if (await accessOf(locals.user!.id)) return onlyFull();
		const data = await request.formData();
		const name = field(data, 'name');
		const email = field(data, 'email').toLowerCase();
		const password = String(data.get('password') ?? '');
		const values = { name, email };

		if (!name) return fail(400, { add: { ...values, error: 'Enter their name.' } });
		if (!isEmail(email))
			return fail(400, { add: { ...values, error: 'Enter a valid email address.' } });
		if (password.length < MIN_PASSWORD)
			return fail(400, {
				add: { ...values, error: `Use a password of at least ${MIN_PASSWORD} characters.` }
			});

		const [existing] = await db.select({ role: user.role }).from(user).where(eq(user.email, email));
		if (existing?.role === 'admin')
			return fail(400, { add: { ...values, error: 'That person is already an admin.' } });
		if (existing)
			return fail(400, {
				add: {
					...values,
					error: 'That email belongs to a member. Use a different email for their admin login.'
				}
			});
		const access = chosenAccess(data);
		if (access && 'error' in access) return fail(400, { add: { ...values, error: access.error } });
		const created = await createAccount({ name, email, password, role: 'admin' });
		if (access) await db.insert(adminAccess).values({ userId: created.id, sections: access });
		return { add: { ok: true, email, limited: !!access } };
	},

	remove: async ({ request, locals }) => {
		if (await accessOf(locals.user!.id)) return onlyFull();
		const id = field(await request.formData(), 'id');
		if (id === locals.user!.id)
			return fail(400, { remove: { error: 'You can’t remove yourself.' } });
		const full = await fullAdminIds();
		if (full.length <= 1 && full.includes(id))
			return fail(400, {
				remove: { error: 'There must always be at least one full-access admin.' }
			});
		// Deleting the user also signs them out (sessions and logins cascade).
		const removed = await db
			.delete(user)
			.where(and(eq(user.id, id), eq(user.role, 'admin')))
			.returning({ id: user.id });
		if (!removed.length) return fail(404, { remove: { error: 'That admin no longer exists.' } });
		return { remove: { ok: true } };
	},

	access: async ({ request, locals }) => {
		if (await accessOf(locals.user!.id)) return onlyFull();
		const data = await request.formData();
		const id = field(data, 'id');
		if (id === locals.user!.id)
			return fail(400, { access: { id, error: 'You can’t change your own access.' } });
		const [target] = await db
			.select({ id: user.id })
			.from(user)
			.where(and(eq(user.id, id), eq(user.role, 'admin')));
		if (!target) return fail(404, { access: { id, error: 'That admin no longer exists.' } });
		const access = chosenAccess(data);
		if (access && 'error' in access) return fail(400, { access: { id, error: access.error } });
		if (access === null) await db.delete(adminAccess).where(eq(adminAccess.userId, id));
		else {
			const full = await fullAdminIds();
			if (full.length <= 1 && full.includes(id))
				return fail(400, {
					access: { id, error: 'There must always be at least one full-access admin.' }
				});
			await db
				.insert(adminAccess)
				.values({ userId: id, sections: access, updatedAt: new Date() })
				.onConflictDoUpdate({
					target: adminAccess.userId,
					set: { sections: access, updatedAt: new Date() }
				});
		}
		return { access: { id, ok: true } };
	},

	password: async ({ request }) => {
		const data = await request.formData();
		const currentPassword = String(data.get('current') ?? '');
		const newPassword = String(data.get('new') ?? '');
		if (newPassword.length < MIN_PASSWORD)
			return fail(400, {
				password: { error: `Use a password of at least ${MIN_PASSWORD} characters.` }
			});
		if (newPassword.length > MAX_PASSWORD)
			return fail(400, { password: { error: `Keep it under ${MAX_PASSWORD} characters.` } });
		if (newPassword !== String(data.get('confirm') ?? ''))
			return fail(400, { password: { error: 'The two new passwords don’t match.' } });
		try {
			await auth.api.changePassword({
				body: { currentPassword, newPassword, revokeOtherSessions: true },
				headers: request.headers
			});
		} catch (e) {
			if (e instanceof APIError)
				return fail(400, { password: { error: 'Your current password is wrong.' } });
			throw e;
		}
		return { password: { ok: true } };
	}
};
