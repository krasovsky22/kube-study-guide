# Lesson 01 — Containers & Docker for Node.js

**Goal:** Understand what containers and images really are, then build, run, and
publish a container image for our Node.js app. Kubernetes runs containers, so you
must be comfortable with them first.

---

## Why containers exist

"It works on my machine" is the problem containers solve. A container bundles your
app **and everything it needs to run** — the Node.js runtime, your code, OS
libraries — into one portable unit. That unit runs identically on your laptop, a
colleague's machine, or a 500-node cluster.

A few terms, precisely:

- **Image** — a read-only template: a snapshot of a filesystem plus metadata
  (what command to run, what port to expose). Think "class".
- **Container** — a running instance of an image. Think "object". You can run
  many containers from one image.
- **Registry** — a place images are stored and shared (Docker Hub, GitHub
  Container Registry, etc.). Like npm, but for images.

Containers are **not** virtual machines. A VM virtualizes hardware and runs a full
guest OS. A container shares the host's kernel and isolates only the process and
filesystem — so it's far lighter (megabytes, not gigabytes) and starts in
milliseconds.

---

## Anatomy of our Node.js image

Look at `examples/node-app/Dockerfile`. A **Dockerfile** is a recipe for building
an image, one instruction per line:

```dockerfile
FROM node:20-alpine        # start from an official Node 20 image (Alpine = tiny)
WORKDIR /app               # set the working directory inside the image
COPY package*.json ./      # copy dependency manifests first (layer caching!)
RUN npm install --omit=dev # install production dependencies
COPY . .                   # copy the rest of the source
EXPOSE 3000                # document the port (informational)
USER node                  # drop root privileges for safety
CMD ["node", "server.js"]  # the command run when a container starts
```

**Why copy `package*.json` before the rest of the code?** Docker builds images in
**layers**, and caches each layer. If your source changes but dependencies don't,
Docker reuses the cached `npm install` layer and your build is near-instant. Order
your Dockerfile from least-frequently-changing to most-frequently-changing.

---

## Build and run it

From inside `examples/node-app/`:

```bash
# Build an image and tag it "node-app:1.0"
docker build -t node-app:1.0 .
#  -t  = tag (name:version)   .  = build context (current directory)

# List your images
docker images | grep node-app

# Run a container from it, mapping host port 3000 -> container port 3000
docker run --rm -p 3000:3000 node-app:1.0
#  --rm = delete the container when it stops
#  -p host:container = publish a port

# In another terminal:
curl http://localhost:3000
# {"message":"Hello from Node.js","servedBy":"<id>", ...}
```

Press `Ctrl+C` to stop. Now try overriding configuration via environment variables
— this is exactly how Kubernetes will inject config later:

```bash
docker run --rm -p 3000:3000 -e GREETING="Hi from Docker" -e COLOR=blue node-app:1.0
curl http://localhost:3000
# message is now "Hi from Docker", color "blue"
```

The `servedBy` field is the container's hostname. When we scale to many pods in
Kubernetes, this is how you'll see load balancing in action.

---

## Getting your image into the cluster

Your local cluster can't see images that live only in your local Docker daemon's
cache unless you load them in. Two common approaches:

**With kind** — load the image directly into the cluster's nodes:

```bash
kind load docker-image node-app:1.0 --name k8s-course
```

**With minikube** — point your shell's Docker at minikube's daemon, then build:

```bash
eval $(minikube docker-env)   # now `docker build` builds inside minikube
docker build -t node-app:1.0 .
```

**Or push to a registry** (works for any cluster, including real cloud ones):

```bash
# Tag for Docker Hub (replace <user> with your Docker Hub username)
docker tag node-app:1.0 <user>/node-app:1.0
docker login
docker push <user>/node-app:1.0
# Then reference <user>/node-app:1.0 in your Kubernetes manifests.
```

> **Tip for this course:** use `kind load` or the minikube docker-env trick so you
> don't need a registry account. When a manifest references `node-app:1.0`, also
> set `imagePullPolicy: IfNotPresent` so Kubernetes uses the locally-loaded image
> instead of trying to pull it from the internet.

---

## Useful Docker commands cheat sheet

```bash
docker ps                 # running containers
docker ps -a              # all containers, including stopped
docker logs <container>   # view a container's stdout/stderr
docker exec -it <c> sh    # shell into a running container
docker stop <container>   # stop it
docker rmi node-app:1.0   # remove an image
docker system prune       # reclaim disk from stopped containers/dangling images
```

---

## Practice exercises

**Exercise 1.1** — Build the sample app image with the tag `node-app:1.0` and run
it so that it's reachable on `http://localhost:8080` (note: host port 8080, not
3000).

**Exercise 1.2** — Run the app with the greeting set to `"Containers are great"`
and confirm with `curl` that the response reflects it.

**Exercise 1.3** — Add a new instruction to a *copy* of the Dockerfile so the
image also sets a default environment variable `COLOR=green` baked in (without
`-e` at runtime). Rebuild as `node-app:1.1` and verify.

**Exercise 1.4** — Load your `node-app:1.0` image into your local cluster (kind or
minikube) so it's ready for the next lesson. Confirm it's available.

---

## Solutions

<details>
<summary>Exercise 1.1</summary>

```bash
cd examples/node-app
docker build -t node-app:1.0 .
docker run --rm -p 8080:3000 node-app:1.0
# In another terminal:
curl http://localhost:8080
```

The container always listens on 3000 (that's what `PORT` defaults to). `-p 8080:3000`
maps host 8080 to container 3000. Host port is on the left, container port on the right.
</details>

<details>
<summary>Exercise 1.2</summary>

```bash
docker run --rm -p 3000:3000 -e GREETING="Containers are great" node-app:1.0
curl http://localhost:3000
# {"message":"Containers are great", ...}
```
</details>

<details>
<summary>Exercise 1.3</summary>

Copy the Dockerfile and add an `ENV` line before `CMD`:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
ENV COLOR=green
EXPOSE 3000
USER node
CMD ["node", "server.js"]
```

```bash
docker build -t node-app:1.1 .
docker run --rm -p 3000:3000 node-app:1.1
curl http://localhost:3000     # color should be "green" with no -e flag
```

`ENV` bakes a default into the image. A runtime `-e COLOR=...` (or a Kubernetes
env var) still overrides it — runtime config wins over image defaults.
</details>

<details>
<summary>Exercise 1.4</summary>

**kind:**
```bash
kind load docker-image node-app:1.0 --name k8s-course
docker exec -it k8s-course-control-plane crictl images | grep node-app
```

**minikube:**
```bash
minikube image load node-app:1.0
minikube image ls | grep node-app
```

If the image shows up, it's ready for Kubernetes to use with
`imagePullPolicy: IfNotPresent`.
</details>

---

**Next:** [Lesson 02 — Kubernetes Architecture](02-kubernetes-architecture.md)
