"use client";

import type {
  Address,
  AddressCreateParams,
  Country,
  CountryCode,
} from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import {
  AccountEmptyState,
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

interface AddressCardProps {
  address: Address;
  onEdit: () => void;
  onDelete: () => void;
}

function AddressCard({ address, onEdit, onDelete }: AddressCardProps) {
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

        <div className="flex shrink-0 flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onEdit}>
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
      </div>

      <div className="mt-5">
        <AddressBlock address={address} hideName />
      </div>
    </AccountSurface>
  );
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
}

export function AddressManagement({
  initialAddresses,
  countries,
  user,
  labels,
}: AddressManagementProps) {
  const t = useTranslations("address");
  const [addresses, setAddresses] = useState<Address[]>(initialAddresses);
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
      const result = await updateAddress(id, data);
      if (!result.success) {
        throw new Error(result.error);
      }
      // Update just the one address in state
      if (result.address) {
        setAddresses((prev) =>
          prev.map((addr) => (addr.id === id ? result.address! : addr)),
        );
      }
    } else {
      const result = await createAddress(data);
      if (!result.success) {
        throw new Error(result.error);
      }
      // Append the new address
      if (result.address) {
        setAddresses((prev) => [...prev, result.address!]);
      }
    }
  };

  const handleDelete = async (id: string) => {
    const result = await deleteAddress(id);
    if (result.success) {
      setAddresses((prev) => prev.filter((addr) => addr.id !== id));
    } else {
      alert(t("failedToDeleteAddress"));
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
              isEmpty ? undefined : (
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
              <Button type="button" onClick={handleAdd}>
                <Plus aria-hidden="true" className="h-4 w-4" />
                {t("addFirstAddress")}
              </Button>
            }
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {addresses.map((address) => (
              <AddressCard
                key={address.id}
                address={address}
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
