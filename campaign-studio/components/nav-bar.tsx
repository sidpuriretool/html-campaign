import { getSession } from "@/lib/session";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export async function NavBar() {
  const session = await getSession();

  const handleLogout = async () => {
    "use server";
    const session = await getSession();
    session.destroy();
  };

  return (
    <nav className="border-b bg-background">
      <div className="container mx-auto px-4 py-3 flex items-center justify-between">
        <Link href="/dashboard" className="text-xl font-bold">
          Campaign Studio
        </Link>

        {session.userId && (
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">{session.username}</span>
            <form action={handleLogout}>
              <Button type="submit" variant="outline" size="sm">
                Logout
              </Button>
            </form>
          </div>
        )}
      </div>
    </nav>
  );
}
