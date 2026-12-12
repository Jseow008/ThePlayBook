// The public catalogue credits hosts, not YouTube channel IDs. Only these
// tracked shows may appear. A guest credit alone never qualifies an episode.
export const trackedShows = [
  { slug: "diary", name: "The Diary of a CEO", host: "Steven Bartlett" },
  { slug: "huberman", name: "Huberman Lab", host: "Andrew Huberman" },
  { slug: "knowledge", name: "The Knowledge Project", host: "Shane Parrish" },
  { slug: "acquired", name: "Acquired", host: "Ben Gilbert and David Rosenthal" },
  { slug: "modern", name: "Modern Wisdom", host: "Chris Williamson" },
  { slug: "shawn", name: "The Shawn Ryan Show", host: "Shawn Ryan" },
  { slug: "lex", name: "Lex Fridman", host: "Lex Fridman" },
] as const;

export type PodcastShow = (typeof trackedShows)[number];

export function creditedHost(author: string) {
  return author.split(/ with /i, 1)[0].toLowerCase();
}
