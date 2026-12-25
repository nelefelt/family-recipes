import { apiBaseUrl } from "@/features/auth/lib/auth-config";
import type { User } from "@/features/users/types/user";

// The user signed in, but their email is not on the family allowlist. Trying again will not help.
export class NoAccessError extends Error {
  constructor() {
    super("The signed-in user is not on the family allowlist.");
    this.name = "NoAccessError";
  }
}

export const getOrCreateCurrentUser = async (
  accessToken: string,
): Promise<User> => {
  const response = await fetch(`${apiBaseUrl}/api/users/me`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (response.status === 403) {
    throw new NoAccessError();
  }

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}.`);
  }

  return (await response.json()) as User;
};
