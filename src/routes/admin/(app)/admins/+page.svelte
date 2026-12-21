<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	import { eventShortDate } from '#lib/events.ts';
	import { adminSections } from '#lib/adminSections.ts';
	import EditAccess from '#lib/components/admin/EditAccess.svelte';

	let { data, form }: PageProps = $props();
	let confirming = $state<string | null>(null);
	let editing = $state<string | null>(null);
	let newLevel = $state<'full' | 'limited'>('limited');

	const labelOf = (key: string) => adminSections.find((s) => s.key === key)?.label ?? key;
	const accessForm = $derived(form && 'access' in form ? form.access : undefined);
	const done =
		() =>
		async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			if (accessForm && 'ok' in accessForm) editing = null;
		};
</script>

{#snippet accessFields(
	level: 'full' | 'limited',
	setLevel: (l: 'full' | 'limited') => void,
	ticked: string[]
)}
	<fieldset>
		<legend class="field-label">What they can manage</legend>
		<div class="mt-2 grid gap-2">
			{#each [['full', 'Full access', 'Everything, including adding and removing admins.'], ['limited', 'Only the sections I choose', 'They also see the dashboard and can change their own password.']] as [v, l, hint] (v)}
				<label
					class="flex cursor-pointer items-start gap-3 rounded-md border border-ink-900/10 bg-white p-3 text-sm has-[:checked]:border-brass-500 has-[:checked]:bg-brass-200/30"
				>
					<input
						type="radio"
						name="level"
						value={v}
						checked={level === v}
						onchange={() => setLevel(v as 'full' | 'limited')}
						class="mt-0.5"
					/>
					<span>
						<span class="block font-semibold">{l}</span>
						<span class="block text-xs text-stone-muted">{hint}</span>
					</span>
				</label>
			{/each}
		</div>
		{#if level === 'limited'}
			<div class="mt-3 grid gap-1.5 rounded-md border border-ink-900/10 bg-ivory-50 p-3 text-sm">
				{#each adminSections as s (s.key)}
					<label class="flex items-center gap-2">
						<input
							type="checkbox"
							name="sections"
							value={s.key}
							checked={ticked.includes(s.key)}
							class="rounded border-ink-900/30 text-ink-900"
						/>
						{s.label}
					</label>
				{/each}
			</div>
		{/if}
	</fieldset>
{/snippet}

<p class="eyebrow text-brass-600">{data.full ? 'Admins & account' : 'My account'}</p>
<h1 class="display mt-2 text-4xl">{data.full ? 'Who can manage the site' : 'Your admin login'}</h1>

<div class="mt-8 grid gap-8 {data.full ? 'xl:grid-cols-[1fr_24rem]' : 'max-w-md'}">
	{#if data.full}
		<section class="h-fit rounded-lg border border-ink-900/10 bg-white">
			<h2 class="border-b border-ink-900/10 px-5 py-4 font-semibold">Admins</h2>
			{#if form?.remove && 'error' in form.remove}<p class="field-error px-5 pt-4" role="alert">
					{form.remove.error}
				</p>{/if}
			{#if form && 'error' in form && typeof form.error === 'string'}<p
					class="field-error px-5 pt-4"
					role="alert"
				>
					{form.error}
				</p>{/if}
			<ul class="divide-y divide-ink-900/10">
				{#each data.admins as a (a.id)}
					<li class="px-5 py-4">
						<div class="flex flex-wrap items-center gap-3">
							<div class="min-w-0 flex-1">
								<p class="font-medium">{a.name}{a.id === data.me.id ? ' (you)' : ''}</p>
								<p class="truncate text-sm text-stone-muted">
									{a.email} · since {eventShortDate(a.createdAt)}
								</p>
								<p class="mt-1.5 flex flex-wrap gap-1.5">
									{#if a.access === null}
										<span
											class="rounded-full bg-ink-900 px-2 py-0.5 text-[0.7rem] font-semibold text-brass-200"
											>Full access</span
										>
									{:else}
										{#each a.access as key (key)}
											<span
												class="rounded-full bg-brass-200/50 px-2 py-0.5 text-[0.7rem] text-ink-900"
												>{labelOf(key)}</span
											>
										{/each}
									{/if}
								</p>
							</div>
							{#if a.id !== data.me.id}
								<div class="flex gap-2">
									<button
										type="button"
										onclick={() => (editing = editing === a.id ? null : a.id)}
										class="btn-quiet !px-3 !py-1.5"
										>{editing === a.id ? 'Close' : 'Edit access'}</button
									>
									{#if confirming === a.id}
										<form
											method="POST"
											action="?/remove"
											use:enhance={() =>
												async ({ update }) => {
													confirming = null;
													await update();
												}}
											class="flex gap-2"
										>
											<input type="hidden" name="id" value={a.id} />
											<button class="btn-danger !px-3 !py-1.5">Remove access</button>
											<button
												type="button"
												onclick={() => (confirming = null)}
												class="btn-quiet !px-3 !py-1.5">Cancel</button
											>
										</form>
									{:else}
										<button onclick={() => (confirming = a.id)} class="btn-quiet !px-3 !py-1.5"
											>Remove</button
										>
									{/if}
								</div>
							{/if}
						</div>
						{#if editing === a.id}
							<form
								method="POST"
								action="?/access"
								use:enhance={done}
								class="mt-4 space-y-3 rounded-md border border-ink-900/10 bg-ivory-50 p-4"
							>
								<input type="hidden" name="id" value={a.id} />
								<EditAccess
									initial={a.access === null ? 'full' : 'limited'}
									ticked={a.access ?? []}
									render={accessFields}
								/>
								{#if accessForm?.id === a.id && 'error' in accessForm}<p
										class="field-error"
										role="alert"
									>
										{accessForm.error}
									</p>{/if}
								<button class="btn-primary !py-2">Save access</button>
							</form>
						{/if}
						{#if accessForm?.id === a.id && 'ok' in accessForm}<p
								class="mt-2 text-sm text-emerald-800"
								role="status"
							>
								Access saved.
							</p>{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<div class="space-y-8">
		{#if data.full}
			<form
				method="POST"
				action="?/add"
				use:enhance
				class="space-y-4 rounded-lg border border-ink-900/10 bg-white p-5"
			>
				<h2 class="font-semibold">Add an admin or sub admin</h2>
				<label class="block">
					<span class="field-label">Name</span>
					<input
						name="name"
						required
						value={form?.add && 'name' in form.add ? form.add.name : ''}
						class="field-input"
					/>
				</label>
				<label class="block">
					<span class="field-label">Email</span>
					<input
						name="email"
						type="email"
						required
						value={form?.add && 'error' in form.add ? form.add.email : ''}
						class="field-input"
					/>
				</label>
				<label class="block">
					<span class="field-label">Temporary password</span>
					<input
						name="password"
						type="text"
						autocomplete="off"
						required
						minlength="8"
						class="field-input"
					/>
					<span class="mt-1.5 block text-xs text-stone-muted"
						>Share it with them privately; they can change it after signing in.</span
					>
				</label>
				{@render accessFields(newLevel, (l) => (newLevel = l), [])}
				{#if form?.add && 'error' in form.add}<p class="field-error" role="alert">
						{form.add.error}
					</p>{/if}
				{#if form?.add && 'ok' in form.add}<p class="text-sm text-emerald-800" role="status">
						{form.add.email} can now sign in at /admin{form.add.limited
							? ' and manage the sections you chose'
							: ''}.
					</p>{/if}
				<button class="btn-primary w-full">Add admin</button>
			</form>
		{/if}

		<form
			method="POST"
			action="?/password"
			use:enhance
			class="space-y-4 rounded-lg border border-ink-900/10 bg-white p-5"
		>
			<h2 class="font-semibold">Change your password</h2>
			<input type="hidden" name="username" autocomplete="username" value={data.me.email} />
			<label class="block">
				<span class="field-label">Current password</span>
				<input
					name="current"
					type="password"
					autocomplete="current-password"
					required
					class="field-input"
				/>
			</label>
			<label class="block">
				<span class="field-label">New password</span>
				<input
					name="new"
					type="password"
					autocomplete="new-password"
					required
					minlength="8"
					class="field-input"
				/>
			</label>
			<label class="block">
				<span class="field-label">Confirm new password</span>
				<input
					name="confirm"
					type="password"
					autocomplete="new-password"
					required
					minlength="8"
					class="field-input"
				/>
			</label>
			{#if form?.password && 'error' in form.password}<p class="field-error" role="alert">
					{form.password.error}
				</p>{/if}
			{#if form?.password && 'ok' in form.password}<p
					class="text-sm text-emerald-800"
					role="status"
				>
					Password changed. Other devices were signed out.
				</p>{/if}
			<button class="btn-primary w-full">Change password</button>
		</form>
	</div>
</div>
