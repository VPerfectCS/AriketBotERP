"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { createOpenStore } from "~/app/(app)/_utils/open-store";

const store = createOpenStore({
  storageKey: "ariketboterp:rail-open",
  wideQuery: "(min-width: 768px)",
});

/**
 * Whether the left column shows beside a chat, whether it covers the chat (below 768 px), and the setter.
 * Only a chat can hide it: on every other page it is the way back, so it is always "fixed" there.
 * "unknown" is the server's and hydration's answer, since only the browser knows the width and the stored choice.
 */
export const useRailOpen = () => {
  const onChat = /^\/bots\/(?!new\b)[^/]+/.test(usePathname());
  const open = useSyncExternalStore(
    store.subscribe,
    () => (store.readOpen() ? "open" : "closed"),
    () => "unknown" as const,
  );
  const narrow = useSyncExternalStore(
    store.subscribe,
    () => !store.isWide(),
    () => false,
  );
  return {
    state: onChat ? open : ("fixed" as const),
    coversChat: onChat && narrow,
    setOpen: store.writeOpen,
  };
};
