<script lang="ts" module>
  const paths = {
    power: 'M12 3v8M6.3 6.8a8 8 0 1 0 11.4 0',
    up: 'M6 15l6-6 6 6',
    down: 'M6 9l6 6 6-6',
    left: 'M15 6l-6 6 6 6',
    right: 'M9 6l6 6-6 6',
    back: 'M9 7l-5 5 5 5M4 12h10a5 5 0 0 1 0 10h-2',
    home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5',
    sound: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
    muted: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    play: 'M8 5v14l11-7z',
    pause: 'M8.5 5v14M15.5 5v14',
    rewind: 'M11 6v12l-8-6zM20 6v12l-8-6z',
    forward: 'M13 6v12l8-6zM4 6v12l8-6z',
    screen: 'M3 5h18v11H3zM9 20h6M12 16v4',
    keyboard: 'M2.5 6h19v12h-19zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8',
    message: 'M4 5h16v11H10l-4 4v-4H4z',
    next: 'M6 6v12l8-6zM18 6v12',
    previous: 'M18 6v12l-8-6zM6 6v12',
    stop: 'M7 7h10v10H7z',
    folder: 'M3 6h6l2 2.5h10V19H3z',
    music: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    close: 'M6 6l12 12M18 6L6 18',
    more: 'M5 12h.01M12 12h.01M19 12h.01'
  };
  export type IconName = keyof typeof paths;
</script>

<script lang="ts">
  let { name, size = 24 }: { name: IconName; size?: number } = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"><path d={paths[name]} /></svg>
