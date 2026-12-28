// The leaderboard as a PDF, made in the admin's browser. Each A4 page is drawn on a canvas and
// placed in the PDF as a picture, so names in any script (Tamil included) and the forum's own
// fonts come out right without shipping a PDF library or font files.
import { pts } from '#lib/loyalty.ts';

export type LeaderboardRow = {
	rank: number;
	memberNumber: string;
	name: string;
	business: string;
	hub: string;
	level: { label: string };
	points: number;
};

// A4 in points, drawn at 200 dpi.
const W = 595;
const H = 842;
const SCALE = 200 / 72;
const MARGIN = 40;
const ROW = 24;
const DISPLAY = `'Fraunces Variable', serif`;
const SANS = `'Manrope Variable', sans-serif`;
const INK = '#0c1626';
const MUTED = '#6b675e';
const BRASS = '#8e6424';

const columns = [
	{ label: 'Rank', x: MARGIN + 8, w: 30 },
	{ label: 'Member', x: MARGIN + 42, w: 138 },
	{ label: 'Member no.', x: MARGIN + 188, w: 62 },
	{ label: 'Business', x: MARGIN + 256, w: 102 },
	{ label: 'Hub', x: MARGIN + 364, w: 56 },
	{ label: 'Level', x: MARGIN + 426, w: 34 }
];
const RIGHT = W - MARGIN - 8;

/** Text cut to fit a width, by whole characters so no script is broken mid-letter. */
function fit(c: CanvasRenderingContext2D, text: string, width: number) {
	if (c.measureText(text).width <= width) return text;
	const letters = [...new Intl.Segmenter().segment(text)].map((s) => s.segment);
	while (letters.length && c.measureText(letters.join('').trimEnd() + '…').width > width)
		letters.pop();
	return letters.join('').trimEnd() + '…';
}

const image = (src: string) =>
	new Promise<HTMLImageElement | null>((done) => {
		const img = new Image();
		img.onload = () => done(img);
		img.onerror = () => done(null);
		img.src = src;
	});

export async function leaderboardPdf(rows: LeaderboardRow[], date: string) {
	const [logo] = await Promise.all([
		image('/brand/logo-ink.png'),
		document.fonts.load(`600 24px ${DISPLAY}`),
		document.fonts.load(`600 10px ${SANS}`),
		document.fonts.load(`400 10px ${SANS}`)
	]);

	// The first page has the heading; the rest start with the column names.
	const top = (page: number) => (page === 0 ? 136 : MARGIN);
	const room = (page: number) => Math.floor((H - 48 - top(page) - ROW) / ROW);
	const chunks: LeaderboardRow[][] = [];
	for (let i = 0; i < rows.length || !chunks.length;) {
		const n = room(chunks.length);
		chunks.push(rows.slice(i, i + n));
		i += n;
	}

	const pages: { jpeg: Uint8Array; width: number; height: number }[] = [];
	for (const [p, chunk] of chunks.entries()) {
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(W * SCALE);
		canvas.height = Math.round(H * SCALE);
		const c = canvas.getContext('2d')!;
		c.scale(SCALE, SCALE);
		c.fillStyle = '#fff';
		c.fillRect(0, 0, W, H);
		c.textBaseline = 'middle';

		if (p === 0) {
			if (logo) {
				const h = 44;
				const w = (logo.naturalWidth / logo.naturalHeight) * h;
				c.drawImage(logo, W - MARGIN - w, 36, w, h);
			}
			c.fillStyle = INK;
			c.font = `600 26px ${DISPLAY}`;
			c.fillText('Member leaderboard', MARGIN, 56);
			c.fillStyle = MUTED;
			c.font = `400 10px ${SANS}`;
			c.fillText(
				`${rows.length} member${rows.length === 1 ? '' : 's'}, ranked by all loyalty points earned`,
				MARGIN,
				82
			);
			c.fillText(`As on ${date}`, MARGIN, 98);
		}

		let y = top(p);
		c.fillStyle = INK;
		c.fillRect(MARGIN, y, W - 2 * MARGIN, ROW);
		c.fillStyle = '#fff';
		c.font = `600 9px ${SANS}`;
		for (const col of columns) c.fillText(col.label, col.x, y + ROW / 2);
		c.textAlign = 'right';
		c.fillText('Points', RIGHT, y + ROW / 2);
		c.textAlign = 'left';
		y += ROW;

		for (const r of chunk) {
			const mid = y + ROW / 2;
			if (r.rank <= 3) {
				c.fillStyle = '#f7ecd3';
				c.fillRect(MARGIN, y, W - 2 * MARGIN, ROW);
			}
			c.fillStyle = '#e4e0d6';
			c.fillRect(MARGIN, y + ROW - 0.5, W - 2 * MARGIN, 0.5);
			const cells = [String(r.rank), r.name, r.memberNumber, r.business, r.hub, r.level.label];
			cells.forEach((text, i) => {
				c.font = `${i < 2 ? 600 : 400} ${i < 2 ? 10 : 9}px ${SANS}`;
				c.fillStyle = i === 0 && r.rank <= 3 ? BRASS : i < 2 ? INK : MUTED;
				c.fillText(fit(c, text, columns[i].w), columns[i].x, mid);
			});
			c.textAlign = 'right';
			c.font = `600 10px ${SANS}`;
			c.fillStyle = INK;
			c.fillText(pts(r.points), RIGHT, mid);
			c.textAlign = 'left';
			y += ROW;
		}

		c.font = `400 8px ${SANS}`;
		c.fillStyle = MUTED;
		c.fillText('Meet. Learn. Collaborate. Grow.', MARGIN, H - 26);
		c.textAlign = 'right';
		c.fillText(`Page ${p + 1} of ${chunks.length}`, W - MARGIN, H - 26);

		const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
		if (!blob) throw new Error('Could not draw the page');
		pages.push({
			jpeg: new Uint8Array(await blob.arrayBuffer()),
			width: canvas.width,
			height: canvas.height
		});
	}
	return pdfOfImages(pages);
}

/** A minimal PDF with one full-page JPEG per A4 page. */
function pdfOfImages(pages: { jpeg: Uint8Array; width: number; height: number }[]) {
	const encoder = new TextEncoder();
	const parts: Uint8Array<ArrayBuffer>[] = [];
	const offsets: number[] = [];
	let size = 0;
	const add = (data: string | Uint8Array) => {
		const bytes = typeof data === 'string' ? encoder.encode(data) : new Uint8Array(data);
		parts.push(bytes);
		size += bytes.length;
	};
	const object = (id: number, dict: string, stream?: string | Uint8Array) => {
		offsets[id] = size;
		add(`${id} 0 obj\n${dict}\n`);
		if (stream !== undefined) {
			add('stream\n');
			add(stream);
			add('\nendstream\n');
		}
		add('endobj\n');
	};

	// Objects: 1 catalog, 2 page tree, then page, drawing and picture for every page.
	const first = (i: number) => 3 + i * 3;
	add('%PDF-1.4\n');
	object(1, '<< /Type /Catalog /Pages 2 0 R >>');
	const kids = pages.map((_, i) => `${first(i)} 0 R`).join(' ');
	object(2, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
	pages.forEach((p, i) => {
		const id = first(i);
		object(
			id,
			`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${id + 1} 0 R /Resources << /XObject << /P ${id + 2} 0 R >> >> >>`
		);
		const draw = `q ${W} 0 0 ${H} 0 0 cm /P Do Q`;
		object(id + 1, `<< /Length ${draw.length} >>`, draw);
		object(
			id + 2,
			`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`,
			p.jpeg
		);
	});
	const xref = size;
	add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
	for (let id = 1; id < offsets.length; id++)
		add(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
	add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
	return new Blob(parts, { type: 'application/pdf' });
}
