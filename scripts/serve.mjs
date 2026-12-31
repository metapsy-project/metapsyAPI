// Run the API on this computer: npm start, then http://localhost:8787/v2/list_data
import { createServer } from "node:http";
import { createApi } from "../src/api.mjs";

const port = Number(process.env.PORT ?? 8787);
const handle = createApi(new URL("../data", import.meta.url).pathname);
createServer(async (req, res) => {
  const out = handle(new Request(`http://localhost:${port}${req.url}`, { method: req.method }));
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(req.method === "HEAD" ? undefined : Buffer.from(await out.arrayBuffer()));
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}/v2/list_data`));
