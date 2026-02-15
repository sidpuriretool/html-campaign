import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getCampaign } from "@/lib/db";

type Params = {
  params: Promise<{
    id: string;
  }>;
};

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const session = await getSession();

    if (!session.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const campaign = getCampaign(id);

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    if (campaign.user_id !== session.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    return NextResponse.json(campaign.campaign_output);
  } catch (error: any) {
    console.error("Campaign fetch error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch campaign" },
      { status: 500 }
    );
  }
}
