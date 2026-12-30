import { expect, it } from "vitest";
import { companyRefusal, emailConfirmationProblem } from "@/lib/companies";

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
