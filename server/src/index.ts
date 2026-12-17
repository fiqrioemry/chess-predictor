import "@/lib/redis";
import { Hono } from "hono";
import router from "@/routes";
import { databaseConfig } from "./config/env";
import corsMiddleware from "./middlewares/cors.middleware";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware";

const app = new Hono();
app.use("*", corsMiddleware);
app.route("/", router);
app.onError(errorHandler);
app.notFound(notFoundHandler);

const server = Bun.serve({
  port: Number(databaseConfig.PORT) || 5002,

  fetch(req, server) {
    // `server` lets getConnInfo() read the socket address (see utils/client-ip.ts).
    return app.fetch(req, { server });
  },
});

console.log(`✅ Server running on ${databaseConfig.SERVER_URL}`);
