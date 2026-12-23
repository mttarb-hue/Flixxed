export function userHasEmailPasswordIdentity(identities: { provider?: string }[] | undefined): boolean {
  return (identities ?? []).some((i) => i.provider === "email");
}