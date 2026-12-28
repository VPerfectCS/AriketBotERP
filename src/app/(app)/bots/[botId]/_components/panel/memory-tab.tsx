"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ForgetMemory } from "~/app/(app)/bots/[botId]/_components/panel/forget-memory";
import { MemoryFileView } from "~/app/(app)/bots/[botId]/_components/panel/memory-file-view";
import { Alert } from "~/design-system/components/alert";
import { Button } from "~/design-system/components/button";
import { Item, ItemList } from "~/design-system/components/item-list";
import { SectionHeader } from "~/design-system/components/section-header";
import { Skeleton } from "~/design-system/components/skeleton";
import { useTRPC } from "~/trpc/react";

const groups = [
  { key: "thisBot", title: "This bot" },
  { key: "aboutYou", title: "About you" },
] as const;

/** The bot's memory files: its own and what it knows about you, with the chosen one below, to read or forget. */
export function MemoryTab({
  botId,
  onFresh,
}: {
  botId: string;
  /** Forgetting a file started a new session in the chat. */
  onFresh: (at: string) => void;
}) {
  const trpc = useTRPC();
  const files = useQuery(trpc.memory.list.queryOptions({ botId }));
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  if (files.isError) {
    return (
      <Alert
        tone="critical"
        actions={
          <Button size="sm" onClick={() => void files.refetch()}>
            Try again
          </Button>
        }
      >
        {files.error.data?.userMessage ?? "Couldn't load memory."}
      </Alert>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => {
        const listed = files.data?.[group.key];
        return (
          <section
            key={group.key}
            aria-labelledby={`memory-${group.key}`}
            className="flex flex-col gap-2"
          >
            <SectionHeader
              size="sm"
              title={group.title}
              titleId={`memory-${group.key}`}
            />
            {listed === undefined ? (
              <Skeleton radius="box" className="h-14" />
            ) : listed.length === 0 ? (
              <p className="text-label text-ink-secondary">Nothing yet</p>
            ) : (
              <ItemList columns={0}>
                {listed.map((file) => (
                  <Item
                    key={file.path}
                    title={file.label}
                    selected={file.path === selectedPath}
                    aria-current={
                      file.path === selectedPath ? "true" : undefined
                    }
                    onOpen={() =>
                      setSelectedPath(
                        file.path === selectedPath ? null : file.path,
                      )
                    }
                  />
                ))}
              </ItemList>
            )}
          </section>
        );
      })}
      {selectedPath === null ? null : (
        <div className="flex flex-col gap-4 border-t border-line pt-6">
          <MemoryFileView botId={botId} path={selectedPath} />
          <ForgetMemory
            botId={botId}
            path={selectedPath}
            onForgotten={(at) => {
              setSelectedPath(null);
              onFresh(at);
            }}
          />
        </div>
      )}
    </div>
  );
}
