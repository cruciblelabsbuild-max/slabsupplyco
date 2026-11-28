export function safeCardSlug(value: unknown): string | undefined {
  return typeof value === "string" && /^(?:selection|launch|inventory)-[a-z0-9-]{1,100}$/.test(value) ? value : undefined;
}
export function cardQuery(value: unknown) {
  if(value === "bag")return "&bag=1";
  const slug = safeCardSlug(value);
  return slug ? `&card=${slug}` : "";
}
