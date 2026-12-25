/** One side of the screen that opens and closes: on a wide screen kept per browser, on a narrow one closed at first and never stored. */
export const createOpenStore = ({
  storageKey,
  wideQuery,
}: {
  storageKey: string;
  wideQuery: string;
}) => {
  const changeEvent = `${storageKey}-change`;
  // This page view's choices: the wide one for when storage is blocked, and the narrow one.
  const chosen: { open?: boolean; narrowOpen?: boolean } = {};

  const subscribe = (onChange: () => void) => {
    const wide = window.matchMedia(wideQuery);
    window.addEventListener("storage", onChange);
    window.addEventListener(changeEvent, onChange);
    wide.addEventListener("change", onChange);
    return () => {
      window.removeEventListener("storage", onChange);
      window.removeEventListener(changeEvent, onChange);
      wide.removeEventListener("change", onChange);
    };
  };

  const isWide = () => window.matchMedia(wideQuery).matches;

  const readOpen = () => {
    // On a narrow screen it covers the chat, so it starts closed whatever was chosen on a wide one.
    if (!isWide()) return chosen.narrowOpen ?? false;
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored === "true" || stored === "false") return stored === "true";
    } catch {
      // Blocked storage falls back to this page view's choice.
    }
    return chosen.open ?? true;
  };

  const writeOpen = (open: boolean) => {
    if (isWide()) {
      chosen.open = open;
      try {
        localStorage.setItem(storageKey, String(open));
      } catch {
        // `chosen` still holds it for this page view.
      }
    } else {
      chosen.narrowOpen = open;
    }
    window.dispatchEvent(new Event(changeEvent));
  };

  return { subscribe, isWide, readOpen, writeOpen };
};
