export function youtubeSearchUrl(dish: string): string {
  const clean = dish.replace(/\(([^)]*)\)/g, "$1").replace(/\s+/g, " ").trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${clean} recipe`)}`;
}
