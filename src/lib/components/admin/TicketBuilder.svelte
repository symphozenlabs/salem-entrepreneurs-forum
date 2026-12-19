<script lang="ts">
	import { untrack } from 'svelte';
	import { ArrowDown, ArrowUp, Plus, Trash2 } from '@lucide/svelte';
	import { MAX_TICKETS, newTicketId, type Ticket } from '#lib/tickets.ts';

	/** `value` is the tickets as JSON; submitted back in a hidden input. */
	let { value = '[]', error = '' }: { value?: string; error?: string } = $props();

	type Draft = { id: string; name: string; price: string; details: string };
	const blank = (name = '', price = ''): Draft => ({ id: newTicketId(), name, price, details: '' });

	let tickets = $state<Draft[]>(
		untrack(() => {
			try {
				const saved = JSON.parse(value) as (Omit<Ticket, 'price'> & { price: unknown })[];
				if (saved.length) return saved.map((t) => ({ ...t, price: String(t.price ?? '') }));
			} catch {
				/* start fresh */
			}
			return [blank('Entry', '0')];
		})
	);

	function move(i: number, by: number) {
		const j = i + by;
		if (j < 0 || j >= tickets.length) return;
		[tickets[i], tickets[j]] = [tickets[j], tickets[i]];
	}
</script>

<input type="hidden" name="tickets" value={JSON.stringify(tickets)} />

<div class="rounded-lg border border-ink-900/10 bg-ivory-50 p-4 sm:p-5">
	<p class="text-sm font-semibold">Ticket types</p>
	<p class="text-xs text-stone-muted">
		Everyone chooses one when they register. Name them as you like, e.g. Entry, VIP, Student. A
		price of 0 is free and confirmed straight away.
	</p>

	<ol class="mt-4 space-y-3">
		{#each tickets as t, i (t.id)}
			<li class="rounded-md border border-ink-900/10 bg-white p-4">
				<div class="grid gap-3 sm:grid-cols-[1fr_10rem]">
					<label class="block">
						<span class="field-label">Ticket name *</span>
						<input
							bind:value={t.name}
							maxlength="60"
							placeholder="e.g. VIP Pass"
							class="field-input"
						/>
					</label>
					<label class="block">
						<span class="field-label">Price (₹) *</span>
						<input bind:value={t.price} inputmode="numeric" placeholder="0" class="field-input" />
					</label>
					<label class="block sm:col-span-2">
						<span class="field-label"
							>What it includes <span class="font-normal text-stone-muted">— one per line</span
							></span
						>
						<textarea
							bind:value={t.details}
							rows="3"
							maxlength="1000"
							placeholder={'Entry to the show\nNetworking and lunch'}
							class="field-input"></textarea>
					</label>
				</div>
				<div class="mt-2 flex justify-end gap-1">
					<button
						type="button"
						onclick={() => move(i, -1)}
						disabled={i === 0}
						aria-label="Move ticket {i + 1} up"
						class="rounded p-1.5 hover:bg-ivory-100 disabled:opacity-30"
						><ArrowUp class="size-4" /></button
					>
					<button
						type="button"
						onclick={() => move(i, 1)}
						disabled={i === tickets.length - 1}
						aria-label="Move ticket {i + 1} down"
						class="rounded p-1.5 hover:bg-ivory-100 disabled:opacity-30"
						><ArrowDown class="size-4" /></button
					>
					<button
						type="button"
						onclick={() => tickets.splice(i, 1)}
						disabled={tickets.length === 1}
						aria-label="Delete ticket {i + 1}"
						class="rounded p-1.5 text-laterite-500 hover:bg-laterite-500/10 disabled:opacity-30"
						><Trash2 class="size-4" /></button
					>
				</div>
			</li>
		{/each}
	</ol>

	{#if tickets.length < MAX_TICKETS}
		<button type="button" onclick={() => tickets.push(blank())} class="btn-quiet mt-4 !px-3 !py-1.5"
			><Plus class="size-3.5" /> Add a ticket type</button
		>
	{/if}
	{#if error}<p class="field-error">{error}</p>{/if}
</div>
