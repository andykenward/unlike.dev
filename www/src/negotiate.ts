/** Quality (q) of each media type the Accept header names explicitly. */
const qualities = (accept: string) =>
  new Map(
    accept.split(",").map((range): [string, number] => {
      const [type = "", ...params] = range.split(";");
      const q = params
        .map((param) => param.trim().split("="))
        .find(([name]) => name?.toLowerCase() === "q")?.[1];
      const quality = q === undefined ? 1 : Number(q);
      return [type.trim().toLowerCase(), Number.isNaN(quality) ? 0 : quality];
    }),
  );

/**
 * True when the Accept header asks for Markdown at least as much as HTML.
 * Only an explicit `text/markdown` counts: browsers send `*\/*`, which must
 * keep getting HTML.
 */
export const prefersMarkdown = (accept: string | null) => {
  if (!accept) return false;
  const q = qualities(accept);
  const markdown = q.get("text/markdown") ?? 0;
  return markdown > 0 && markdown >= (q.get("text/html") ?? 0);
};
