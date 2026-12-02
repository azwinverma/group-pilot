import {
  destination,
  sandboxUrl,
  communities,
  type CommunityKey,
  type Destination,
  type SavedDestination,
} from "./model";

export function parseDestinations(
  input: string,
  origin: string,
): Destination[] {
  const value = input.trim();
  if (!value) throw Error("Enter at least one destination URL.");
  let values: unknown[];
  if (value.startsWith("[") || value.startsWith("{")) {
    const json: unknown = JSON.parse(value);
    const records = Array.isArray(json)
      ? json
      : (json as { destinations?: unknown })?.destinations;
    if (!Array.isArray(records))
      throw Error("Use a JSON array or a destinations array.");
    values = records.map((entry: unknown) =>
      typeof entry === "string" ? entry : (entry as { url?: unknown })?.url,
    );
  } else {
    values = value.split(/\r?\n/).flatMap((line) => {
      const cell = line.trim();
      if (!cell || /^"?url"?(,|$)/i.test(cell)) return [];
      // Accept a URL column with optional extra CSV columns.
      const quoted = cell.match(/^"((?:[^"]|"")*)"(?:,|$)/);
      return quoted
        ? [quoted[1].replaceAll('""', '"')]
        : [cell.split(",")[0].trim()];
    });
  }
  if (
    !values.length ||
    values.length > 500 ||
    values.some((url) => typeof url !== "string")
  )
    throw Error("Import between 1 and 500 destination URLs.");
  return [
    ...new Map(
      values.map((url) => {
        const item = destination(String(url), origin);
        return [item.url, item] as const;
      }),
    ).values(),
  ];
}

export function normalizeSavedDestination(
  row: Record<string, unknown>,
  origin: string,
): Destination {
  if (
    row.kind === "sandbox" &&
    typeof row.community === "string" &&
    Object.hasOwn(communities, row.community)
  )
    return destination(
      sandboxUrl(origin, row.community as CommunityKey),
      origin,
    );
  if (typeof row.url !== "string")
    throw Error("An imported destination is missing its URL.");
  return destination(row.url, origin);
}

export function relevance(record: SavedDestination, text: string) {
  const tokens = (value: string) =>
    new Set(value.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
  const keywords = tokens(text);
  const overlap = [
    ...tokens(
      [record.name, record.category, record.tags, record.notes, record.rules]
        .filter(Boolean)
        .join(" "),
    ),
  ].filter((word) => keywords.has(word));
  return { score: Math.min(100, overlap.length * 25), reasons: overlap };
}
