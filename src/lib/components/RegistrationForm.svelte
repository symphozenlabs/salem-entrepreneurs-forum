<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { BadgeCheck } from '@lucide/svelte';
	import { rupees } from '#lib/content.ts';
	import { benefitLines } from '#lib/events.ts';
	import { activeForum } from '#lib/forum.svelte.ts';
	import { shrinkImageInput } from '#lib/image.ts';
	import type { FormField } from '#lib/forms.ts';
	import type { PaymentInfo } from '#lib/membership.ts';
	import FormFields from '#lib/components/FormFields.svelte';
	import PaymentPanel from '#lib/components/PaymentPanel.svelte';

	type Props = {
		event: {
			slug: string;
			fee: number;
			memberFee: number | null;
			feeDetails: string | null;
			memberFeeDetails: string | null;
			memberChoice: boolean;
		};
		fields: FormField[];
		isMember: boolean;
		prefill: { name: string; email: string; phone: string } | null;
		seatsLeft: number | null;
		payment: PaymentInfo | null;
		note: string;
		/** The payment QR for each ticket's price. */
		qrs: { regular: string | null; member: string | null };
		values: Record<string, string | string[]>;
		errors: Record<string, string>;
		/** Member portal: name, email and phone come from the profile and aren't asked for. */
		portal?: boolean;
		/** Called once the registration is saved, e.g. to scroll the thank-you into view. */
		onsuccess?: () => void;
	};
	let {
		event: e,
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
	/** With a member fee, members choose a ticket; everyone else gets the regular entry. */
	const hasTiers = $derived(e.memberFee !== null);
	const short = $derived(activeForum().brand.short);
	// Seeded once from the page (and from a submission that needs fixing), then the person's choice.
	let memberAnswer = $state(untrack(() => (isMember ? 'yes' : String(values.memberAnswer ?? ''))));
	let ticket = $state(untrack(() => String(values.ticket ?? (isMember ? 'member' : 'regular'))));
	const asMember = $derived(hasTiers && (isMember || memberAnswer === 'yes'));
	const chosen = $derived(
		asMember && (!e.memberChoice || ticket === 'member') ? 'member' : 'regular'
	);
	const price = $derived(chosen === 'member' ? (e.memberFee ?? e.fee) : e.fee);
	const qrSvg = $derived(chosen === 'member' ? qrs.member : qrs.regular);
	const included = $derived(benefitLines(chosen === 'member' ? e.memberFeeDetails : e.feeDetails));
	const tiers = $derived([
		{ key: 'regular', label: 'Entry', price: e.fee, items: benefitLines(e.feeDetails) },
		{
			key: 'member',
			label: 'Member package',
			price: e.memberFee ?? 0,
			items: benefitLines(e.memberFeeDetails)
		}
	]);
	const money = (n: number) => (n ? rupees(n) : 'Free');
</script>

<div bind:this={root} class="grid gap-14 lg:grid-cols-[7fr_4fr]">
	<form
		method="POST"
		enctype="multipart/form-data"
		use:enhance={() => {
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
		{#if hasTiers}
			{#if !isMember}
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
									onchange={() => (ticket = v === 'yes' ? 'member' : 'regular')}
								/>
								{l}
							</label>
						{/each}
					</div>
				</fieldset>
			{/if}
			{#if asMember}
				<fieldset class="sm:col-span-2">
					<legend class="field-label"
						>{e.memberChoice ? 'Choose your ticket *' : 'Your ticket'}</legend
					>
					<div class="mt-2 grid gap-3 sm:grid-cols-2">
						{#each e.memberChoice ? tiers : tiers.filter((t) => t.key === 'member') as t (t.key)}
							<label
								class="flex cursor-pointer flex-col rounded-lg border p-4 transition-colors {ticket ===
								t.key
									? 'border-brass-500 bg-brass-200/30'
									: 'border-ink-900/15 bg-white hover:border-brass-400'}"
							>
								<span class="flex items-center justify-between gap-3">
									<span class="flex items-center gap-2 font-semibold">
										{#if e.memberChoice}<input
												type="radio"
												name="ticket"
												value={t.key}
												bind:group={ticket}
											/>{:else}<input type="hidden" name="ticket" value="member" />{/if}
										{t.label}
									</span>
									<span class="display text-2xl">{money(t.price)}</span>
								</span>
								{#if t.items.length}
									<ul class="mt-2 space-y-0.5 pl-6 text-sm text-ink-800">
										{#each t.items as item, i (i)}<li>✓ {item}</li>{/each}
									</ul>
								{/if}
							</label>
						{/each}
					</div>
					{#if !isMember && chosen === 'member'}
						<p class="mt-2 text-xs text-stone-muted">
							We’ll check your membership using the mobile number or email above.
						</p>
					{/if}
					{#if errors.ticket}<p class="field-error">{errors.ticket}</p>{/if}
				</fieldset>
			{:else}
				<input type="hidden" name="ticket" value="regular" />
			{/if}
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
				disabled={busy}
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
			{#if chosen === 'member'}
				<p class="text-sm text-emerald-800">
					Member package (regular entry {money(e.fee)}).
				</p>
			{:else if hasTiers && !asMember}
				<p class="text-sm text-stone-muted">
					Members can choose the member package ({money(e.memberFee ?? 0)}) — answer “Yes” above.
				</p>
			{/if}
		{:else}
			<div class="rounded-[2px] bg-ink-900 p-7 text-ivory-100">
				<p class="eyebrow text-brass-300">Entry</p>
				<p class="display text-brass-gradient mt-4 text-5xl">Free</p>
				{#if chosen === 'member' && e.fee > 0}
					<p class="mt-2 text-sm text-emerald-300">Free for members (regular {rupees(e.fee)}).</p>
				{/if}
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
