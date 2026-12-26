import { describe, expect, it } from "vitest";
import {
  addressToFormData,
  EXPRESS_CHECKOUT_STAND_IN,
  isSameAddress,
} from "@/lib/utils/address";

const address = (
  overrides: Partial<Parameters<typeof addressToFormData>[0]> = {},
) => ({
  first_name: "Jane",
  last_name: "Doe",
  address1: "1 Main St",
  address2: null,
  city: "Berlin",
  postal_code: "10115",
  phone: null,
  company: null,
  country_code: "DE",
  state_code: null,
  state_name: null,
  ...overrides,
});

describe("addressToFormData", () => {
  it("drops the express checkout stand-in name and street", () => {
    const data = addressToFormData(address({ ...EXPRESS_CHECKOUT_STAND_IN }));

    expect(data.first_name).toBe("");
    expect(data.last_name).toBe("");
    expect(data.address1).toBe("");
  });

  it("keeps the real city, postcode and country beside the stand-in", () => {
    const data = addressToFormData(address({ ...EXPRESS_CHECKOUT_STAND_IN }));

    expect(data.city).toBe("Berlin");
    expect(data.postal_code).toBe("10115");
    expect(data.country_code).toBe("DE");
  });

  it("keeps a real name when only the street is the stand-in", () => {
    const data = addressToFormData(address({ address1: "TBD" }));

    expect(data.first_name).toBe("Jane");
    expect(data.last_name).toBe("Doe");
    expect(data.address1).toBe("");
  });

  it("keeps a first name of Express when the last name is real", () => {
    const data = addressToFormData(address({ first_name: "Express" }));

    expect(data.first_name).toBe("Express");
    expect(data.last_name).toBe("Doe");
  });

  it("leaves an ordinary address untouched", () => {
    expect(addressToFormData(address())).toEqual({
      first_name: "Jane",
      last_name: "Doe",
      address1: "1 Main St",
      address2: "",
      city: "Berlin",
      postal_code: "10115",
      phone: "",
      company: "",
      country_code: "DE",
      state_code: "",
      state_name: "",
    });
  });
});

describe("isSameAddress", () => {
  it("does not treat the stand-in as the address the shopper typed", () => {
    const typed = addressToFormData(address());

    expect(
      isSameAddress(address({ ...EXPRESS_CHECKOUT_STAND_IN }), typed),
    ).toBe(false);
  });
});
