# Lesson 03 — Pods

**Goal:** Master the pod — the smallest thing Kubernetes can run. You'll write your
first YAML manifest, run the Node.js app as a pod, inspect it, debug it, and learn
why you rarely create pods directly.

> Make sure your `node-app:1.0` image is loaded into your cluster (Lesson 01,
> Exercise 1.4). All examples assume it's available locally.

---

## What is a pod?

A **pod** is a wrapper around one or more containers that are tightly coupled. It's
the smallest deployable unit in Kubernetes — you don't schedule containers, you
schedule pods.

Key facts about pods:

- A pod usually contains **one main container** (your app). Multiple containers in
  one pod is a special pattern (see "sidecars" below).
- All containers in a pod **share the same network** — same IP address, and they
  reach each other on `localhost`. They can also share storage volumes.
- A pod is **ephemeral and mortal**. It gets an IP, runs, and when it dies, it's
  *gone* — a replacement is a brand-new pod with a new IP. Never treat a pod as a
  pet you can rely on existing forever.
- Each pod is scheduled onto exactly **one node**.

Because pods are disposable, you almost never create them directly in production.
You let a higher-level controller (a Deployment — Lesson 04) create and manage them
for you. But understanding pods first is essential.

---

## Your first manifest

Create a file `pod.yaml`:

```yaml
apiVersion: v1            # the API group/version for core objects like Pod
kind: Pod                 # what kind of object this is
metadata:
  name: node-app          # the pod's name (must be unique in its namespace)
  labels:
    app: node-app         # labels are key/value tags used for grouping/selection
spec:
  containers:
    - name: node-app                  # name of the container within the pod
      image: node-app:1.0             # the image to run
      imagePullPolicy: IfNotPresent   # use local image; don't pull from internet
      ports:
        - containerPort: 3000         # informational: the port the app listens on
      env:
        - name: GREETING              # inject an environment variable
          value: "Hello from a Pod"
```

Every Kubernetes manifest has these four top-level fields: `apiVersion`, `kind`,
`metadata`, and (for most) `spec`. Memorize that shape — every object follows it.

Apply it:

```bash
kubectl apply -f pod.yaml
kubectl get pods
kubectl get pod node-app -o wide      # shows the pod's IP and node
```

`kubectl apply` is **declarative**: it makes the cluster match the file. Run it
again and nothing changes (it's idempotent). Edit the file and re-apply, and only
the difference is applied. Prefer `apply` over the imperative `kubectl create`.

---

## Inspecting and debugging a pod

These four commands are your bread and butter for the entire course:

```bash
# 1. Quick status
kubectl get pod node-app

# 2. Full details + an Events log at the bottom (READ THIS when things break)
kubectl describe pod node-app

# 3. The app's logs (stdout/stderr)
kubectl logs node-app
kubectl logs node-app -f          # -f = follow (stream live)

# 4. Run a command / get a shell inside the container
kubectl exec -it node-app -- sh
```

When a pod misbehaves, the workflow is almost always: `get` (status) → `describe`
(events/why) → `logs` (what the app said). Burn that into your memory.

## Reaching your app

A pod has its own IP, but it's only reachable from inside the cluster. To hit it
from your laptop, forward a port:

```bash
kubectl port-forward pod/node-app 3000:3000
# In another terminal:
curl http://localhost:3000
# {"message":"Hello from a Pod","servedBy":"node-app", ...}
```

Notice `servedBy` equals the pod name — the app's hostname *is* the pod name.

`port-forward` is for **debugging only**. Real traffic reaches pods through
Services (Lesson 05).

---

## Pod lifecycle & restart policy

A pod moves through **phases**: `Pending` (accepted, not yet running) →
`Running` → `Succeeded` or `Failed`. You'll also see container states like
`Waiting` (e.g. `ContainerCreating`, `ImagePullBackOff`) and `Terminated`.

The `restartPolicy` (default `Always`) controls what happens when a container
exits. With `Always`, the kubelet restarts crashed containers. Repeated crashes
show up as `CrashLoopBackOff` — Kubernetes backing off between restart attempts.
`CrashLoopBackOff` is one of the most common things you'll debug; it means "your
container keeps starting and then exiting." Check `kubectl logs` to find out why.

---

## Multi-container pods (sidecars)

Sometimes a pod runs a **second helper container** alongside the main app — a
"sidecar." Common uses: a log shipper, a proxy, or a file syncer. They share the
pod's network and can share volumes.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: app-with-sidecar
spec:
  containers:
    - name: node-app
      image: node-app:1.0
      imagePullPolicy: IfNotPresent
    - name: log-helper                      # the sidecar
      image: busybox:1.36
      command: ["sh", "-c", "while true; do echo 'sidecar alive'; sleep 10; done"]
```

```bash
kubectl logs app-with-sidecar -c log-helper   # -c selects a container in the pod
```

Don't reach for multi-container pods often — only when two processes are genuinely
a single unit. Most of the time, separate apps belong in separate pods/Deployments.

---

## Cleaning up

```bash
kubectl delete -f pod.yaml          # delete by manifest
# or
kubectl delete pod node-app         # delete by name
```

---

## Practice exercises

**Exercise 3.1** — Write a manifest `myweb.yaml` for a pod named `myweb` running
the `node-app:1.0` image with the environment variable `COLOR` set to `purple`.
Apply it, then use `curl` (via port-forward) to confirm the color is purple.

**Exercise 3.2** — Your pod is running. Without editing any file, view its live
logs while you make three requests to it in another terminal. Confirm the requests
appear (the app logs on startup; you'll mainly see the listen line — focus on
streaming logs working).

**Exercise 3.3** — Deliberately cause an error: write a pod manifest that uses the
image `node-app:9.9` (a tag that doesn't exist). Apply it and use the right
commands to discover *why* it isn't running. What status do you see?

**Exercise 3.4** — Get an interactive shell inside your `myweb` pod and print the
value of the `COLOR` environment variable from *inside* the container.

**Exercise 3.5** — Create a two-container pod where the main container is
`node-app:1.0` and the sidecar is `busybox` printing the date every 5 seconds.
View only the sidecar's logs.

---

## Solutions

<details>
<summary>Exercise 3.1</summary>

`myweb.yaml`:
```yaml
apiVersion: v1
kind: Pod
metadata:
  name: myweb
  labels:
    app: myweb
spec:
  containers:
    - name: node-app
      image: node-app:1.0
      imagePullPolicy: IfNotPresent
      ports:
        - containerPort: 3000
      env:
        - name: COLOR
          value: "purple"
```
```bash
kubectl apply -f myweb.yaml
kubectl port-forward pod/myweb 3000:3000 &
curl http://localhost:3000      # color should be "purple"
```
</details>

<details>
<summary>Exercise 3.2</summary>

```bash
kubectl logs myweb -f
# In another terminal, port-forward and curl a few times.
```

`-f` streams logs as they happen. (Our sample app only logs on startup, so this
mainly proves streaming works; in real apps you'd see request logs here.)
</details>

<details>
<summary>Exercise 3.3</summary>

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: broken
spec:
  containers:
    - name: node-app
      image: node-app:9.9
      imagePullPolicy: IfNotPresent
```
```bash
kubectl apply -f broken.yaml
kubectl get pod broken
# STATUS: ErrImagePull, then ImagePullBackOff
kubectl describe pod broken
# Events at the bottom: "Failed to pull image ... not found"
```

`ImagePullBackOff` means Kubernetes can't fetch the image. With
`IfNotPresent` and no local `9.9` image, it fails. `describe` shows the exact
reason in the Events section. Clean up: `kubectl delete pod broken`.
</details>

<details>
<summary>Exercise 3.4</summary>

```bash
kubectl exec -it myweb -- sh
# inside the container:
echo $COLOR        # prints: purple
exit
```

Or in one line without an interactive shell:
```bash
kubectl exec myweb -- printenv COLOR
```
</details>

<details>
<summary>Exercise 3.5</summary>

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: dual
spec:
  containers:
    - name: node-app
      image: node-app:1.0
      imagePullPolicy: IfNotPresent
    - name: ticker
      image: busybox:1.36
      command: ["sh", "-c", "while true; do date; sleep 5; done"]
```
```bash
kubectl apply -f dual.yaml
kubectl logs dual -c ticker -f
```
</details>

---

**Next:** [Lesson 04 — Deployments & ReplicaSets](04-deployments-replicasets.md)
