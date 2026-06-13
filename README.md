# Kubernetes for Node.js Developers — A Hands-On Course

A complete, self-paced course that takes you from "I've heard of containers" to
deploying and operating a multi-service Node.js application on Kubernetes.

Every lesson is a standalone file. Each one explains the concepts, walks through
worked examples, then gives you **practice exercises**. Try the exercises *before*
looking at the **solutions** at the bottom of each lesson — that's where the
learning actually happens. The course ends with a **final project** that ties
everything together.

---

## Who this is for

You can write a basic Node.js app and you're comfortable in a terminal. You do
**not** need prior Kubernetes or Docker experience — Lesson 01 covers the
container basics you'll need.

## How to use this course

1. Do the one-time setup in **Lesson 00**.
2. Work through the lessons **in order** — each builds on the last.
3. For every lesson: read it, then attempt the exercises yourself.
4. Only after attempting, check the solutions at the bottom.
5. Finish with the **final project** in `final-project/`.

Budget roughly 45–90 minutes per lesson. The whole course is a comfortable
2–3 weekend project, or a couple of weeks at one lesson a night.

## The running example

Throughout the course we deploy one small Node.js app, in `examples/node-app/`.
It's a dependency-free HTTP server that reports which pod served the request and
reads its configuration from environment variables — perfect for demonstrating
scaling, config, secrets, and load balancing. Read `examples/node-app/server.js`
once now so the later lessons make sense.

---

## Table of contents

| #  | Lesson | What you'll learn |
|----|--------|-------------------|
| 00 | **Setup & Your First Cluster** (10-part module, see below) | Install kubectl + a local cluster, run your first pod |
| 01 | [Containers & Docker for Node.js](lessons/01-containers-and-docker.md) | Images, containers, building & running the Node app |
| 02 | [Kubernetes Architecture](lessons/02-kubernetes-architecture.md) | Control plane, nodes, the declarative model |
| 03 | [Pods](lessons/03-pods.md) | The smallest deployable unit, multi-container pods |
| 04 | [Deployments & ReplicaSets](lessons/04-deployments-replicasets.md) | Scaling, rollouts, rollbacks, self-healing |
| 05 | [Services](lessons/05-services.md) | Stable networking: ClusterIP, NodePort, LoadBalancer |
| 06 | [ConfigMaps & Secrets](lessons/06-configmaps-secrets.md) | Externalizing configuration and credentials |
| 07 | [Namespaces, Labels & Selectors](lessons/07-namespaces-labels-selectors.md) | Organizing and grouping resources |
| 08 | [Storage: Volumes, PV & PVC](lessons/08-storage-volumes-pv-pvc.md) | Persisting data beyond a pod's life |
| 09 | [StatefulSets, DaemonSets, Jobs & CronJobs](lessons/09-statefulsets-daemonsets-jobs.md) | Workload types beyond Deployments |
| 10 | [Health Checks & Resource Management](lessons/10-health-resources.md) | Probes, requests, limits, quality of service |
| 11 | [Ingress](lessons/11-ingress.md) | HTTP routing into the cluster |
| 12 | [Helm](lessons/12-helm.md) | Packaging apps as reusable charts |
| 13 | [Observability](lessons/13-observability.md) | Logs, events, metrics, debugging |
| 14 | [Autoscaling (HPA)](lessons/14-autoscaling-hpa.md) | Scaling pods automatically on load |
| 15 | [RBAC & Security Basics](lessons/15-rbac-security.md) | Service accounts, roles, security context |
| 🏁 | [Final Project](final-project/README.md) | Deploy a complete multi-service Node.js app |

### Module 00 — Setup (10 parts)

Lesson 00 is split into ten short, self-contained parts. Start at Part 1 and follow
the **Next** links through to Part 10.

| Part | Topic |
|------|-------|
| 1 | [Overview & what you'll install](lessons/00-setup/01-overview.md) |
| 2 | [Install Docker](lessons/00-setup/02-install-docker.md) |
| 3 | [Install kubectl](lessons/00-setup/03-install-kubectl.md) |
| 4 | [Create a local cluster with kind](lessons/00-setup/04-create-cluster-kind.md) |
| 5 | [Create a local cluster with minikube (alternative)](lessons/00-setup/05-create-cluster-minikube.md) |
| 6 | [Verify your cluster](lessons/00-setup/06-verify-cluster.md) |
| 7 | [kubeconfig & contexts](lessons/00-setup/07-kubeconfig-and-contexts.md) |
| 8 | [Run your first workload](lessons/00-setup/08-first-workload.md) |
| 9 | [Built-in docs with `kubectl explain`](lessons/00-setup/09-kubectl-explain.md) |
| 10 | [Shell into a pod & cleanup habits](lessons/00-setup/10-exec-into-pods.md) |

---

## Conventions used in this course

- Commands you type are shown in shell blocks. Lines starting with `#` are comments.
- YAML manifest files are named like `something.yaml` and you save them as you go.
- `kubectl` is the Kubernetes command-line tool. We sometimes alias it to `k`.
- Anywhere you see `<placeholder>`, substitute your own value.

## A note on cost

Everything in this course runs **for free on your own machine** using a local
cluster (kind or minikube). You never need a cloud account or a credit card.

Happy shipping. Start with [Setup · Part 1](lessons/00-setup/01-overview.md).
