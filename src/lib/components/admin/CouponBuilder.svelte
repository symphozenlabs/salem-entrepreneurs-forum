<script lang="ts">
	import { untrack } from 'svelte';
	import { Plus, Trash2 } from '@lucide/svelte';
	import { MAX_COUPONS, newTicketId, type Coupon } from '#lib/tickets.ts';

	/** `value` is the coupons as JSON; submitted back in a hidden input. */
	let {
		value = '[]',
		ask = true,
		error = ''
	}: { value?: string; ask?: boolean; error?: string } = $props();

	type Draft = { key: string; code: string; kind: Coupon['kind']; value: string; limit: string };

	let asking = $state(untrack(() => ask));
	let coupons = $state<Draft[]>(
		untrack(() => {
			try {
				return (JSON.parse(value) as Record<string, unknown>[]).map((c) => ({
					key: newTicketId(),
					code: String(c.code ?? ''),
					kind: c.kind === 'amount' ? 'amount' : 'percent',
					value: String(c.value ?? ''),
					limit: String(c.limit ?? '')
				}));
			} catch {
				return [];
			}
		})
	);
	const json = $derived(
		JSON.stringify(coupons.map(({ code, kind, value, limit }) => ({ code, kind, value, limit })))
	);
</script>

<input type="hidden" name="coupons" value={json} />
<!-- Sent even when the box is unticked, so the form remembers the choice. -->
<input type="hidden" name="askMember" value={asking ? 'on' : 'off'} />

<div class="rounded-lg border border-ink-900/10 bg-ivory-50 p-4 sm:p-5">
	<label class="flex items-start gap-3">
		<input
			type="checkbox"
			bind:checked={asking}
			class="mt-0.5 rounded border-ink-900/30 text-ink-900"
		/>
		<span>
			<span class="block text-sm font-semibold">Ask “Are you an SEF member?”</span>
			<span class="block text-xs text-stone-muted"
				>It doesn’t change ticket prices. People who answer Yes can enter one of the coupon codes
				below.</span
			>
		</span>
	</label>

	{#if asking}
		<div class="mt-4 border-t border-ink-900/10 pt-4">
			<p class="text-sm font-semibold">
				Coupon codes <span class="font-normal text-stone-muted">(optional)</span>
			</p>
			<p class="text-xs text-stone-muted">
				Share these with members. The coupon box appears on the form once there’s at least one code.
			</p>
			{#if coupons.length}
				<ul class="mt-3 space-y-3">
					{#each coupons as c, i (c.key)}
						<li
							class="grid items-end gap-3 rounded-md border border-ink-900/10 bg-white p-4 sm:grid-cols-2 2xl:grid-cols-[1fr_8rem_7rem_8rem_auto]"
						>
							<label class="block">
								<span class="field-label">Code</span>
								<input
									bind:value={c.code}
									maxlength="24"
									placeholder="SEF100"
									autocomplete="off"
									class="field-input font-mono uppercase"
								/>
							</label>
							<label class="block">
								<span class="field-label">Discount in</span>
								<select bind:value={c.kind} class="field-input">
									<option value="percent">% off</option>
									<option value="amount">₹ off</option>
								</select>
							</label>
							<label class="block">
								<span class="field-label">{c.kind === 'percent' ? 'Per cent' : 'Rupees'}</span>
								<input
									bind:value={c.value}
									inputmode="numeric"
									placeholder={c.kind === 'percent' ? '10' : '100'}
									class="field-input"
								/>
							</label>
							<label class="block">
								<span class="field-label">Times usable</span>
								<input
									bind:value={c.limit}
									inputmode="numeric"
									placeholder="No limit"
									class="field-input"
								/>
							</label>
							<button
								type="button"
								onclick={() => coupons.splice(i, 1)}
								aria-label="Delete coupon {c.code || i + 1}"
								class="mb-1 justify-self-end rounded p-2 text-laterite-500 hover:bg-laterite-500/10 sm:col-span-2 2xl:col-span-1"
								><Trash2 class="size-4" /></button
							>
						</li>
					{/each}
				</ul>
			{/if}
			{#if coupons.length < MAX_COUPONS}
				<button
					type="button"
					onclick={() =>
						coupons.push({ key: newTicketId(), code: '', kind: 'percent', value: '', limit: '' })}
					class="btn-quiet mt-3 !px-3 !py-1.5"><Plus class="size-3.5" /> Add a coupon code</button
				>
			{/if}
		</div>
	{/if}
	{#if error}<p class="field-error">{error}</p>{/if}
</div>
