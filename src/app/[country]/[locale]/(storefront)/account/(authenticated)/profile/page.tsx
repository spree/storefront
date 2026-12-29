import { connection } from "next/server";
import { routeParams } from "@/i18n/route-params";
import { getProfileFields } from "@/lib/data/customer";
import { ProfileContent } from "./ProfileContent";

interface ProfilePageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default async function ProfilePage({ params }: ProfilePageProps) {
  await connection();
  const { country } = routeParams(await params);

  return (
    <ProfileContent country={country} customFields={await getProfileFields()} />
  );
}
