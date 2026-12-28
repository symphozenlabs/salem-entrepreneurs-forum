type Value = string | number | null;

const parts = (d: Date) =>
	new Intl.DateTimeFormat('en-GB', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		timeZone: 'Asia/Kolkata'
	})
		.format(d)
		.split('/');

/** "28-12-2026", in India. */
export const csvDay = (d: Date) => parts(d).join('-');

/** One CSV cell. Text a spreadsheet would run as a formula is kept as plain text. */
function cell(value: Value) {
	let v = String(value ?? '');
	if (typeof value === 'string' && /^\s*[=+\-@\t\r]/.test(v)) v = `'${v}`;
	return `"${v.replace(/"/g, '""')}"`;
}

/** A table (headings first) as a download named "<name>-2026-12-28.csv". */
export function csvResponse(name: string, table: Value[][]) {
	const today = parts(new Date()).reverse().join('-');
	// The byte-order mark makes Excel read Tamil and other non-English text correctly.
	return new Response('\uFEFF' + table.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n', {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="${name}-${today}.csv"`,
			'cache-control': 'private, no-store'
		}
	});
}
