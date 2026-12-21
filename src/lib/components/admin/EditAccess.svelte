<script lang="ts">
	import { untrack, type Snippet } from 'svelte';

	/** Holds one admin's "full or limited" choice while their access is being edited. */
	type Level = 'full' | 'limited';
	let {
		initial,
		ticked,
		render
	}: {
		initial: Level;
		ticked: string[];
		render: Snippet<[Level, (l: Level) => void, string[]]>;
	} = $props();
	let level = $state<Level>(untrack(() => initial));
</script>

{@render render(level, (l) => (level = l), ticked)}
