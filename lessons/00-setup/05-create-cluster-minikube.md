# Setup · Part 5 of 10 — Create a Local Cluster with minikube (Alternative)

**Goal:** Provide an alternative to kind. If you already created a kind cluster in
Part 4, you can **skip this part** and go straight to
[Part 6](06-verify-cluster.md). Use minikube only if you prefer it.

---

## Why you might choose minikube

minikube is another popular local-Kubernetes tool. It has a few more "batteries
included" — notably built-in **addons** for things like the metrics-server and an
ingress controller, which you enable with a single command (handy in Lessons 11 and
14). It can run on Docker or a VM driver.

The course works with either tool. Where commands differ, the lessons show both the
kind and minikube versions.

---

## Install minikube

- **macOS:** `brew install minikube`
- **Linux / Windows:** download minikube from its official site and put it on your
  `PATH`.

Verify:

```bash
minikube version
```

---

## Start the cluster

```bash
minikube start
```

This creates and starts a single-node cluster and points `kubectl` at it
automatically. Quick check:

```bash
kubectl get nodes        # should show one node named "minikube"
```

---

## Useful minikube commands

```bash
minikube status                 # is the cluster up?
minikube addons list            # see available addons (ingress, metrics-server, ...)
minikube addons enable ingress  # example: enable the ingress controller
minikube image load <image>     # load a locally-built image into the cluster
minikube stop                   # stop without deleting
minikube delete                 # delete the cluster entirely
```

Note the **`minikube image load`** command — it's the minikube equivalent of
`kind load docker-image`, used later to get your Node.js image into the cluster.

---

## Practice exercises

**Exercise 5.1** — Start minikube, confirm its status, then list the available
addons.

**Exercise 5.2** — What's the minikube equivalent of
`kind load docker-image node-app:1.0 --name k8s-course`?

---

## Solutions

<details>
<summary>Exercise 5.1</summary>

```bash
minikube start
minikube status          # Host/Kubelet/apiserver should be Running
minikube addons list     # shows ingress, metrics-server, etc. and enabled state
```
</details>

<details>
<summary>Exercise 5.2</summary>

```bash
minikube image load node-app:1.0
```

Both commands push a locally-built image into the cluster's node so Kubernetes can
use it with `imagePullPolicy: IfNotPresent` — no external registry required.
</details>

---

**Next:** [Setup · Part 6 — Verify Your Cluster](06-verify-cluster.md)
