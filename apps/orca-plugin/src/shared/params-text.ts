// Query parameters as key/value pairs. The panel may import only `orca` and relative files, so this
// mirrors the parsing and encoding of @narada/core/url-params.

export interface ParamPair {
  readonly key: string;
  readonly value: string;
}

const VARIABLE_SPLIT = /(\{\{[^{}]*\}\})/;

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Percent-encodes text but leaves `{{variables}}` readable. */
function encodeKeepingVariables(text: string): string {
  return text
    .split(VARIABLE_SPLIT)
    .map((part) => (VARIABLE_SPLIT.test(part) ? part : encodeURIComponent(part)))
    .join("");
}

function splitUrl(url: string): { base: string; query: string; fragment: string } {
  const hashIndex = url.indexOf("#");
  const fragment = hashIndex === -1 ? "" : url.slice(hashIndex);
  const withoutFragment = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const queryIndex = withoutFragment.indexOf("?");
  return queryIndex === -1
    ? { base: withoutFragment, query: "", fragment }
    : {
        base: withoutFragment.slice(0, queryIndex),
        query: withoutFragment.slice(queryIndex + 1),
        fragment,
      };
}

/** The URL's query as decoded key/value pairs, in order. */
export function readQuery(url: string): ParamPair[] {
  return splitUrl(url)
    .query.split("&")
    .filter((pair) => pair !== "")
    .map((pair) => {
      const equals = pair.indexOf("=");
      return equals === -1
        ? { key: safeDecode(pair), value: "" }
        : { key: safeDecode(pair.slice(0, equals)), value: safeDecode(pair.slice(equals + 1)) };
    });
}

const encodePair = ({ key, value }: ParamPair) =>
  value === ""
    ? encodeKeepingVariables(key)
    : `${encodeKeepingVariables(key)}=${encodeKeepingVariables(value)}`;

/**
 * The URL with its query replaced by `pairs`; the path and #fragment are kept. Pairs with a blank
 * key are left out, so a half-filled row does not add a stray `=value` to the URL.
 */
export function urlWithParams(url: string, pairs: readonly ParamPair[]): string {
  const { base, fragment } = splitUrl(url);
  const query = pairs
    .map(({ key, value }) => ({ key: key.trim(), value }))
    .filter(({ key }) => key !== "")
    .map(encodePair)
    .join("&");
  return `${base}${query ? `?${query}` : ""}${fragment}`;
}
