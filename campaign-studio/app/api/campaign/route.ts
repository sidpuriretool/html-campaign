import { NextRequest } from "next/server";
import { getSession } from "@/lib/session";
import { createCampaign, updateCampaign } from "@/lib/db";
import { generateCampaignStream } from "@/lib/codex";
import { randomUUID } from "crypto";
import type { ProductInput } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();

    if (!session.userId) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const productUrl = body.productUrl;

    // Validate input
    if (!productUrl) {
      return new Response(
        JSON.stringify({ error: "Product URL is required" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const productInput: ProductInput = { productUrl };

    const campaignId = randomUUID();

    // Create campaign in DB
    createCampaign(campaignId, session.userId, JSON.stringify(productInput));

    // Stream the generation process
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const event of generateCampaignStream(productInput)) {
            const message = `data: ${JSON.stringify(event)}\n\n`;
            controller.enqueue(encoder.encode(message));

            // If this is the final result, update DB
            if (event.type === "complete") {
              updateCampaign(campaignId, {
                thread_id: event.threadId,
                campaign_output: event.result,
              });

              // Send the campaign ID
              const finalMessage = `data: ${JSON.stringify({
                type: "campaign_id",
                id: campaignId,
              })}\n\n`;
              controller.enqueue(encoder.encode(finalMessage));
            }
          }
          controller.close();
        } catch (error: any) {
          const errorMessage = `data: ${JSON.stringify({
            type: "error",
            error: error.message || "Failed to generate campaign",
          })}\n\n`;
          controller.enqueue(encoder.encode(errorMessage));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error: any) {
    console.error("Campaign generation error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Failed to generate campaign" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
