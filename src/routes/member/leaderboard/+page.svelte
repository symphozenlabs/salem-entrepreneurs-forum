<script lang="ts">
	import { Crown } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import { photoUrl } from '#lib/network.ts';
	import { levelTone, ordinal, pts } from '#lib/loyalty.ts';

	let { data }: PageProps = $props();

	type Row = (typeof data.board.top)[number];
	const board = $derived(data.board);
	// The podium needs three members; with fewer, everyone goes in the list.
	const podium = $derived(board.top.length >= 3 ? board.top.slice(0, 3) : []);
	const rest = $derived(board.top.slice(podium.length));
	const outside = $derived(board.mine && !board.top.some((r) => r.mine) ? board.mine : null);

	const photo = (r: Row) => (r.id ? photoUrl({ id: r.id, photoVersion: r.photoVersion }) : null);
	const initials = (name: string) =>
		name
			.split(/\s+/)
			.map((w) => w[0])
			.slice(0, 2)
			.join('')
			.toUpperCase();
	// Where each place stands on a wide screen: second, first, third.
	const spot = ['sm:order-2', 'sm:order-1 sm:mt-10', 'sm:order-3 sm:mt-14'];
	const ring = ['ring-brass-400', 'ring-slate-300', 'ring-[#b98352]'];
</script>

{#snippet face(r: Row, size: string)}
	{@const src = photo(r)}
	{#if src}
		<img {src} alt="" class="{size} shrink-0 rounded-full object-cover" loading="lazy" />
	{:else}
		<span
			class="{size} grid shrink-0 place-items-center rounded-full bg-ink-700 font-semibold text-brass-200"
			aria-hidden="true">{r.id ? initials(r.name) : '–'}</span
		>
	{/if}
{/snippet}

{#snippet row(r: Row)}
	<li
		class="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5 {r.mine
			? 'relative bg-brass-200/60 ring-2 ring-brass-400 ring-inset'
			: ''}"
		aria-current={r.mine ? 'true' : undefined}
	>
		<span class="display w-9 shrink-0 text-center text-xl tabular-nums">{r.rank}</span>
		{@render face(r, 'size-10 text-xs')}
		<div class="min-w-0 flex-1">
			<p class="flex items-center gap-2">
				<span class="min-w-0 font-medium break-words sm:truncate">{r.name}</span>
				{#if r.mine}<span
						class="shrink-0 rounded-full bg-ink-900 px-2 py-0.5 text-[0.7rem] font-semibold text-brass-200"
						>You</span
					>{/if}
			</p>
			<p class="truncate text-xs text-stone-muted">
				{r.business || `${r.hub} hub`}{#if r.business}<span class="hidden sm:inline">
						· {r.hub} hub</span
					>{/if}
			</p>
		</div>
		<span
			class="hidden shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold sm:inline {levelTone[
				r.level.key
			]}">{r.level.label}</span
		>
		<span class="shrink-0 text-right font-semibold tabular-nums sm:w-24"
			>{pts(r.points)} <span class="text-xs font-normal text-stone-muted">pts</span></span
		>
	</li>
{/snippet}

<p class="eyebrow text-brass-600">Leaderboard</p>
<h1 class="display mt-2 text-4xl">Who’s leading the forum</h1>
<p class="mt-2 max-w-2xl text-sm text-stone-muted">
	Ranked by all the loyalty points each member has earned. Redeeming points doesn’t change your
	place.
</p>

{#if board.total}
	<div
		class="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-lg border-2 border-brass-400 bg-gradient-to-r from-brass-200/60 to-white px-5 py-4"
	>
		<div>
			<p class="text-xs font-semibold tracking-wide text-brass-600 uppercase">Your position</p>
			<p class="display mt-1 text-3xl">
				{board.mine ? `${ordinal(board.mine.rank)} of ${board.total}` : 'Not on the board yet'}
			</p>
		</div>
		<p class="text-sm text-ink-800">
			{#if board.mine?.rank === 1}
				You’re at the top. Keep it up!
			{:else if board.mine}
				<strong>{pts(board.mine.points)} points</strong> · {pts(board.toClimb)} more to move up
			{:else}
				Earn your first points at a meeting or event to join it.
			{/if}
		</p>
	</div>

	{#if podium.length}
		<ol class="mt-8 grid items-start gap-4 sm:grid-cols-3">
			{#each podium as r, i (r.id ?? `p${i}`)}
				<li
					class="flex items-center gap-4 rounded-lg p-5 sm:flex-col sm:text-center {spot[i]} {i ===
					0
						? 'bg-ink-900 text-ivory-100'
						: 'border border-ink-900/10 bg-white'} {r.mine ? 'ring-3 ring-brass-400' : ''}"
					aria-current={r.mine ? 'true' : undefined}
				>
					<span class="relative shrink-0">
						<span class="block rounded-full ring-4 {ring[i]}">
							{@render face(r, i === 0 ? 'size-20 text-xl' : 'size-16 text-lg')}
						</span>
						<span
							class="display absolute -right-1 -bottom-1 grid size-8 place-items-center rounded-full bg-brass-300 text-base text-ink-950"
							>{r.rank}</span
						>
					</span>
					<div class="min-w-0 flex-1 sm:w-full">
						{#if i === 0}<Crown
								class="mb-1 hidden size-5 text-brass-300 sm:mx-auto sm:block"
							/>{/if}
						<p class="truncate font-semibold">
							{r.name}{#if r.mine}
								<span class="text-brass-600 {i === 0 ? '!text-brass-300' : ''}">(You)</span>{/if}
						</p>
						<p class="truncate text-xs {i === 0 ? 'text-ivory-200/70' : 'text-stone-muted'}">
							{r.business || `${r.hub} hub`}
						</p>
						<p class="display mt-2 text-2xl {i === 0 ? 'text-brass-300' : ''}">
							{pts(r.points)} <span class="text-sm">pts</span>
						</p>
						<span
							class="mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold {levelTone[
								r.level.key
							]}">{r.level.label}</span
						>
					</div>
				</li>
			{/each}
		</ol>
	{/if}

	{#if rest.length}
		<ol
			class="mt-6 divide-y divide-ink-900/10 overflow-hidden rounded-lg border border-ink-900/10 bg-white"
		>
			{#each rest as r, i (r.id ?? `r${i}`)}{@render row(r)}{/each}
			{#if outside}
				<li class="px-5 py-2 text-center text-stone-muted" aria-hidden="true">⋯</li>
				{@render row(outside)}
			{/if}
		</ol>
	{/if}
{:else}
	<p
		class="mt-8 rounded-lg border border-dashed border-ink-900/20 bg-white px-6 py-12 text-center text-sm text-stone-muted"
	>
		No one has earned points yet. The board fills up after the next meeting or event.
	</p>
{/if}
