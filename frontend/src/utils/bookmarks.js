export function resolveBookmarks(bookmarks, feed) {
  const current = new Map(feed.map((opportunity) => [opportunity.id, opportunity]));
  return bookmarks
    .map((item) => current.get(item.opportunity_id) || item.opportunity)
    .filter(Boolean);
}
