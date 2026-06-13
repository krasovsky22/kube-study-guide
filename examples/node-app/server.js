// A tiny, dependency-free Node.js HTTP server.
// We keep it dependency-free so the Docker image stays small and the
// focus stays on Kubernetes rather than on the app itself.

const http = require("http");
const os = require("os");

const PORT = process.env.PORT || 3000;
// GREETING and COLOR are injected later via ConfigMaps / env vars.
const GREETING = process.env.GREETING || "Hello from Node.js";
const COLOR = process.env.COLOR || "default";
// A "secret" value we'll later inject via a Kubernetes Secret.
const API_KEY = process.env.API_KEY || "no-key-set";

// A flag we can flip to make readiness/liveness probes fail on demand.
let healthy = true;
let ready = true;

const server = http.createServer((req, res) => {
  // Main route: shows which pod served the request (great for load-balancing demos)
  if (req.url === "/") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        message: GREETING,
        servedBy: os.hostname(), // in k8s this is the pod name
        color: COLOR,
        apiKeyLoaded: API_KEY !== "no-key-set",
        time: new Date().toISOString(),
      })
    );
    return;
  }

  // Liveness probe target: "am I alive?"
  if (req.url === "/healthz") {
    res.writeHead(healthy ? 200 : 500);
    res.end(healthy ? "ok" : "unhealthy");
    return;
  }

  // Readiness probe target: "am I ready to receive traffic?"
  if (req.url === "/ready") {
    res.writeHead(ready ? 200 : 503);
    res.end(ready ? "ready" : "not-ready");
    return;
  }

  // Toggle endpoints so you can deliberately break probes during exercises.
  if (req.url === "/toggle-health") {
    healthy = !healthy;
    res.writeHead(200);
    res.end("healthy is now " + healthy);
    return;
  }
  if (req.url === "/toggle-ready") {
    ready = !ready;
    res.writeHead(200);
    res.end("ready is now " + ready);
    return;
  }

  res.writeHead(404);
  res.end("not found");
});

server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}, host ${os.hostname()}`);
});

// Graceful shutdown so Kubernetes pod termination is clean.
process.on("SIGTERM", () => {
  console.log("SIGTERM received, shutting down gracefully");
  server.close(() => process.exit(0));
});
