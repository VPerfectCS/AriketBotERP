import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { origin } from "./bench";

/**
 * A proxy to Odoo that hangs up on writes: `after` lets Odoo save first, `before` never passes the write on.
 */
export const cutLine = async (when: "before" | "after") => {
  const target = new URL(origin);
  const seen = { writes: 0 };
  const server = createServer((incoming, outgoing) => {
    const chunks: Buffer[] = [];
    incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
    incoming.on("end", () => {
      const body = Buffer.concat(chunks);
      const isWrite =
        /\/(write|create)$/.test(incoming.url ?? "") ||
        /"(write|create)",\[/.test(body.toString());
      if (isWrite) seen.writes += 1;
      if (isWrite && when === "before") return incoming.socket.destroy();
      const forward = request(
        {
          host: target.hostname,
          port: target.port,
          path: incoming.url,
          method: incoming.method,
          headers: { ...incoming.headers, host: target.host },
        },
        (answer) => {
          if (isWrite) {
            answer.resume();
            answer.on("end", () => incoming.socket.destroy());
            return;
          }
          outgoing.writeHead(answer.statusCode ?? 500, answer.headers);
          answer.pipe(outgoing);
        },
      );
      forward.end(body);
      return undefined;
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}`,
    seen,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
};
