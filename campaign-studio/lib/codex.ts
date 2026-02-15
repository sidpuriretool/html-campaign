import { Codex } from "@openai/codex-sdk";
import { randomUUID } from "crypto";
import path from "path";
import fs from "fs/promises";
import type { ProductInput, CampaignOutput, Email } from "./types";
import { campaignOutputSchema } from "./schemas";

const WORKSPACE_TEMPLATE_DIR = path.join(process.cwd(), "workspace-template");
const WORKSPACES_DIR = path.join(process.cwd(), "workspaces");

// Map thread IDs to workspace directories
const workspaceMap = new Map<string, string>();

async function ensureWorkspacesDir() {
  await fs.mkdir(WORKSPACES_DIR, { recursive: true });
}

async function copyTemplateFiles(workspaceDir: string) {
  const rulesDir = path.join(workspaceDir, "rules");
  await fs.mkdir(rulesDir, { recursive: true });

  await fs.copyFile(
    path.join(WORKSPACE_TEMPLATE_DIR, "AGENTS.md"),
    path.join(workspaceDir, "AGENTS.md")
  );

  await fs.copyFile(
    path.join(WORKSPACE_TEMPLATE_DIR, "rules", "email-html-rules.md"),
    path.join(rulesDir, "email-html-rules.md")
  );
}

async function writeProductData(workspaceDir: string, productData: ProductInput) {
  const inputDir = path.join(workspaceDir, "input");
  await fs.mkdir(inputDir, { recursive: true });

  try {
    // Fetch the product page HTML
    const response = await fetch(productData.productUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch product page: ${response.status} ${response.statusText}`);
    }

    const html = await response.text();

    // Save both the URL and the fetched HTML
    await fs.writeFile(
      path.join(inputDir, "product-page.html"),
      html
    );

    await fs.writeFile(
      path.join(inputDir, "product-url.txt"),
      productData.productUrl
    );
  } catch (error: any) {
    throw new Error(`Failed to fetch product page: ${error.message}`);
  }
}

const GENERATION_PROMPT = `Generate a complete HTML email campaign for the product in input/product-page.html.

Follow the email HTML requirements in rules/email-html-rules.md.

Create 3 emails:
1. Launch email - announce the product
2. Promo email - 20% off promotion
3. Abandoned cart email - gentle reminder

Also create a campaign strategy brief with subject lines, A/B test ideas, and send timing recommendations.

Return the complete campaign matching the outputSchema format.`;

export async function* generateCampaignStream(
  productData: ProductInput
): AsyncGenerator<any> {
  await ensureWorkspacesDir();

  const workspaceId = randomUUID();
  const workspaceDir = path.join(WORKSPACES_DIR, workspaceId);

  try {
    await fs.mkdir(workspaceDir, { recursive: true });
    await copyTemplateFiles(workspaceDir);
    await writeProductData(workspaceDir, productData);

    yield { type: "status", message: "Workspace created, starting Codex..." };

    const codex = new Codex();
    const thread = codex.startThread({
      workingDirectory: workspaceDir,
      skipGitRepoCheck: true,
      sandboxMode: "workspace-write",
    });

    yield { type: "status", message: "Codex thread started, generating emails..." };
    yield { type: "prompt", prompt: GENERATION_PROMPT };

    const { events } = await thread.runStreamed(GENERATION_PROMPT, {
      outputSchema: campaignOutputSchema,
    });

    let result: any = null;

    for await (const event of events) {
      // Log the event structure for debugging
      console.log("Codex event:", JSON.stringify(event, null, 2));

      // Capture the structured output from agent_message
      if (event.type === "item.completed" && event.item?.type === "agent_message") {
        try {
          result = JSON.parse(event.item.text);
        } catch (error) {
          console.error("Failed to parse agent_message as JSON:", error);
        }
      }

      // Forward all Codex events to the client
      yield { type: "codex_event", event };
    }

    if (!result) {
      throw new Error("Codex did not return structured output");
    }

    // Store workspace mapping for later edits
    if (thread.id) {
      workspaceMap.set(thread.id, workspaceDir);
    }

    yield {
      type: "complete",
      threadId: thread.id,
      result,
    };
  } catch (error) {
    // Clean up workspace on error
    await fs.rm(workspaceDir, { recursive: true, force: true });
    throw error;
  }
}

export async function editEmail(
  threadId: string,
  emailType: "launch" | "promo" | "abandoned_cart",
  editInstruction: string
): Promise<CampaignOutput> {
  const codex = new Codex();
  const thread = codex.resumeThread(threadId);

  const editPrompt = `The user wants to edit the ${emailType} email.
Their instruction: "${editInstruction}"

Apply this edit to the ${emailType} email only. Keep the other emails unchanged.
Return the complete updated campaign (all 3 emails + brief) matching the outputSchema format.`;

  const { events } = await thread.runStreamed(editPrompt, {
    outputSchema: campaignOutputSchema,
  });

  let result: CampaignOutput | null = null;

  // Capture the structured output from agent_message
  for await (const event of events) {
    if (event.type === "item.completed" && event.item?.type === "agent_message") {
      try {
        result = JSON.parse(event.item.text) as CampaignOutput;
      } catch (error) {
        console.error("Failed to parse agent_message as JSON:", error);
      }
    }
  }

  if (!result) {
    throw new Error("Codex did not return structured output");
  }

  return result;
}

export async function cleanupWorkspace(workspaceId: string) {
  const workspaceDir = path.join(WORKSPACES_DIR, workspaceId);
  await fs.rm(workspaceDir, { recursive: true, force: true });
}
