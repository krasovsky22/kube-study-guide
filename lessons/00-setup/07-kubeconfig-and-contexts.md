# Setup · Part 7 of 10 — kubeconfig & Contexts

**Goal:** Understand how `kubectl` knows *which* cluster to talk to, so you can
switch between clusters confidently and never accidentally run a command against
the wrong one.

---

## What just happened when you created a cluster

`kubectl` reads a config file — usually `~/.kube/config` — that records:

- **which cluster(s)** exist and where their API servers are,
- **how to authenticate** to each, and
- **which one is currently active**.

When kind or minikube created your cluster, it automatically added an entry to that
file and pointed `kubectl` at it. That's why `kubectl get nodes` "just worked"
without any manual configuration.

---

## Contexts: switching between clusters

A **context** is a named bundle of (cluster + user + namespace). You can hold many
in one config and switch between them:

```bash
kubectl config get-contexts      # list all configured contexts (* marks current)
kubectl config current-context   # which one am I using right now?
kubectl config use-context <name>   # switch to a different cluster
```

For a kind cluster named `k8s-course`, the context is typically
`kind-k8s-course`. For minikube it's `minikube`.

---

## Set a default namespace (optional, but nice)

By default commands run in the `default` namespace. You can change the default for
the current context so you don't have to type `-n <namespace>` constantly:

```bash
kubectl config set-context --current --namespace=demo
```

You'll create and use namespaces properly in Lesson 07; this is just the mechanism.

---

## Practice exercises

**Exercise 7.1** — List your contexts and identify which one is currently active.

**Exercise 7.2** — What command would switch kubectl to a context named
`kind-k8s-course`, and how would you confirm the switch worked?

---

## Solutions

<details>
<summary>Exercise 7.1</summary>

```bash
kubectl config get-contexts      # the active one has a * in the CURRENT column
kubectl config current-context   # prints just the active context's name
```
</details>

<details>
<summary>Exercise 7.2</summary>

```bash
kubectl config use-context kind-k8s-course
kubectl config current-context        # should now print kind-k8s-course
```

Always glance at your current context before running destructive commands —
deleting resources in the wrong cluster is a classic mistake this habit prevents.
</details>

---

**Next:** [Setup · Part 8 — Run Your First Workload](08-first-workload.md)
