import {
  filterOpenings as filterBoardOpenings,
  loadBoardOpenings,
  parseBoardUrl,
  type Opening,
} from "./jobBoards.ts";

export type { Opening };

export async function loadOpenings(
  input: string,
  signal: AbortSignal,
  request: typeof fetch = fetch
): Promise<Opening[]> {
  let target;
  try {
    target = parseBoardUrl(input);
  } catch {
    throw new Error(
      "Enter a Greenhouse board URL, such as https://job-boards.greenhouse.io/greenhouse."
    );
  }
  if (target.provider !== "greenhouse") {
    throw new Error(
      "Enter a Greenhouse board URL, such as https://job-boards.greenhouse.io/greenhouse."
    );
  }
  const { jobs } = await loadBoardOpenings(input, signal, {}, request);
  return jobs.map(({ id, title, location, url, employer, published }) => ({
    id,
    title,
    location,
    url,
    employer,
    published,
  }));
}

export function filterOpenings(jobs: Opening[], query: string, location = "") {
  return filterBoardOpenings(jobs, query, location);
}
