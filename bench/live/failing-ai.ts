import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { aiProviders } from "~/server/settings/ai-providers.schema";

/** An AI address that passes the first `good` calls on to Meta, then refuses the key or never answers. */
export const failingAi = async (good: number, then: "refuse" | "silent") => {
  const seen = { passed: 0, failed: 0 };
  const server = createServer((incoming, outgoing) => {
    const chunks: Buffer[] = [];
    incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
    incoming.on("end", () => {
      if (seen.passed >= good) {
        seen.failed += 1;
        if (then === "refuse")
          outgoing
            .writeHead(401, { "content-type": "application/json" })
            .end('{"error":{"message":"invalid key"}}');
        return;
      }
      seen.passed += 1;
      const pass = async () => {
        const answer = await fetch(
          `${aiProviders.meta.baseUrl}${incoming.url ?? ""}`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: incoming.headers.authorization ?? "",
            },
            body: Buffer.concat(chunks),
          },
        );
        outgoing.writeHead(answer.status, {
          "content-type":
            answer.headers.get("content-type") ?? "application/json",
        });
        for await (const part of answer.body ?? []) outgoing.write(part);
        outgoing.end();
      };
      pass().catch(() => incoming.socket.destroy());
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    seen,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
};
