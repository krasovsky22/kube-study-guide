// Final-project FRONTEND service.
// Dependency-free Node.js HTTP server that calls a BACKEND service over
// Kubernetes cluster DNS and returns a combined response. This demonstrates
// service-to-service communication (frontend -> backend via ClusterIP + DNS).

const http = require("http");
const os = require("os");

const PORT = process.env.PORT || 3000;
// In Kubernetes this is the backend Service's DNS name, e.g.
//   http://backend.shop.svc.cluster.local:3000  (or just http://backend:3000
//   when in the same namespace). Injected via ConfigMap/env.
const BACKEND_URL = process.env.BACKEND_URL || "http://backend:3000";
const GREETING = process.env.GREETING || "Hello from the frontend";

function getJSON(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          resolve({ raw: body });
        }
      });
    });
    req.on("error", reject);
    req.setTimeout(3000, () => req.destroy(new Error("backend timeout")));
  });
}

const server = http.createServer(async (req, res) => {
  if (req.url === "/") {
    let backend;
    try {
      backend = await getJSON(BACKEND_URL + "/");
    } catch (err) {
      res.writeHead(502, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "backend unreachable", detail: String(err) }));
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        message: GREETING,
        frontendPod: os.hostname(),
        backendResponse: backend,
        time: new Date().toISOString(),
      })
    );
    return;
  }

  // Liveness: the frontend process itself is up.
  if (req.url === "/healthz") {
    res.writeHead(200);
    res.end("ok");
    return;
  }

  // Readiness: only ready if the backend is reachable.
  if (req.url === "/ready") {
    try {
      await getJSON(BACKEND_URL + "/healthz");
      res.writeHead(200);
      res.end("ready");
    } catch {
      res.writeHead(503);
      res.end("not-ready: backend down");
    }
    return;
  }

  res.writeHead(404);
  res.end("not found");
});

server.listen(PORT, () => {
  console.log(`Frontend listening on ${PORT}, host ${os.hostname()}, backend=${BACKEND_URL}`);
});

process.on("SIGTERM", () => {
  console.log("SIGTERM received, shutting down gracefully");
  server.close(() => process.exit(0));
});
