<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { BadgeCheck } from '@lucide/svelte';
	import { rupees } from '#lib/content.ts';
	import { benefitLines } from '#lib/events.ts';
	import { ticketPrice, type Ticket } from '#lib/tickets.ts';
	import { activeForum } from '#lib/forum.svelte.ts';
	import { shrinkImageInput } from '#lib/image.ts';
	import type { FormField } from '#lib/forms.ts';
	import type { PaymentInfo } from '#lib/membership.ts';
	import FormFields from '#lib/components/FormFields.svelte';
	import PaymentPanel from '#lib/components/PaymentPanel.svelte';

	type Props = {
		event: { slug: string; askMember: boolean };
		tickets: Ticket[];
		/** Whether the event has coupon codes (the codes themselves never reach the page). */
		hasCoupons: boolean;
		fields: FormField[];
		isMember: boolean;
		prefill: { name: string; email: string; phone: string } | null;
		seatsLeft: number | null;
		payment: PaymentInfo | null;
		note: string;
		/** The payment QR for each ticket's price. */
		qrs: Record<string, string | null>;
		values: Record<string, string | string[]>;
		errors: Record<string, string>;
		/** Member portal: name, email and phone come from the profile and aren't asked for. */
		portal?: boolean;
		/** Called once the registration is saved, e.g. to scroll the thank-you into view. */
		onsuccess?: () => void;
	};
	let {
		event: e,
		tickets,
		hasCoupons,
		fields,
		isMember,
		prefill,
		seatsLeft,
		payment,
		note,
		qrs,
		values,
		errors,
		portal = false,
		onsuccess
	}: Props = $props();

	let busy = $state(false);
	let proofNote = $state('');
	let root: HTMLElement;

	const val = (k: 'name' | 'email' | 'phone') => String(values[k] ?? prefill?.[k] ?? '');
	const short = $derived(activeForum().brand.short);

	// Seeded once from the page (and from a submission that needs fixing), then the person's choice.
	let ticketId = $state(
		untrack(() => String(values.ticket ?? (tickets.length === 1 ? tickets[0].id : '')))
	);
	let memberAnswer = $state(untrack(() => (isMember ? 'yes' : String(values.memberAnswer ?? ''))));
	const ticket = $derived(tickets.find((t) => t.id === ticketId));

	// ---- Coupon: offered to members, and checked by the server before it counts. ----
	const offerCoupon = $derived(
		e.askMember && hasCoupons && memberAnswer === 'yes' && !!ticket && ticket.price > 0
	);
	type Quote = { code: string; discount: number; amount: number; qrSvg: string | null };
	let typed = $state('');
	let quote = $state.raw<(Quote & { ticketId: string }) | null>(null);
	let couponProblem = $state('');
	let checking = $state(false);
	// A quote only counts for the ticket it was worked out for.
	const applied = $derived(offerCoupon && quote?.ticketId === ticketId ? quote : null);
	const price = $derived(applied ? applied.amount : (ticket?.price ?? 0));
	const qrSvg = $derived(applied ? applied.qrSvg : (qrs[ticketId] ?? null));
	const included = $derived(benefitLines(ticket?.details));

	async function applyCoupon(code: string) {
		couponProblem = '';
		quote = null;
		if (!code.trim()) {
			couponProblem = 'Enter your coupon code.';
			return;
		}
		const forTicket = ticketId;
		checking = true;
		try {
			const res = await fetch(`/events/${e.slug}/coupon`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ ticket: forTicket, code })
			});
			const r = (await res.json()) as Quote & { error?: string; message?: string };
			if (forTicket !== ticketId) return;
			if (res.ok) quote = { ...r, ticketId: forTicket };
			else couponProblem = r.error ?? 'The coupon couldn’t be checked. Please try again.';
		} catch {
			couponProblem = 'The coupon couldn’t be checked. Check your connection and try again.';
		} finally {
			checking = false;
		}
	}
	/** Keeps a coupon that's already applied when they switch to another ticket. */
	function ticketChanged() {
		const code = quote?.code;
		couponProblem = '';
		if (code && ticket && ticket.price > 0) applyCoupon(code);
	}
	function removeCoupon() {
		quote = null;
		typed = '';
		couponProblem = '';
	}
</script>

<div bind:this={root} class="grid gap-14 lg:grid-cols-[7fr_4fr]">
	<form
		method="POST"
		enctype="multipart/form-data"
		use:enhance={({ cancel }) => {
			// A code that was typed but never applied would silently cost them the discount.
			if (offerCoupon && !applied && typed.trim()) {
				couponProblem = 'Press Apply to use this coupon, or clear the box.';
				document.getElementById('coupon-code')?.focus();
				return cancel();
			}
			busy = true;
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = false;
				await tick();
				if (result.type === 'success') onsuccess?.();
				else root?.querySelector('.field-error, [role=alert]')?.scrollIntoView({ block: 'center' });
			};
		}}
		class="grid content-start gap-x-8 gap-y-6 sm:grid-cols-2"
	>
		{#if portal && prefill}
			<div class="rounded-lg border border-ink-900/10 bg-white p-5 sm:col-span-2">
				<p class="text-xs tracking-wide text-stone-muted uppercase">Registering as</p>
				<p class="mt-1 flex flex-wrap items-center gap-2 font-semibold">
					{prefill.name}
					{#if isMember}
						<span
							class="inline-flex items-center gap-1 rounded-full bg-ink-900 px-2 py-0.5 text-[0.7rem] text-brass-200"
							><BadgeCheck class="size-3" /> Member</span
						>
					{/if}
				</p>
				<p class="mt-1 text-sm text-stone-muted">{prefill.email} · {prefill.phone}</p>
				<p class="mt-2 text-xs text-stone-muted">
					From your profile — <a href="/member/profile" class="text-brass-600 hover:underline"
						>edit it</a
					> if something’s changed.
				</p>
				{#if errors.name || errors.email || errors.phone}
					<p class="field-error">{errors.name ?? errors.email ?? errors.phone}</p>
				{/if}
			</div>
		{:else}
			<div class="sm:col-span-2">
				<h2 class="display text-3xl text-ink-900">Your details</h2>
				{#if isMember}<p class="mt-2 text-sm text-stone-muted">
						Filled in from your member profile.
					</p>{/if}
			</div>
			<label class="block">
				<span class="field-label">Full name *</span>
				<input name="name" required autocomplete="name" value={val('name')} class="field-input" />
				{#if errors.name}<p class="field-error">{errors.name}</p>{/if}
			</label>
			<label class="block">
				<span class="field-label">Email *</span>
				<input
					name="email"
					type="email"
					required
					autocomplete="email"
					value={val('email')}
					class="field-input"
				/>
				{#if errors.email}<p class="field-error">{errors.email}</p>{/if}
			</label>
			<label class="block">
				<span class="field-label">Mobile / WhatsApp *</span>
				<input
					name="phone"
					type="tel"
					required
					autocomplete="tel"
					value={val('phone')}
					class="field-input"
				/>
				{#if errors.phone}<p class="field-error">{errors.phone}</p>{/if}
			</label>
		{/if}
		{#if tickets.length > 1}
			<fieldset class="sm:col-span-2">
				<legend class="field-label">Choose your ticket *</legend>
				<div class="mt-2 grid gap-3 sm:grid-cols-2">
					{#each tickets as t (t.id)}
						{@const items = benefitLines(t.details)}
						<label
							class="flex cursor-pointer flex-col rounded-lg border p-4 transition-colors {ticketId ===
							t.id
								? 'border-brass-500 bg-brass-200/30'
								: 'border-ink-900/15 bg-white hover:border-brass-400'}"
						>
							<span class="flex items-start justify-between gap-3">
								<span class="flex min-w-0 items-start gap-2 font-semibold">
									<input
										type="radio"
										name="ticket"
										value={t.id}
										required
										bind:group={ticketId}
										onchange={ticketChanged}
										class="mt-1"
									/>
									<span class="break-words">{t.name}</span>
								</span>
								<span class="display shrink-0 text-2xl">{ticketPrice(t.price)}</span>
							</span>
							{#if items.length}
								<ul class="mt-2 space-y-0.5 pl-6 text-sm text-ink-800">
									{#each items as item, i (i)}<li>✓ {item}</li>{/each}
								</ul>
							{/if}
						</label>
					{/each}
				</div>
				{#if errors.ticket}<p class="field-error">{errors.ticket}</p>{/if}
			</fieldset>
		{:else}
			<input type="hidden" name="ticket" value={ticketId} />
		{/if}

		{#if e.askMember && !isMember}
			<fieldset class="sm:col-span-2">
				<legend class="field-label">Are you an {short} member? *</legend>
				<div class="mt-2 flex gap-6 text-sm">
					{#each [['yes', 'Yes'], ['no', 'No']] as [v, l] (v)}
						<label class="flex items-center gap-2">
							<input
								type="radio"
								name="memberAnswer"
								value={v}
								required
								bind:group={memberAnswer}
							/>
							{l}
						</label>
					{/each}
				</div>
				{#if errors.memberAnswer}<p class="field-error">{errors.memberAnswer}</p>{/if}
			</fieldset>
		{/if}
		{#if offerCoupon}
			<div class="sm:col-span-2">
				{#if applied}
					<input type="hidden" name="coupon" value={applied.code} />
					<p
						class="flex flex-wrap items-center justify-between gap-3 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
						role="status"
					>
						<span
							>Coupon <span class="font-mono font-semibold">{applied.code}</span> applied —
							{rupees(applied.discount)} off.</span
						>
						<button type="button" onclick={removeCoupon} class="font-semibold underline"
							>Remove</button
						>
					</p>
				{:else}
					<label class="field-label" for="coupon-code"
						>Coupon code <span class="font-normal text-stone-muted">(optional)</span></label
					>
					<div class="mt-1.5 flex max-w-sm gap-2">
						<input
							id="coupon-code"
							bind:value={typed}
							maxlength="24"
							autocomplete="off"
							autocapitalize="characters"
							onkeydown={(ev) => {
								if (ev.key !== 'Enter') return;
								ev.preventDefault();
								applyCoupon(typed);
							}}
							class="field-input !mt-0 min-w-0 flex-1 font-mono uppercase"
						/>
						<button
							type="button"
							disabled={checking}
							onclick={() => applyCoupon(typed)}
							class="btn-quiet">{checking ? 'Checking…' : 'Apply'}</button
						>
					</div>
				{/if}
				{#if couponProblem || errors.coupon}<p class="field-error" role="alert">
						{couponProblem || errors.coupon}
					</p>{/if}
			</div>
		{/if}

		<FormFields {fields} {values} {errors} />

		{#if price > 0}
			<h2 class="display mt-4 text-3xl text-ink-900 sm:col-span-2">Your payment</h2>
			<label class="block">
				<span class="field-label">UPI transaction ID (UTR) *</span>
				<input
					name="utr"
					required
					autocomplete="off"
					value={String(values.utr ?? '')}
					placeholder="e.g. 412345678901"
					class="field-input font-mono"
				/>
				{#if errors.utr}<p class="field-error">{errors.utr}</p>{:else}<p
						class="mt-1.5 text-xs text-stone-muted"
					>
						On the payment receipt in your UPI app
					</p>{/if}
			</label>
			<label class="block">
				<span class="field-label"
					>Payment screenshot <span class="font-normal text-stone-muted">(optional)</span></span
				>
				<input
					name="proof"
					type="file"
					accept="image/jpeg,image/png,image/webp"
					onchange={async (ev) =>
						(proofNote = (await shrinkImageInput(ev.currentTarget, 1400))?.note ?? '')}
					class="mt-1.5 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-ink-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-ivory-50"
				/>
				{#if errors.proof}<p class="field-error">{errors.proof}</p>{:else if proofNote}<p
						class="mt-1.5 text-xs text-stone-muted"
					>
						{proofNote}
					</p>{/if}
			</label>
		{/if}

		<!-- Honeypot: hidden from people, filled in by bots -->
		<input name="company_url" tabindex="-1" autocomplete="off" class="hidden" aria-hidden="true" />

		<div class="sm:col-span-2">
			{#if errors.form}<p class="field-error mb-4" role="alert">{errors.form}</p>{/if}
			<button
				disabled={busy || checking}
				class="rounded-full bg-ink-900 px-10 py-4 text-sm font-semibold tracking-wide text-ivory-100 transition-colors hover:bg-ink-700 disabled:opacity-60"
			>
				{busy
					? 'Registering…'
					: price > 0
						? 'Submit registration & payment'
						: 'Submit registration'}
			</button>
			{#if Object.keys(errors).length && !errors.form}<p class="field-error mt-3" role="alert">
					Please fix the highlighted fields.
				</p>{/if}
		</div>
	</form>

	<aside class="order-first h-fit space-y-4 lg:sticky lg:top-28 lg:order-none">
		{#if included.length}
			<div class="rounded-lg border border-ink-900/10 bg-white p-5">
				<p class="text-xs font-semibold tracking-wide text-brass-600 uppercase">
					Your registration includes
				</p>
				<ul class="mt-2 space-y-1.5 text-sm text-ink-800">
					{#each included as item, i (i)}
						<li class="flex gap-2">
							<span class="mt-[0.45rem] size-1.5 shrink-0 rounded-full bg-brass-400"></span>{item}
						</li>
					{/each}
				</ul>
			</div>
		{/if}
		{#if price > 0 && payment}
			<PaymentPanel {payment} amount={price} {note} {qrSvg} />
			{#if applied}
				<p class="text-sm text-emerald-800">
					{rupees(ticket?.price ?? 0)} less {rupees(applied.discount)} with your coupon.
				</p>
			{/if}
		{:else if !ticket}
			<div class="rounded-[2px] bg-ink-900 p-7 text-ivory-100">
				<p class="eyebrow text-brass-300">Payment</p>
				<p class="mt-4 text-sm text-ivory-200/70">
					Choose your ticket to see the amount and the UPI code.
				</p>
			</div>
		{:else}
			<div class="rounded-[2px] bg-ink-900 p-7 text-ivory-100">
				<p class="eyebrow text-brass-300">{ticket.name}</p>
				<p class="display text-brass-gradient mt-4 text-5xl">Free</p>
				<p class="mt-4 text-sm text-ivory-200/70">
					Your seat is confirmed as soon as you register.
				</p>
			</div>
		{/if}
		{#if seatsLeft !== null}
			<p class="text-sm text-stone-muted">
				{seatsLeft} seat{seatsLeft === 1 ? '' : 's'} left
			</p>
		{/if}
	</aside>
</div>
