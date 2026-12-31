import { join } from "node:path";
import { createApi } from "../../src/api.mjs";

// Netlify unpacks included_files next to the function's project root.
const handle = createApi(join(process.env.LAMBDA_TASK_ROOT ?? process.cwd(), "data"));

export default (request) => handle(request);

export const config = { path: ["/", "/v1", "/v1/*", "/v2", "/v2/*"] };
