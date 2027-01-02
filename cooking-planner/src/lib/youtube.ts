export function youtubeSearchUrl(dish: string): string {
  const q = `${dish} recipe`.trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}
