import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { adminAccess } from '#lib/server/db/schema.ts';
import { isAdminSection, type AdminAccess } from '#lib/adminSections.ts';

/** What an admin may manage: null (no row) means full access. */
export async function accessOf(userId: string): Promise<AdminAccess> {
	const [row] = await db
		.select({ sections: adminAccess.sections })
		.from(adminAccess)
		.where(eq(adminAccess.userId, userId));
	if (!row) return null;
	return Array.isArray(row.sections) ? row.sections.filter(isAdminSection) : [];
}
