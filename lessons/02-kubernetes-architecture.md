# Lesson 02 — Kubernetes Architecture

**Goal:** Build a correct mental model of what a Kubernetes cluster is made of and
how the pieces talk to each other. You won't deploy much here — this is the map
you'll use for the rest of the course.

---

## What problem does Kubernetes solve?

You can run a container with `docker run`. But in production you need to:

- run **many copies** of a container across **many machines**,
- **restart** containers that crash,
- **replace** machines that die without losing your app,
- **roll out** new versions without downtime,
- **scale** up and down with demand,
- give containers **stable network names** even as they come and go,
- manage **config, secrets, storage** consistently.

Doing all that by hand is a full-time job. **Kubernetes is the automation that does
it for you.** It's an *orchestrator*: you describe the desired state, and it works
continuously to make reality match.

---

## The declarative model (the single most important idea)

You don't tell Kubernetes *how* to do things step by step. You declare **what you
want** ("I want 3 replicas of this app running"), and Kubernetes' **controllers**
run a never-ending loop:

> observe current state → compare to desired state → take action to close the gap

This is called a **reconciliation loop**. If a pod dies, the actual count drops to
2, doesn't match your desired 3, so Kubernetes starts a new one. You never told it
"restart the pod" — it just keeps reality matching your declaration. This is why
Kubernetes is *self-healing*.

You declare desired state in **YAML manifests** and apply them with
`kubectl apply -f file.yaml`.

---

## The two halves of a cluster

A cluster is a set of machines (**nodes**) split into two roles:

```
                 ┌─────────────────────── CONTROL PLANE ───────────────────────┐
                 │                                                              │
   kubectl ────► │  kube-apiserver  ◄──── the front door; everything goes here  │
                 │       │                                                      │
                 │       ├── etcd ........... the cluster's database (state)    │
                 │       ├── scheduler ....... decides which node a pod runs on │
                 │       └── controller-mgr ... runs the reconciliation loops   │
                 └──────────────────────────────┬───────────────────────────────┘
                                                │ (apiserver tells nodes what to run)
        ┌───────────────────────┬───────────────┴───────────┐
        ▼                       ▼                            ▼
   ┌─────────┐            ┌─────────┐                  ┌─────────┐   WORKER NODES
   │  NODE 1 │            │  NODE 2 │                  │  NODE 3 │
   │ kubelet │            │ kubelet │                  │ kubelet │   ← agent on each node
   │ kube-proxy           │ kube-proxy                 │ kube-proxy ← networking rules
   │ [containers]         │ [containers]               │ [containers]
   └─────────┘            └─────────┘                  └─────────┘
```

### Control plane components (the brain)

- **kube-apiserver** — the central hub. *Everything* talks to it: `kubectl`, the
  controllers, the nodes. It's a REST API in front of the cluster's state. If you
  understand one component, make it this one.
- **etcd** — a consistent key-value store. The **single source of truth** for the
  whole cluster: every object you create lives here. Back this up in production.
- **kube-scheduler** — when a new pod needs a home, the scheduler picks the best
  node for it based on resources, constraints, and policies.
- **kube-controller-manager** — runs the controllers (Deployment controller, Job
  controller, etc.) that execute the reconciliation loops.
- **cloud-controller-manager** — (on cloud clusters) integrates with the cloud
  provider for load balancers, disks, etc.

### Worker node components (the muscle)

- **kubelet** — the agent on every node. It receives pod specs from the apiserver
  and makes sure those containers are running and healthy on its node.
- **kube-proxy** — maintains the network rules that let Services route traffic to
  the right pods (more in Lesson 05).
- **container runtime** — the software that actually runs containers (containerd,
  CRI-O). Docker Engine used to fill this role.

On your local single-node cluster, the control plane and worker run on the *same*
machine. In production they're separate (often 3+ control-plane nodes for high
availability).

---

## How a request flows: "run 3 replicas"

Trace what happens when you `kubectl apply` a Deployment asking for 3 replicas:

1. `kubectl` sends the manifest to the **apiserver**.
2. The apiserver validates it and writes the object into **etcd**.
3. The **Deployment controller** notices a new Deployment, creates a ReplicaSet.
4. The **ReplicaSet controller** sees it needs 3 pods, creates 3 Pod objects.
5. Those pods have no node yet. The **scheduler** assigns each to a node.
6. Each node's **kubelet** sees pods assigned to it, tells the container runtime
   to pull the image and start the containers.
7. **kube-proxy** wires up networking so a Service can reach them.

Every arrow goes through the apiserver. Nothing talks to etcd directly except the
apiserver. This is the architecture in a nutshell.

---

## Inspecting the architecture on your cluster

```bash
# The nodes (machines) in your cluster
kubectl get nodes -o wide

# Control-plane and system components run as pods in kube-system
kubectl get pods -n kube-system

# Describe a node to see its capacity, conditions, and which pods it runs
kubectl describe node <node-name>

# See the API resources Kubernetes knows about (Pods, Services, Deployments, ...)
kubectl api-resources | head -30
```

---

## Practice exercises

**Exercise 2.1** — In your own words (write it down), explain the difference
between *desired state* and *current state*, and what a *controller* does about
any gap between them.

**Exercise 2.2** — List the pods running in the `kube-system` namespace. Identify
which ones correspond to the control-plane components described above.

**Exercise 2.3** — Use `kubectl describe node` on your node and find: (a) its total
CPU and memory capacity, and (b) at least one pod currently scheduled on it.

**Exercise 2.4** — Without applying anything new, trace and write down the chain of
components involved when a running pod suddenly crashes and Kubernetes replaces it.

---

## Solutions

<details>
<summary>Exercise 2.1</summary>

**Desired state** is what you declared you want (e.g. "3 replicas of node-app").
It lives in etcd as the spec of your objects. **Current state** is what's actually
running right now, reported back by the kubelets. A **controller** runs a loop
that continuously compares the two and takes action to make current match desired —
creating, deleting, or modifying objects as needed. Because the loop never stops,
the system self-heals: any drift (a crashed pod, a deleted resource) is corrected
automatically.
</details>

<details>
<summary>Exercise 2.2</summary>

```bash
kubectl get pods -n kube-system
```

You'll typically see (names vary by distro): `kube-apiserver-*`, `etcd-*`,
`kube-scheduler-*`, `kube-controller-manager-*`, plus `kube-proxy-*` (one per node)
and a networking plugin like `kindnet-*` or `calico-*`, and `coredns-*` for
cluster DNS. The first four are the control-plane brain; kube-proxy and CoreDNS
support workload networking.
</details>

<details>
<summary>Exercise 2.3</summary>

```bash
kubectl get nodes
kubectl describe node <node-name>
```

Under **Capacity**/**Allocatable** you'll see `cpu` and `memory`. Scroll to the
**Non-terminated Pods** section to see what's scheduled there along with each
pod's CPU/memory requests.
</details>

<details>
<summary>Exercise 2.4</summary>

1. The container process exits → the node's **kubelet** detects it and reports the
   pod's container as terminated to the **apiserver**.
2. Depending on the pod's `restartPolicy`, the kubelet may restart the container
   in place. If the *pod* itself is deleted/lost, the owning **ReplicaSet
   controller** notices current replicas < desired and creates a replacement Pod.
3. The new Pod is unscheduled → the **scheduler** assigns it to a node.
4. That node's **kubelet** pulls the image (if needed) and starts the container.
5. **kube-proxy** updates routing so Services include the new pod.

All coordination flows through the apiserver, with etcd holding the authoritative
state.
</details>

---

**Next:** [Lesson 03 — Pods](03-pods.md)
