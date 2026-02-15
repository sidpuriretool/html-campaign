import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getCampaign, updateCampaign } from "@/lib/db";
import { editEmail } from "@/lib/codex";

type Params = {
  params: Promise<{
    id: string;
  }>;
};

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = await getSession();

    if (!session.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { emailType, editInstruction } = await req.json();

    if (!emailType || !editInstruction) {
      return NextResponse.json(
        { error: "Missing emailType or editInstruction" },
        { status: 400 }
      );
    }

    const campaign = getCampaign(id);

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    if (campaign.user_id !== session.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    if (!campaign.thread_id) {
      return NextResponse.json(
        { error: "Campaign has no thread ID" },
        { status: 400 }
      );
    }

    // Edit email with Codex
    const result = await editEmail(
      campaign.thread_id,
      emailType,
      editInstruction
    );

    // Update campaign with new results
    updateCampaign(id, {
      campaign_output: result,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    console.error("Email edit error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to edit email" },
      { status: 500 }
    );
  }
}
