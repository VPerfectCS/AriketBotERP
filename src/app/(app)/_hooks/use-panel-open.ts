"use client";

import { useSyncExternalStore } from "react";

import { createOpenStore } from "~/app/(app)/_utils/open-store";

const store = createOpenStore({
  storageKey: "botstack:panel-open",
  wideQuery: "(min-width: 1024px)",
});

/**
 * Whether the side panel is open, whether it covers the chat (below 1024 px), and the setter.
 * Wide screens keep the choice per browser and open by default; narrow ones start closed and store nothing.
 * The server and hydration render it closed, since only the browser knows the stored choice and the width.
 */
export const usePanelOpen = (): [
  open: boolean,
  setOpen: (open: boolean) => void,
  coversChat: boolean,
] => [
  useSyncExternalStore(store.subscribe, store.readOpen, () => false),
  store.writeOpen,
  useSyncExternalStore(
    store.subscribe,
    () => !store.isWide(),
    () => false,
  ),
];
