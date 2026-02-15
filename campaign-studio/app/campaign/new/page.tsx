"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";

type StreamEvent = {
  type: string;
  message?: string;
  prompt?: string;
  event?: any;
  id?: string;
  error?: string;
};

export default function NewCampaignPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [streamEvents, setStreamEvents] = useState<StreamEvent[]>([]);
  const [productUrl, setProductUrl] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    setStreamEvents([]);

    try {
      const res = await fetch("/api/campaign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productUrl }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Failed to generate campaign");
        setLoading(false);
        return;
      }

      // Read the event stream
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error("No response body");
      }

      let campaignId = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = JSON.parse(line.slice(6));

            if (data.type === "campaign_id") {
              campaignId = data.id;
            } else if (data.type === "error") {
              setError(data.error);
              setLoading(false);
              return;
            } else {
              setStreamEvents((prev) => [...prev, data]);
            }
          }
        }
      }

      if (campaignId) {
        router.push(`/campaign/${campaignId}`);
      }
    } catch (err) {
      setError("An error occurred");
      setLoading(false);
    }
  };

  const formatEvent = (event: StreamEvent) => {
    if (event.type === "status") {
      return { content: `$ ${event.message}` };
    }

    if (event.type === "prompt") {
      return { content: `\n📝 PROMPT SENT TO CODEX:\n${'='.repeat(60)}\n${event.prompt}\n${'='.repeat(60)}\n` };
    }

    if (event.type === "codex_event" && event.event) {
      const e = event.event;
      const timestamp = new Date().toLocaleTimeString();

      // Thread started
      if (e.type === "thread.started") {
        return { content: `[${timestamp}] 🚀 Codex thread started (ID: ${e.thread_id})` };
      }

      // Turn events
      if (e.type === "turn.started") {
        return { content: `\n[${timestamp}] 🔄 Starting new turn...\n` };
      }

      if (e.type === "turn.completed") {
        return { content: `[${timestamp}] ✅ Turn completed\n` };
      }

      // Item completed
      if (e.type === "item.completed" && e.item) {
        const item = e.item;

        // Reasoning (Codex thinking)
        if (item.type === "reasoning") {
          return { content: `[${timestamp}] 💭 ${item.text}` };
        }

        // Agent message (Codex output)
        if (item.type === "agent_message") {
          // Try to parse if it's JSON
          try {
            const parsed = JSON.parse(item.text);
            return { content: `[${timestamp}] 🤖 Agent response:\n${JSON.stringify(parsed, null, 2)}` };
          } catch {
            return { content: `[${timestamp}] 🤖 ${item.text}` };
          }
        }

        // File changes
        if (item.type === "file_change" && item.changes) {
          const changes = item.changes.map((c: any) => `${c.kind}: ${c.path}`).join(", ");
          return { content: `[${timestamp}] 📝 File changes: ${changes}` };
        }

        // Command execution
        if (item.type === "command_execution" && item.command) {
          const output = item.aggregated_output ? `\n  Output: ${item.aggregated_output.slice(0, 200)}` : "";
          return { content: `[${timestamp}] ⚡ Command: ${item.command}${output}` };
        }

        // MCP tool calls
        if (item.type === "mcp_tool_call") {
          return { content: `[${timestamp}] 🔧 MCP: ${item.server}/${item.tool}` };
        }

        // Web search
        if (item.type === "web_search") {
          return { content: `[${timestamp}] 🔍 Searching: ${item.query}` };
        }

        // Todo list
        if (item.type === "todo_list") {
          const todos = item.items.map((t: any) => `${t.completed ? '✓' : '○'} ${t.text}`).join('\n  ');
          return { content: `[${timestamp}] 📋 Plan:\n  ${todos}` };
        }

        // Error
        if (item.type === "error") {
          return { content: `[${timestamp}] ❌ Error: ${item.message}` };
        }
      }

      // Item started
      if (e.type === "item.started" && e.item) {
        const item = e.item;

        if (item.type === "command_execution") {
          return { content: `[${timestamp}] ⚙️ Running: ${item.command}` };
        }

        if (item.type === "file_change") {
          return { content: `[${timestamp}] 📂 Modifying files...` };
        }

        if (item.type === "mcp_tool_call") {
          return { content: `[${timestamp}] 🔧 Calling ${item.server}/${item.tool}...` };
        }
      }

      // Fallback
      return { content: `[${timestamp}] 📡 ${e.type}` };
    }

    return { content: JSON.stringify(event) };
  };

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b bg-background">
        <div className="container mx-auto px-4 py-3">
          <Button variant="ghost" onClick={() => router.back()}>
            ← Back
          </Button>
        </div>
      </nav>

      <div className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>New Email Campaign</CardTitle>
                <CardDescription>
                  Paste a product page URL and let Codex extract everything
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="productUrl">Product Page URL *</Label>
                    <Input
                      id="productUrl"
                      type="url"
                      value={productUrl}
                      onChange={(e) => setProductUrl(e.target.value)}
                      placeholder="https://www.amazon.com/dp/... or any product page URL"
                      required
                    />
                    <p className="text-xs text-muted-foreground">
                      Paste any product page link. Codex will extract all details automatically.
                    </p>
                  </div>

                  {error && (
                    <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm">
                      {error}
                    </div>
                  )}

                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Generating campaign...
                      </>
                    ) : (
                      "Generate Campaign"
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {loading && (
            <div className="lg:col-span-1">
              <Card className="sticky top-4">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Codex Agent Activity
                  </CardTitle>
                  <CardDescription>Watch Codex work in real-time</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="bg-black text-green-400 p-4 rounded font-mono text-xs max-h-[600px] overflow-y-auto">
                    {streamEvents.length === 0 ? (
                      <div className="text-green-500 animate-pulse">
                        $ Waiting for Codex to start...
                      </div>
                    ) : (
                      streamEvents.map((event, i) => {
                        const formatted = formatEvent(event);
                        return (
                          <div key={i} className="mb-1 whitespace-pre-wrap">
                            {formatted.content}
                          </div>
                        );
                      })
                    )}
                    <div className="text-green-500 animate-pulse mt-2">█</div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
