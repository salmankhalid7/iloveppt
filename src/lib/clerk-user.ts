import { z } from "zod";

// The subset of Clerk's user webhook payload we rely on.
export const clerkUserPayload = z.object({
  id: z.string().min(1),
  primary_email_address_id: z.string().nullable().optional(),
  email_addresses: z
    .array(z.object({ id: z.string(), email_address: z.string() }))
    .default([]),
});

export type ClerkUserPayload = z.infer<typeof clerkUserPayload>;

export function primaryEmail(user: ClerkUserPayload): string | null {
  const primary = user.email_addresses.find((e) => e.id === user.primary_email_address_id);
  return (primary ?? user.email_addresses[0])?.email_address ?? null;
}
