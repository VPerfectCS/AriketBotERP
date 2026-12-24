import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AiSettings } from "~/app/(app)/settings/_components/ai-settings";
import { ChannelList } from "~/app/(app)/settings/_components/channel-list";
import { Databases } from "~/app/(app)/settings/_components/databases";
import { People } from "~/app/(app)/settings/_components/people";
import { Tracing } from "~/app/(app)/settings/_components/tracing";
import { Button } from "~/design-system/components/button";
import { Page, PageHeader, PageSection } from "~/design-system/components/page";
import { auth } from "~/server/better-auth";
import { getSession } from "~/server/better-auth/server";
import { isAdmin } from "~/server/accounts/people";
import { db } from "~/server/db";
import { HydrateClient, prefetch, trpc } from "~/trpc/server";

const signOut = async () => {
  "use server";
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ slack?: string | string[] }>;
}) {
  const session = await getSession();
  if (session === null) redirect("/");
  await prefetch(trpc.channels.list.queryOptions());
  const admin = await isAdmin(db, session.user.id);
  const { slack } = await searchParams;

  return (
    <HydrateClient>
      <main>
        <Page width="narrow">
          <PageHeader
            title="Settings"
            actions={
              <form action={signOut}>
                <Button type="submit" variant="ghost">
                  Sign out
                </Button>
              </form>
            }
          />
          <PageSection
            title="Your Odoo databases"
            description="Your bots work with your own Odoo login, so they see and do only what you may."
          >
            <Databases />
          </PageSection>
          {admin ? (
            <>
              <PageSection
                title="AI"
                description="The service your bots think with, for everyone on this server."
              >
                <AiSettings />
              </PageSection>
              <PageSection
                title="People"
                description="Only people you add can sign in."
              >
                <People />
              </PageSection>
              <PageSection
                title="Tracing"
                description="Optional. See what your bots did, and why one was slow or failed."
              >
                <Tracing />
              </PageSection>
            </>
          ) : null}
          <PageSection
            title="Channels"
            description="Talk to your bots from the apps you already use."
          >
            <ChannelList returnedFromSlack={slack === "done"} />
          </PageSection>
        </Page>
      </main>
    </HydrateClient>
  );
}
