import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getUserCampaigns } from "@/lib/db";
import { NavBar } from "@/components/nav-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";

export default async function DashboardPage() {
  const session = await getSession();

  if (!session.userId) {
    redirect("/");
  }

  const campaigns = getUserCampaigns(session.userId);

  return (
    <div className="min-h-screen bg-background">
      <NavBar />

      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold">Your Campaigns</h1>
          <Link href="/campaign/new">
            <Button>New Campaign</Button>
          </Link>
        </div>

        {campaigns.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <p>No campaigns yet. Create your first campaign to get started!</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {campaigns.map((campaign) => (
              <Link key={campaign.id} href={`/campaign/${campaign.id}`}>
                <Card className="hover:shadow-lg transition-shadow cursor-pointer">
                  <CardHeader>
                    <CardTitle className="line-clamp-1">
                      {campaign.product_input.productUrl}
                    </CardTitle>
                    <CardDescription>
                      Created {new Date(campaign.created_at).toLocaleDateString()}
                    </CardDescription>
                  </CardHeader>
                  {campaign.campaign_output && (
                    <CardContent>
                      <p className="text-sm text-muted-foreground">
                        {campaign.campaign_output.emails.length} emails generated
                      </p>
                    </CardContent>
                  )}
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
