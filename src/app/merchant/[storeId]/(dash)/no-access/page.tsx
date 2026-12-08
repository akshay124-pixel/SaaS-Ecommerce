import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";

export const metadata = { title: "No access" };

export default async function NoAccess({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  return (
    <EmptyState
      icon={<ShieldOff />}
      title="You don't have access to this area"
      description="Your role in this store doesn't include this section. Ask the store owner if you need access."
      action={
        <Button asChild variant="outline">
          <Link href={`/merchant/${storeId}`}>Back to dashboard</Link>
        </Button>
      }
    />
  );
}
