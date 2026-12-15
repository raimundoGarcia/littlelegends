import { createHttpServer } from "./presentation/http/server.js";

const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const server = createHttpServer();

server.listen(port, () => {
  console.log(`Little Legends server listening on port ${port}.`);
});

