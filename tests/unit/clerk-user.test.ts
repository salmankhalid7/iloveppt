import { describe, expect, it } from "vitest";
import { clerkUserPayload, primaryEmail } from "@/lib/clerk-user";

describe("primaryEmail", () => {
  it("picks the primary address", () => {
    const user = clerkUserPayload.parse({
      id: "user_1",
      primary_email_address_id: "e2",
      email_addresses: [
        { id: "e1", email_address: "old@example.com" },
        { id: "e2", email_address: "main@example.com" },
      ],
    });
    expect(primaryEmail(user)).toBe("main@example.com");
  });

  it("falls back to the first address, then null", () => {
    expect(
      primaryEmail(
        clerkUserPayload.parse({
          id: "user_1",
          primary_email_address_id: null,
          email_addresses: [{ id: "e1", email_address: "a@example.com" }],
        }),
      ),
    ).toBe("a@example.com");
    expect(primaryEmail(clerkUserPayload.parse({ id: "user_1" }))).toBeNull();
  });

  it("rejects a payload without an id", () => {
    expect(clerkUserPayload.safeParse({ email_addresses: [] }).success).toBe(false);
  });
});
