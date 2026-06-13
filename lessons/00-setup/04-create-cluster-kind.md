# Setup · Part 4 of 10 — Create a Local Cluster with kind

**Goal:** Spin up a real, single-node Kubernetes cluster on your laptop using
**kind** (Kubernetes IN Docker). This is the recommended option for the course.

> You only need **one** local cluster. If you'd rather use minikube, skip to
> [Part 5](05-create-cluster-minikube.md) instead. Most people should just use
> kind here.

---

## Why kind

kind runs each Kubernetes node as a Docker container. It's fast to create and
delete, light on resources, and the same `kind load docker-image` workflow you'll
use later (to get your Node.js image into the cluster) is simple and reliable.

---

## Install kind

- **macOS:** `brew install kind`
- **Linux / Windows:** download the `kind` binary from the kind website, make it
  executable, and put it on your `PATH`.

Verify:

```bash
kind --version
```

---

## Create the cluster

The course uses a cluster named **`k8s-course`** throughout, so create it with that
name:

```bash
kind create cluster --name k8s-course
```

kind will pull a node image (first time only) and bring up a one-node cluster. When
it finishes, it automatically points `kubectl` at the new cluster.

Quick check:

```bash
kubectl get nodes
```

You should see a single node named `k8s-course-control-plane`. Full health checks
come in Part 6.

---

## Useful kind commands

```bash
kind get clusters                       # list kind clusters you've created
kind delete cluster --name k8s-course   # tear it down completely when done
```

Because a kind cluster is disposable, deleting and recreating it is a perfectly
normal way to get a clean slate.

---

## Practice exercises

**Exercise 4.1** — Create the `k8s-course` cluster, then list all kind clusters to
confirm it exists.

**Exercise 4.2** — kind named your node `k8s-course-control-plane`. Why
"control-plane", and what does it tell you about this single-node setup?

---

## Solutions

<details>
<summary>Exercise 4.1</summary>

```bash
kind create cluster --name k8s-course
kind get clusters        # should list: k8s-course
kubectl get nodes        # should show k8s-course-control-plane
```
</details>

<details>
<summary>Exercise 4.2</summary>

In a production cluster the **control plane** (API server, scheduler, etc.) usually
runs on dedicated nodes, separate from the **worker** nodes that run your apps. In a
single-node kind cluster, that one node plays *both* roles — it's the control plane
*and* it runs your workloads. The name reflects its control-plane role; the node is
also untainted enough to schedule your pods. You'll learn the control-plane vs
worker split properly in Lesson 02.
</details>

---

**Next:** [Setup · Part 5 — Create a Local Cluster with minikube](05-create-cluster-minikube.md)
*(or skip ahead to [Part 6 — Verify Your Cluster](06-verify-cluster.md) if you're using kind)*
