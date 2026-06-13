# Setup · Part 6 of 10 — Verify Your Cluster

**Goal:** Confirm your cluster (kind or minikube) is healthy and learn the three
commands you'll reach for first whenever you sit down at a cluster.

---

## The three checks

```bash
# 1. Where is the cluster and is its API reachable?
kubectl cluster-info

# 2. List the machines (nodes) in the cluster — you should see one, status Ready
kubectl get nodes

# 3. List the system components Kubernetes runs to keep itself going
kubectl get pods -n kube-system
```

If `kubectl get nodes` shows a node with status **`Ready`**, you're in business.

The `kube-system` namespace holds Kubernetes' own machinery — DNS, the API
proxy, networking — running as pods just like your apps will. Seeing them all
`Running` is a good sign the cluster is healthy.

---

## Getting more detail

```bash
kubectl get nodes -o wide
```

The **`-o wide`** flag adds columns: internal IP, OS image, kernel version,
container runtime, and the Kubernetes (kubelet) version each node runs. `-o wide`
works on almost every `kubectl get` and is one of the most useful flags you'll
learn.

---

## Practice exercises

**Exercise 6.1** — Find out how many nodes your cluster has and what version of
Kubernetes each one runs, using a single `kubectl` command with extra columns.

**Exercise 6.2** — List the system pods and identify which one provides cluster DNS.
(Hint: its name starts with `coredns`.)

---

## Solutions

<details>
<summary>Exercise 6.1</summary>

```bash
kubectl get nodes -o wide
```

The `-o wide` output includes the `VERSION` column (the kubelet/Kubernetes version)
along with IP, OS image, and container runtime. If you only want the version
string:

```bash
kubectl get nodes -o jsonpath='{.items[*].status.nodeInfo.kubeletVersion}'
```
</details>

<details>
<summary>Exercise 6.2</summary>

```bash
kubectl get pods -n kube-system
# Look for pods named like: coredns-xxxxxxxx-yyyyy
```

**CoreDNS** provides in-cluster DNS, which lets pods find Services by name (e.g.
`http://backend:3000`). You'll rely on this heavily starting in Lesson 05.
</details>

---

**Next:** [Setup · Part 7 — kubeconfig & Contexts](07-kubeconfig-and-contexts.md)
