import { type NextRequest, NextResponse } from "next/server";
import { isPrefixedId, streamPrivateFile } from "@/lib/spree";

/** Streams the document sent with a company's exemption certificate. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ companyId: string; id: string }> },
) {
  const { companyId, id } = await params;
  if (![companyId, id].every(isPrefixedId)) {
    return new NextResponse(null, { status: 404 });
  }

  return streamPrivateFile(
    `/companies/${companyId}/tax_exemption_certificates/${id}/download`,
  );
}
