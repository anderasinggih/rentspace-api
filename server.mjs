process.env.VIPS_CONCURRENCY = "1";

import http from "node:http";
import next from "next";

const hostname = process.env.HOSTNAME || "127.0.0.1";
const rawPort = process.env.PORT || "3000";
const numericPort = Number.parseInt(rawPort, 10);
const port =
  Number.isInteger(numericPort) && numericPort > 0 ? numericPort : 3000;
const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    http
      .createServer((req, res) => {
        handle(req, res);
      })
      .listen(rawPort, () => {
        console.log(`RentalPlus listening on ${rawPort}`);
      });
  })
  .catch((err) => {
    console.error("Failed to start RentalPlus:", err);
    process.exit(1);
  });
