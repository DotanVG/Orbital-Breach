export function isEmbedMode(search = getCurrentSearch()): boolean {
  return new URLSearchParams(search).get("embed") === "1";
}

/** Standalone and embedded arcade links both require an explicit opt-in. Portal links keep their existing flow. */
export function isArcadeMode(search = getCurrentSearch()): boolean {
  const params = new URLSearchParams(search);
  return params.get("mode") === "arcade" && params.get("portal") !== "true";
}

function getCurrentSearch(): string {
  if (typeof window === "undefined") return "";
  return window.location.search;
}
