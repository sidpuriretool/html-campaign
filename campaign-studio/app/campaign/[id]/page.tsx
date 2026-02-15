"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, Maximize2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { CampaignOutput, Email } from "@/lib/types";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default function CampaignPage({ params }: PageProps) {
  const router = useRouter();
  const [campaignId, setCampaignId] = useState<string>("");
  const [campaign, setCampaign] = useState<CampaignOutput | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [editInstruction, setEditInstruction] = useState("");
  const [editLoading, setEditLoading] = useState(false);
  const [error, setError] = useState("");
  const [previewEmail, setPreviewEmail] = useState<Email | null>(null);

  useEffect(() => {
    params.then((p) => {
      setCampaignId(p.id);
      loadCampaign(p.id);
    });
  }, [params]);

  const loadCampaign = async (id: string) => {
    try {
      const res = await fetch(`/api/campaign/${id}`);
      if (res.ok) {
        const data = await res.json();
        setCampaign(data);
      } else {
        setError("Failed to load campaign");
      }
    } catch (err) {
      setError("An error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = async (emailType: string) => {
    if (!editInstruction.trim()) return;

    setEditLoading(true);
    setError("");

    try {
      const res = await fetch(`/api/campaign/${campaignId}/edit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailType,
          editInstruction: editInstruction.trim(),
        }),
      });

      const data = await res.json();

      if (res.ok) {
        setCampaign(data);
        setEditInstruction("");
        setEditingEmail(null);
      } else {
        setError(data.error || "Failed to edit email");
      }
    } catch (err) {
      setError("An error occurred");
    } finally {
      setEditLoading(false);
    }
  };

  const getEmailTypeBadge = (type: string) => {
    const badges = {
      launch: { label: "Launch", variant: "default" as const },
      promo: { label: "Promo", variant: "secondary" as const },
      abandoned_cart: { label: "Abandoned Cart", variant: "outline" as const },
    };
    return badges[type as keyof typeof badges] || badges.launch;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (error && !campaign) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <Button onClick={() => router.push("/dashboard")}>Back to Dashboard</Button>
        </div>
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Campaign not found</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b bg-background">
        <div className="container mx-auto px-4 py-3">
          <Button variant="ghost" onClick={() => router.push("/dashboard")}>
            ← Back to Dashboard
          </Button>
        </div>
      </nav>

      <div className="container mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-8">Email Campaign</h1>

        <div className="grid gap-6 lg:grid-cols-3 mb-8">
          {campaign.emails.map((email) => {
            const badge = getEmailTypeBadge(email.type);
            const isEditing = editingEmail === email.type;

            return (
              <Card key={email.type} className="flex flex-col">
                <CardHeader>
                  <div className="flex items-center justify-between mb-2">
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPreviewEmail(email)}
                      >
                        <Maximize2 className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingEmail(isEditing ? null : email.type);
                          setEditInstruction("");
                          setError("");
                        }}
                      >
                        {isEditing ? "Cancel" : "Edit"}
                      </Button>
                    </div>
                  </div>
                  <CardTitle className="text-lg">{email.subject_line}</CardTitle>
                  <CardDescription className="text-xs">
                    {email.preview_text}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col">
                  {isEditing && (
                    <div className="mb-4 space-y-2">
                      <Input
                        placeholder="Enter edit instruction..."
                        value={editInstruction}
                        onChange={(e) => setEditInstruction(e.target.value)}
                        disabled={editLoading}
                      />
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={() => handleEdit(email.type)}
                        disabled={editLoading || !editInstruction.trim()}
                      >
                        {editLoading ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Applying edit...
                          </>
                        ) : (
                          "Apply Edit"
                        )}
                      </Button>
                    </div>
                  )}

                  <div className="border rounded-md overflow-hidden flex-1">
                    <iframe
                      srcDoc={email.html}
                      title={`${email.type} email preview`}
                      className="w-full h-[500px] bg-white"
                      sandbox="allow-same-origin"
                    />
                  </div>

                  <div className="mt-4 space-y-1 text-xs text-muted-foreground">
                    <p>
                      <strong>Audience:</strong> {email.audience}
                    </p>
                    <p>
                      <strong>Send timing:</strong> {email.send_timing}
                    </p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm mb-8">
            {error}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Campaign Strategy Brief</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="prose prose-sm max-w-none">
              <ReactMarkdown>{campaign.campaign_brief}</ReactMarkdown>
            </div>
          </CardContent>
        </Card>

        {/* Full-size Email Preview Modal */}
        <Dialog open={!!previewEmail} onOpenChange={(open) => !open && setPreviewEmail(null)}>
          <DialogContent className="max-w-[650px] max-h-[90vh] overflow-auto">
            <DialogHeader>
              <DialogTitle>
                {previewEmail && (
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={getEmailTypeBadge(previewEmail.type).variant}>
                        {getEmailTypeBadge(previewEmail.type).label}
                      </Badge>
                      <span className="text-sm font-normal text-muted-foreground">
                        Email Preview
                      </span>
                    </div>
                    <p className="text-base font-semibold">{previewEmail.subject_line}</p>
                    <p className="text-xs text-muted-foreground font-normal">
                      {previewEmail.preview_text}
                    </p>
                  </div>
                )}
              </DialogTitle>
            </DialogHeader>
            {previewEmail && (
              <div className="mt-4">
                <iframe
                  srcDoc={previewEmail.html}
                  style={{ width: 600, height: 800, border: "none" }}
                  sandbox=""
                  title={`${previewEmail.type} preview`}
                  className="mx-auto bg-white"
                />
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
