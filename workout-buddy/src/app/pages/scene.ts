/** The page's diorama as custom properties: each full image sits over its blurred placeholder. */
export const sceneStyle = (page: string): string => {
  const set = (suffix: string) =>
    `url(/assets/scenes/scene-${page}-${suffix}.webp),url(/assets/scenes/placeholders/scene-${page}-${suffix}.webp)`;
  return `--p:${set('portrait')};--l:${set('landscape')};--fg:url(/assets/scenes/scene-${page}-landscape-fg.webp)`;
};
