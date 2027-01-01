"use server";

import {
  type AcceptCompanyInvitationParams,
  type AuthTokens,
  type Company,
  type Customer,
  type RequestOptions,
  SpreeError,
} from "@spree/sdk";
import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
  type CompanyDetails,
  EMAIL_CONFIRMATION_REQUIRED,
} from "@/lib/companies";
import type { CustomFieldEntry, ShopperFields } from "@/lib/custom-fields";
import {
  clearAccessToken,
  clearAllCartCookies,
  clearAuthCookies,
  clearCartCookies,
  clearRefreshToken,
  ensureFreshSession,
  getAccessToken,
  getBuyerIpOptions,
  getCartId,
  getCartToken,
  getClient,
  getLocaleOptions,
  getRefreshToken,
  isAuthError,
  renewSession,
  setAccessToken,
  setBuyingCompany,
  setBuyingNote,
  setRefreshToken,
  withAuthRefresh,
} from "@/lib/spree";
import { noteBlockedCompanies, renewAfterApproval } from "./company-access";
import { applySellerPagesChange } from "./seller-pages";
import {
  type CompanyDetailErrors,
  type CustomFieldErrors,
  customFieldErrors,
  listFillableFields,
  savedFieldValues,
  taxNumberError,
} from "./shopper-fields";
import { applyStorefrontAccessChange } from "./storefront-access";

/**
 * Fetch the current customer with automatic token refresh. Throws on any
 * failure (auth or transient) so callers can distinguish the two.
 */
async function fetchCustomer(): Promise<Customer> {
  return withAuthRefresh((options) => getClient().customer.get(options));
}

/**
 * Post-auth bootstrap: store tokens, note the companies that can't trade,
 * associate the guest cart, invalidate caches.
 * Shared by login, register, and resetPassword.
 */
async function finalizeAuth(token: string, refreshToken: string) {
  await setAccessToken(token);
  await setRefreshToken(refreshToken);
  // Whoever signed in before may have been another customer. The note goes too:
  // it is written again below, but not when Spree can't be asked.
  await setBuyingCompany(null);
  await setBuyingNote(null);
  await noteBlockedCompanies({ ...(await getBuyerIpOptions()), token });

  // Associate guest cart if one exists
  const cartToken = await getCartToken();
  const cartId = await getCartId();
  if (cartToken && cartId) {
    try {
      await getClient().carts.associate(cartId, {
        token,
        spreeToken: cartToken,
      });
    } catch {
      // Cart belongs to another user or is invalid — clear stale cookies
      await clearCartCookies();
    }
  }

  updateTag("customer");
  updateTag("cart");
}

/**
 * Get the currently authenticated customer. Returns null if not logged in.
 */
export async function getCustomer(): Promise<Customer | null> {
  const token = await getAccessToken();
  if (!token) return null;

  try {
    return await fetchCustomer();
  } catch (error) {
    unstable_rethrow(error);
    // Only clear tokens on confirmed auth failures — transient errors (network,
    // 5xx) must not log users out.
    if (isAuthError(error)) {
      await clearAuthCookies();
    }
    return null;
  }
}

/**
 * Reconcile the customer session on the client: refresh an expired JWT when
 * possible, then return the current customer. `refreshed` is true when a
 * transparent token refresh occurred, or the store approved a company of the
 * customer's meanwhile, or the store changed who it shows its catalog or
 * prices to, or whether it shows sellers, signalling the client to re-render
 * server components so their data reflects the renewed session. `stale` is true
 * when the customer fetch failed transiently — the caller should keep its
 * current session rather than treat it as logged out.
 */
export async function syncSession(): Promise<{
  customer: Customer | null;
  refreshed: boolean;
  stale?: boolean;
}> {
  const [state, accessChanged, sellersChanged] = await Promise.all([
    ensureFreshSession(),
    applyStorefrontAccessChange(),
    applySellerPagesChange(),
  ]);
  const settingsChanged = accessChanged || sellersChanged;
  if (state === "anonymous" || state === "expired") {
    return { customer: null, refreshed: settingsChanged };
  }
  if (state === "stale") {
    // The expired JWT couldn't be refreshed due to a transient failure — keep
    // the current client session rather than logging out on a blip.
    return { customer: null, refreshed: settingsChanged, stale: true };
  }

  const approved = await renewAfterApproval({
    sessionRenewed: state === "refreshed",
  });
  const refreshed = state === "refreshed" || approved || settingsChanged;

  try {
    const customer = await fetchCustomer();
    return { customer, refreshed };
  } catch (error) {
    if (isAuthError(error)) {
      await clearAuthCookies();
      return { customer: null, refreshed: false };
    }
    // Transient failure — preserve the session. Still surface a rotation that
    // did occur so the client re-renders server components under the new token.
    return { customer: null, refreshed, stale: true };
  }
}

/**
 * Login with email and password.
 * Automatically associates any guest cart with the authenticated user.
 */
export async function login(
  email: string,
  password: string,
): Promise<{
  success: boolean;
  user?: {
    id: string;
    email: string;
    first_name?: string | null;
    last_name?: string | null;
  };
  error?: string;
  /** The password was right, but the store wants the email confirmed first. */
  confirmEmail?: boolean;
}> {
  try {
    const result = await getClient().auth.login(
      { email, password },
      await getBuyerIpOptions(),
    );
    await finalizeAuth(result.token, result.refresh_token);
    return { success: true, user: result.user };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Invalid email or password",
      ...(error instanceof SpreeError &&
        error.code === EMAIL_CONFIRMATION_REQUIRED && { confirmEmail: true }),
    };
  }
}

/** Registers the person a company invitation names, as a member. */
async function registerInvitee(
  invitationToken: string,
  {
    email: _email,
    ...params
  }: { email: string } & AcceptCompanyInvitationParams,
  options: RequestOptions,
): Promise<AuthTokens> {
  const { token, refresh_token, user } =
    await getClient().companyInvitations.accept(
      encodeURIComponent(invitationToken),
      params,
      options,
    );
  // Spree sends a session with every registration; without one there is no
  // customer to sign in.
  if (!token || !refresh_token || !user) {
    throw new Error("The invitation was accepted without a session");
  }
  return { token, refresh_token, user };
}

/**
 * Register a new customer account.
 * Automatically associates any guest cart with the new account.
 *
 * With the token of a company invitation the customer also joins the company,
 * and Spree does both or neither. The account gets the email the invitation
 * names, whatever `email` says.
 *
 * A store can require a confirmed email. Spree then creates the account and
 * emails a link, but gives no session: `confirmEmail` is true, there is no
 * `user`, and nobody is signed in. The guest cart waits for them to sign in.
 *
 * With `company` the customer registers it too, and Spree creates both or
 * neither, whether or not it gives a session.
 */
export async function register(
  params: {
    email: string;
    password: string;
    password_confirmation: string;
    first_name?: string;
    last_name?: string;
    phone?: string;
    /**
     * True when the customer ticked the Terms of Service box. Spree records it
     * as a terms_of_service consent (source: registration) on the new customer.
     */
    terms_of_service?: boolean;
    /** The customer fields filled in, from `getRegistrationFields`. */
    custom_fields?: CustomFieldEntry[];
  },
  invitationToken?: string,
  company?: CompanyDetails,
): Promise<
  {
    success: boolean;
    user?: {
      id: string;
      email: string;
      first_name?: string | null;
      last_name?: string | null;
    };
    error?: string;
    /** The account exists, but has to confirm its email before signing in. */
    confirmEmail?: boolean;
    /** The company registered with the account. */
    company?: Company;
    /** The refusal is about the email, such as one that has an account. */
    emailRefused?: boolean;
    /** What the store refused of the company's fields. */
    companyErrors?: CompanyDetailErrors;
  } & Partial<CustomFieldErrors>
> {
  try {
    // The shopper's language, so what the store refuses comes back translated.
    const { locale } = await getLocaleOptions();
    const options = { ...(await getBuyerIpOptions()), locale };
    if (invitationToken) {
      const { token, refresh_token, user } = await registerInvitee(
        invitationToken,
        params,
        options,
      );
      await finalizeAuth(token, refresh_token);
      return { success: true, user };
    }

    const registration = await getClient().customers.create(
      {
        ...params,
        ...(company && {
          company: {
            name: company.name,
            custom_fields: company.customFields,
            ...(company.taxNumber && { tax_identifiers: [company.taxNumber] }),
          },
        }),
      },
      options,
    );
    const registered = registration.company && {
      company: registration.company,
    };
    if (registration.token === null) {
      return { success: true, confirmEmail: true, ...registered };
    }
    await finalizeAuth(registration.token, registration.refresh_token);
    return { success: true, user: registration.user, ...registered };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Registration failed",
      ...(error instanceof SpreeError &&
        error.details?.email && { emailRefused: true }),
      ...customFieldErrors(error, params.custom_fields ?? []),
      ...(company && {
        companyErrors: {
          ...customFieldErrors(error, company.customFields, "company."),
          taxNumberError: taxNumberError(error, "company."),
        },
      }),
    };
  }
}

/**
 * Logout the current user.
 */
export async function logout(): Promise<void> {
  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    try {
      await getClient().auth.logout(
        { refresh_token: refreshToken },
        await getBuyerIpOptions(),
      );
    } catch {
      // Non-fatal — token may already be expired/revoked
    }
  }

  await clearAccessToken();
  await clearRefreshToken();
  await clearAllCartCookies();
  updateTag("customer");
  // Checkout state (address, delivery) is tagged separately: a cart-only clear
  // would leave the previous buyer's checkout data cached after logout.
  updateTag("cart");
  updateTag("checkout");
  updateTag("addresses");
  updateTag("credit-cards");
}

export async function requestPasswordReset(
  email: string,
  redirectUrl?: string,
) {
  return getClient().passwordResets.create(
    {
      email,
      ...(redirectUrl && { redirect_url: redirectUrl }),
    },
    await getBuyerIpOptions(),
  );
}

/**
 * Reset password using a token from the password reset email.
 * On success, the user is automatically logged in and guest cart is associated.
 */
export async function resetPassword(
  token: string,
  password: string,
  passwordConfirmation: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const result = await getClient().passwordResets.update(
      token,
      {
        password,
        password_confirmation: passwordConfirmation,
      },
      await getBuyerIpOptions(),
    );
    await finalizeAuth(result.token, result.refresh_token);
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Password reset failed",
    };
  }
}

/** The customer fields the store asks for at registration, none filled in. */
export async function getRegistrationFields(): Promise<ShopperFields> {
  try {
    const definitions = await listFillableFields(
      getClient(),
      "customer",
      await getLocaleOptions(),
    );
    return { definitions, values: {}, failed: false };
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return { definitions: [], values: {}, failed: true };
  }
}

/** The customer fields the store asks for, with what the customer has saved. */
export async function getProfileFields(): Promise<ShopperFields> {
  const fields = await getRegistrationFields();
  // The customer is read again only for a store that asks, since the values
  // come only on request.
  if (fields.definitions.length === 0) return fields;

  try {
    // `customer.get` takes no `expand` in SDK 6.1.1, so this read goes
    // through `client.request`.
    const customer = await withAuthRefresh((options) =>
      getClient().request<Pick<Customer, "id" | "custom_fields">>(
        "GET",
        "/customers/me",
        { ...options, params: { expand: "custom_fields" } },
      ),
    );
    return {
      ...fields,
      values: savedFieldValues(fields.definitions, customer.custom_fields),
      customerId: customer.id,
    };
  } catch (error) {
    unstable_rethrow(error);
    // A page can't renew an expired session, so the browser asks again.
    if (isAuthError(error)) {
      return { definitions: [], values: {}, failed: true, stale: true };
    }
    console.error(error);
    return { definitions: [], values: {}, failed: true };
  }
}

export async function updateCustomer(data: {
  first_name?: string;
  last_name?: string;
  email?: string;
  current_password?: string;
  /** Only the customer fields to change; a blank value clears one. */
  custom_fields?: CustomFieldEntry[];
}): Promise<
  | {
      success: true;
      customer: Customer;
      /** The new address has to be confirmed before their company can trade. */
      confirmEmail: boolean;
    }
  | ({
      success: false;
      error: string;
      /** The refusal is about `current_password`. */
      passwordRefused: boolean;
    } & CustomFieldErrors)
> {
  try {
    // The shopper's language, so what the store refuses comes back translated.
    const { locale } = await getLocaleOptions();
    const customer = await withAuthRefresh((options) =>
      getClient().customer.update(data, { ...options, locale }),
    );
    updateTag("customer");
    // Another address is not confirmed yet, which can stop a company they
    // registered. Spree takes one only with the password.
    let confirmEmail = false;
    if (data.current_password && !customer.email_confirmed) {
      await renewSession();
      confirmEmail = await noteBlockedCompanies();
    }
    return { success: true, customer, confirmEmail };
  } catch (error) {
    if (isAuthError(error)) {
      await clearAuthCookies();
    }
    return {
      success: false,
      error: error instanceof Error ? error.message : "Update failed",
      // By code: the message comes in the shopper's language.
      passwordRefused:
        error instanceof SpreeError &&
        error.code === "current_password_invalid",
      ...customFieldErrors(error, data.custom_fields ?? []),
    };
  }
}
