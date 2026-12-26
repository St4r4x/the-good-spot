// What is before the postcode, the postcode and the town.
export const ADDRESS_PARTS = /^(.*?)[\s,]*\b(\d{5})\s+([^,]+)/;

// "10 Rue de Rivoli, 75001 Paris, France" → "10 Rue de Rivoli"
export function shortAddress(address: string): string {
  return address.split(",")[0].trim();
}

export function splitAddress(address: string): { street: string; town: string | null } {
  const [, street, postcode, name] = address.match(ADDRESS_PARTS) ?? [];
  if (!street) return { street: shortAddress(address), town: null };
  if (!postcode.startsWith("75")) return { street, town: name.trim() };
  // 75116 is the 16th too.
  const district = Number(postcode.slice(3));
  return { street, town: `Paris ${district}${district === 1 ? "er" : "e"}` };
}

export function homeTitle(address: string): string {
  const { street, town } = splitAddress(address);
  return town ? `${street}, ${town}` : street;
}
