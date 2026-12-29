"use client";

import type {
  Address,
  AddressCreateParams,
  Country,
  CountryCode,
} from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import {
  AccountEmptyState,
  AccountPill,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { AddressEditModal } from "@/components/checkout/AddressEditModal";
import { AddressBlock } from "@/components/order/AddressBlock";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { MapPin, Pencil, Plus, Trash2 } from "@/components/ui/icons";
import type { User } from "@/contexts/AuthContext";
import {
  createAddress,
  deleteAddress,
  updateAddress,
} from "@/lib/data/addresses";
import { getCountry } from "@/lib/data/countries";

/**
 * How a book of addresses is changed. Each function throws an error whose
 * message is shown to the customer.
 */
export interface AddressBookActions {
  create: (address: AddressCreateParams) => Promise<Address>;
  update: (id: string, address: AddressCreateParams) => Promise<Address>;
  remove: (id: string) => Promise<void>;
}

interface AddressCardProps {
  address: Address;
  note?: string | null;
  editable: boolean;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}

function AddressCard({
  address,
  note,
  editable,
  onEdit,
  onDelete,
}: AddressCardProps) {
  const t = useTranslations("address");
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AccountSurface>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <h2 className="text-xs font-normal text-foreground">
          {address.full_name}
        </h2>

        {note && <AccountPill className="w-fit">{note}</AccountPill>}

        {editable && (
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onEdit}
            >
              <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
              {t("edit")}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={deleting}
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  {deleting ? t("deleting") : t("delete")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("deleteAddressTitle")}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t("deleteAddressConfirmation")}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="border border-border bg-muted p-4">
                  <AddressBlock address={address} />
                </div>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    onClick={handleDelete}
                    data-agent-confirm={t("deleteAddressTitle")}
                  >
                    {t("delete")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>

      <div className="mt-5">
        <AddressBlock address={address} hideName />
      </div>
    </AccountSurface>
  );
}

/** The address an action saved, or its error thrown for the form to show. */
function saved(
  result:
    | { success: true; address: Address }
    | { success: false; error: string },
): Address {
  if (!result.success) throw new Error(result.error);
  return result.address;
}

interface AddressManagementProps {
  initialAddresses: Address[];
  countries: Country[];
  user?: User | null;
  labels: {
    title: string;
    description: string;
    emptyTitle: string;
    emptyDescription: string;
  };
  /** Where changes go; the customer's own address book when left out. */
  actions?: AddressBookActions;
  /** Whether addresses can be added. */
  canAdd?: boolean;
  /** Whether an address can be edited and deleted; all can when left out. */
  canEdit?: (address: Address) => boolean;
  /** A label on an address, such as which company it comes from. */
  addressNote?: (address: Address) => string | null;
}

export function AddressManagement({
  initialAddresses,
  countries,
  user,
  labels,
  actions,
  canAdd = true,
  canEdit = () => true,
  addressNote,
}: AddressManagementProps) {
  const t = useTranslations("address");
  const book: AddressBookActions = actions ?? {
    create: async (data) => saved(await createAddress(data)),
    update: async (id, data) => saved(await updateAddress(id, data)),
    remove: async (id) => {
      const result = await deleteAddress(id);
      if (!result.success) throw new Error(t("failedToDeleteAddress"));
    },
  };
  const [addresses, setAddresses] = useState<Address[]>(initialAddresses);
  // The page reads the book again after a change, and after a refusal, which
  // can mean that someone else changed it.
  const [loadedAddresses, setLoadedAddresses] = useState(initialAddresses);
  if (loadedAddresses !== initialAddresses) {
    setLoadedAddresses(initialAddresses);
    setAddresses(initialAddresses);
  }
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);

  const fetchStates = useCallback(async (countryIso: CountryCode) => {
    try {
      const country = await getCountry(countryIso);
      return country?.states ?? [];
    } catch {
      return [];
    }
  }, []);

  const handleEdit = (address: Address) => {
    setEditingAddress(address);
    setModalOpen(true);
  };

  const handleAdd = () => {
    setEditingAddress(null);
    setModalOpen(true);
  };

  const handleSave = async (data: AddressCreateParams, id?: string) => {
    if (id) {
      const address = await book.update(id, data);
      // Update just the one address in state
      setAddresses((prev) =>
        prev.map((addr) => (addr.id === id ? address : addr)),
      );
    } else {
      const address = await book.create(data);
      // The page may have read the new address already.
      setAddresses((prev) =>
        prev.some(({ id }) => id === address.id) ? prev : [...prev, address],
      );
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await book.remove(id);
      setAddresses((prev) => prev.filter((addr) => addr.id !== id));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("failedToDeleteAddress"),
      );
    }
  };

  const isEmpty = addresses.length === 0;

  return (
    <>
      <div className="space-y-6">
        <AccountSurface>
          <AccountSectionHeader
            as="h1"
            title={labels.title}
            description={labels.description}
            action={
              isEmpty || !canAdd ? undefined : (
                <Button type="button" onClick={handleAdd}>
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  {t("addAddress")}
                </Button>
              )
            }
          />
        </AccountSurface>

        {isEmpty ? (
          <AccountEmptyState
            icon={<MapPin aria-hidden="true" className="h-5 w-5" />}
            title={labels.emptyTitle}
            description={labels.emptyDescription}
            action={
              canAdd && (
                <Button type="button" onClick={handleAdd}>
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  {t("addFirstAddress")}
                </Button>
              )
            }
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {addresses.map((address) => (
              <AddressCard
                key={address.id}
                address={address}
                note={addressNote?.(address)}
                editable={canEdit(address)}
                onEdit={() => handleEdit(address)}
                onDelete={() => handleDelete(address.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Outside the space-y wrapper: the dialog renders in place, and
          space-y would give its backdrop a bottom margin. */}
      {modalOpen && (
        <AddressEditModal
          address={editingAddress}
          countries={countries}
          fetchStates={fetchStates}
          onSave={handleSave}
          onClose={() => setModalOpen(false)}
          user={!editingAddress ? user : undefined}
        />
      )}
    </>
  );
}
