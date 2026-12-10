import { app } from "./app.js";
import "./routes/identity.js";
import "./routes/plans.js";
import "./routes/needs.js";
import "./routes/costs.js";
import "./routes/contributions.js";
import "./routes/options.js";
import "./routes/availability.js";
import "./routes/groups.js";

const port = Number(process.env.PORT ?? 3001);
await app.listen({ port, host: "0.0.0.0" });
