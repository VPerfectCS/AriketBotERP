"use client";

import { useQuery } from "@tanstack/react-query";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { AnimatePresence, motion as animated } from "motion/react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useState } from "react";

import {
  AccountMenu,
  type AccountUser,
} from "~/app/(app)/_components/account-menu";
import { CreateBotDialog } from "~/app/(app)/_components/create-bot-dialog";
import { RailBot } from "~/app/(app)/_components/rail-bot";
import { useRailOpen } from "~/app/(app)/_hooks/use-rail-open";
import { IconButton } from "~/design-system/components/button";
import { Tooltip } from "~/design-system/components/tooltip";
import {
  IconCircleWarning,
  IconBlocks,
  IconBlocksFill,
  IconPlus,
} from "~/design-system/icons";
import { cx } from "~/design-system/lib/cx";
import { motion } from "~/styles/motion";
import { useTRPC } from "~/trpc/react";

/** The `id` of the column, for the control that opens it. */
export const railId = "rail";

const workingRefetchMilliseconds = 3000;

/** The signed-in app's left column: every bot's mascot, a new bot, then Settings. */
export function Rail({ user }: { user: AccountUser }) {
  const trpc = useTRPC();
  // While a bot works away from its chat, check back so the rail stops its thinking when it finishes.
  const bots = useQuery(
    trpc.bots.list.queryOptions(undefined, {
      refetchInterval: (query) =>
        query.state.data?.some((bot) => bot.working) === true
          ? workingRefetchMilliseconds
          : false,
    }),
  );
  const { botId } = useParams<{ botId?: string }>();
  const pathname = usePathname();
  const inSettings = pathname.startsWith("/settings");
  const inConnections = pathname.startsWith("/connections");
  const [creating, setCreating] = useState(false);
  const { state, coversChat, setOpen } = useRailOpen();
  const covering = coversChat && state === "open";
  const close = () => setOpen(false);
  useShortcut("escape", close, {
    allowInInput: true,
    when: () => covering && !creating,
    description: "Close the sidebar",
  });

  return (
    <>
      {covering ? (
        // A tap anywhere on the chat closes the column over it, like a sheet's backdrop.
        <div aria-hidden className="fixed inset-0 z-20" onClick={close} />
      ) : null}
      <nav
        id={railId}
        // Whichever link is followed, the menu's included, the column is out of the way on the next chat.
        onClick={(event) => {
          if (
            covering &&
            event.target instanceof Element &&
            event.target.closest("a") !== null
          )
            close();
        }}
        aria-label="Main"
        className={cx(
          "sticky top-0 flex h-dvh w-20 shrink-0 flex-col items-center gap-2 border-r border-line bg-canvas py-3",
          state === "closed" && "hidden",
          // Until the browser has told us, a phone shows the chat alone.
          state === "unknown" && "max-md:hidden",
          covering && "fixed left-0 z-20 shadow-high",
        )}
      >
        {bots.isError ? (
          <Tooltip content="Your bots didn't load" side="right">
            <IconButton
              size="lg"
              aria-label="Reload your bots"
              className="text-critical-ink"
              onClick={() => void bots.refetch()}
            >
              <IconCircleWarning />
            </IconButton>
          </Tooltip>
        ) : (
          <ul
            aria-label="Your bots"
            className="flex min-h-0 flex-col items-center gap-2 overflow-y-auto p-1"
          >
            <AnimatePresence initial={false}>
              {(bots.data ?? []).map((bot) => (
                <animated.li
                  key={bot.id}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: motion.base, ease: motion.ease }}
                >
                  <RailBot bot={bot} selected={bot.id === botId} />
                </animated.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        <Tooltip content="New bot" side="right">
          <IconButton
            size="lg"
            aria-label="New bot"
            onClick={() => setCreating(true)}
          >
            <IconPlus />
          </IconButton>
        </Tooltip>
        <CreateBotDialog open={creating} onOpenChange={setCreating} />
        <Tooltip content="Connections" side="right">
          <IconButton
            size="lg"
            aria-label="Connections"
            aria-current={inConnections ? "page" : undefined}
            className="mt-auto aria-[current=page]:bg-wash-strong aria-[current=page]:text-ink"
            render={<Link href="/connections" />}
          >
            {inConnections ? <IconBlocksFill /> : <IconBlocks />}
          </IconButton>
        </Tooltip>
        <AccountMenu user={user} inSettings={inSettings} />
      </nav>
    </>
  );
}
