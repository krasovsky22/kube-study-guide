# Setup · Part 1 of 10 — Overview & What You'll Install

**Goal:** Understand the four tools this course depends on and how this 10-part
setup module is organized, so the installs that follow make sense.

This is **Module 00** of the course, split into ten short, self-contained parts.
Work through them in order — each takes only a few minutes — and by the end of
Part 10 you'll have a working local Kubernetes playground and have already run
commands against it.

---

## The four tools

| Tool | What it is | Why you need it |
|------|------------|-----------------|
| **Docker** | Container engine | Builds images; backs kind/minikube |
| **kubectl** | The Kubernetes command-line client | You talk to *every* cluster through this |
| **A local cluster** | kind *or* minikube | A real Kubernetes cluster on your laptop |
| **Node.js** | JS runtime | To run/build our sample app |

You almost certainly already have **Node.js** installed (run `node --version` to
check; any recent LTS is fine). We'll cover Docker properly in Lesson 01 — in this
module you just install it and confirm it runs.

---

## How this module is laid out

| Part | Topic |
|------|-------|
| 1 | Overview & what you'll install *(you are here)* |
| 2 | Install Docker |
| 3 | Install kubectl |
| 4 | Create a local cluster with kind |
| 5 | Create a local cluster with minikube (alternative) |
| 6 | Verify your cluster is healthy |
| 7 | kubeconfig & contexts |
| 8 | Run your first workload |
| 9 | Built-in docs with `kubectl explain` |
| 10 | Shell into a pod & cleanup habits |

You only need **one** local cluster, so you'll do *either* Part 4 (kind) *or*
Part 5 (minikube). We recommend kind.

---

## Practice exercises

**Exercise 1.1** — Confirm Node.js is installed and note its version. Why does this
course care about Node.js at all?

---

## Solutions

<details>
<summary>Exercise 1.1</summary>

```bash
node --version    # e.g. v20.x.x — any recent LTS is fine
```

The course's running example (in `examples/node-app/`) is a small Node.js HTTP
server. You build it into a container image and deploy it to Kubernetes throughout
the lessons, so a working Node.js runtime is needed to run and build that app
locally.
</details>

---

**Next:** [Setup · Part 2 — Install Docker](02-install-docker.md)
