import { describe, expect, it } from "vitest";
import {
  companyRefusal,
  emailConfirmationProblem,
  mayAwaitEmailConfirmation,
} from "@/lib/companies";

const unconfirmed = { email_confirmed: false };
const role = {
  id: "crole_1",
  name: "Owner",
  permissions: ["write_company_members"],
};
const pending = { status: "pending" as const, parent_id: null };

describe("mayAwaitEmailConfirmation", () => {
  it("is true for whoever manages a waiting company with an unconfirmed email", () => {
    const membership = { role, company: pending };
    expect(mayAwaitEmailConfirmation(unconfirmed, membership)).toBe(true);
    expect(
      mayAwaitEmailConfirmation({ email_confirmed: true }, membership),
    ).toBe(false);
  });

  it("speaks of an active company only when it was just registered", () => {
    const active = { role, company: { ...pending, status: "active" as const } };
    expect(mayAwaitEmailConfirmation(unconfirmed, active)).toBe(false);
    expect(
      mayAwaitEmailConfirmation(unconfirmed, active, { justRegistered: true }),
    ).toBe(true);
  });

  it("leaves out companies nobody can register or confirm into trading", () => {
    const justRegistered = { justRegistered: true };
    for (const company of [
      { ...pending, parent_id: "comp_0" },
      { ...pending, status: "denied" as const },
      { ...pending, status: "suspended" as const },
    ]) {
      expect(
        mayAwaitEmailConfirmation(
          unconfirmed,
          { role, company },
          justRegistered,
        ),
      ).toBe(false);
    }
    const buyer = { ...role, permissions: ["write_company_carts"] };
    expect(
      mayAwaitEmailConfirmation(unconfirmed, { role: buyer, company: pending }),
    ).toBe(false);
  });
});

it("reads why confirming failed", () => {
  const code = "email_confirmation_token_invalid";
  expect(emailConfirmationProblem({ code, status: 422 })).toBe("invalid");
  expect(emailConfirmationProblem({ status: 429 })).toBe("too_many");
  expect(emailConfirmationProblem({ status: 422 })).toBe("error");
  expect(emailConfirmationProblem(new Error("offline"))).toBe("error");
});

it("tells an unconfirmed inviter from a broken rule", () => {
  const code = "email_confirmation_required";
  expect(companyRefusal({ code, status: 422 })).toBe("email_unconfirmed");
  expect(companyRefusal({ code: "validation_error", status: 422 })).toBe(
    "invalid",
  );
});
