// Curation rules for the blog index. Posts carry their own visibility, order and
// hero flag, so the rules are derived from the posts themselves.
export interface BlogCuration {
  guid: string;
  visible: boolean;
  display_order: number | null;
  is_hero: boolean;
}

// Applies curation rules to a raw post list:
// - filters hidden posts
// - sorts by display_order (nulls last, preserving original index for ties)
// Returns { sorted, heroGuid }
export function applyCurations<T extends { guid: string }>(
  posts: T[],
  curations: BlogCuration[],
): { sorted: T[]; heroGuid: string | null } {
  const map = new Map(curations.map(c => [c.guid, c]));

  const heroEntry = curations.find(c => c.is_hero);
  const heroGuid = heroEntry ? heroEntry.guid : null;

  const visible = posts.filter(p => {
    const c = map.get(p.guid);
    return !c || c.visible !== false;
  });

  const sorted = [...visible].sort((a, b) => {
    const oa = map.get(a.guid)?.display_order ?? Infinity;
    const ob = map.get(b.guid)?.display_order ?? Infinity;
    return oa - ob;
  });

  return { sorted, heroGuid };
}

// First-party posts carry their own visibility, order and hero flag.
export function curationsFromPosts(
  posts: { guid: string; isHero?: boolean; displayOrder?: number | null }[],
): BlogCuration[] {
  return posts.map(p => ({
    guid: p.guid,
    visible: true,
    display_order: p.displayOrder ?? null,
    is_hero: p.isHero === true,
  }));
}
