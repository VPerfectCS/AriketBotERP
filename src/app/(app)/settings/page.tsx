import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AiSettings } from "~/app/(app)/settings/_components/ai-settings";
import { Alerts } from "~/app/(app)/settings/_components/alerts";
import { ChannelList } from "~/app/(app)/settings/_components/channel-list";
import { Databases } from "~/app/(app)/settings/_components/databases";
import { Decision } from "~/app/(app)/settings/_components/decision";
import { Knowledge } from "~/app/(app)/settings/_components/knowledge";
import { PasswordForm } from "~/app/(app)/settings/_components/password-form";
import { People } from "~/app/(app)/settings/_components/people";
import { Speech } from "~/app/(app)/settings/_components/speech";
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
          <PageSection
            title="Daily check"
            description="Once a day your main bot looks through your databases and tells you what needs attention. It only reads."
          >
            <Alerts />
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
                title="Decision model"
                description="Optional. A small, fast model sorts each question first, so the AI above has less to read."
              >
                <Decision />
              </PageSection>
              <PageSection
                title="Speech"
                description="Optional. A microphone in the chat: people speak, and this service writes it down."
              >
                <Speech />
              </PageSection>
              <PageSection
                title="Company notes"
                description="How your company works, its words and rules. Every bot on this server reads them, so write nothing here that only some people may know."
              >
                <Knowledge />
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
          <PageSection
            title="Your password"
            description="Changing it signs you out on your other devices."
          >
            <PasswordForm />
          </PageSection>
        </Page>
      </main>
    </HydrateClient>
  );
}
