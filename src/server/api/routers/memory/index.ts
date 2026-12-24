import { list } from "~/server/api/routers/memory/list";
import { read } from "~/server/api/routers/memory/read";
import { remove } from "~/server/api/routers/memory/remove";
import { createTRPCRouter } from "~/server/api/trpc";

export const memoryRouter = createTRPCRouter({ list, read, remove });
