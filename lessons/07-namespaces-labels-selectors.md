# Lesson 07 — Namespaces, Labels & Selectors

**Goal:** Organize a cluster cleanly. **Namespaces** partition the cluster into
virtual sub-clusters; **labels** tag resources; **selectors** query and group them.
These three are the connective tissue of everything you've already used.

---

## Namespaces

A **namespace** is a logical partition inside one cluster. Resource names must be
unique *within* a namespace, not across the whole cluster — so `dev` and `prod` can
each have a Deployment called `node-app` without conflict.

Use namespaces to separate environments (`dev`, `staging`, `prod`), teams, or
applications, and to apply per-group quotas and access control.

```bash
# List namespaces
kubectl get namespaces

# Default ones you'll see:
#   default        – where your stuff goes if you don't specify
#   kube-system    – control-plane & system components
#   kube-public    – world-readable cluster info
#   kube-node-lease– node heartbeat data
```

### Creating and using namespaces

```bash
kubectl create namespace dev
kubectl create namespace prod
```

Or declaratively (`namespace.yaml`):
```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: dev
```

Target a namespace per command with `-n`:

```bash
kubectl apply -f deployment.yaml -n dev
kubectl get pods -n dev
kubectl get pods -n prod
kubectl get pods --all-namespaces      # or -A : everything, everywhere
```

Set a manifest's namespace explicitly in `metadata.namespace`:
```yaml
metadata:
  name: node-app
  namespace: dev
```

### Switch your default namespace (save typing)

```bash
kubectl config set-context --current --namespace=dev
# now commands target dev unless you say otherwise
kubectl config view --minify | grep namespace
```

### Cross-namespace DNS

Remember the DNS pattern from Lesson 05: `<service>.<namespace>.svc.cluster.local`.
A pod in `dev` reaches a Service in `prod` via `node-app.prod`. Within the same
namespace, the short name (`node-app`) is enough.

---

## Labels

**Labels** are key/value pairs attached to objects for identification and grouping.
You've used them already: a Deployment's selector matches pod labels; a Service
selects pods by label. Labels are how loosely-coupled pieces find each other.

```yaml
metadata:
  labels:
    app: node-app
    tier: backend
    environment: dev
    version: "1.0"
```

Good label conventions (common across the ecosystem): `app`, `tier`,
`environment`, `version`, and the standard `app.kubernetes.io/name`,
`app.kubernetes.io/version`, etc.

Manage labels on the fly:

```bash
kubectl label pod <pod> tier=backend         # add/overwrite
kubectl label pod <pod> tier-                # remove (trailing minus)
kubectl get pods --show-labels
```

> **Labels vs annotations:** labels are for *selection/grouping* and are queryable.
> **Annotations** hold non-identifying metadata (build info, descriptions, tool
> config) and are **not** used by selectors. Use labels to find things,
> annotations to attach extra info.

---

## Selectors

A **selector** is a query over labels. There are two kinds.

### Equality-based

```bash
kubectl get pods -l app=node-app
kubectl get pods -l environment=dev,tier=backend     # comma = AND
kubectl get pods -l 'environment!=prod'              # not equal
```

### Set-based

```bash
kubectl get pods -l 'environment in (dev,staging)'
kubectl get pods -l 'tier notin (frontend)'
kubectl get pods -l 'app'              # has the label "app" (any value)
kubectl get pods -l '!app'             # does NOT have the label "app"
```

Selectors power real operations, not just `get`. For example, delete everything
for one app at once:

```bash
kubectl delete pods -l app=node-app
```

In manifests, the same matching appears as `matchLabels` (equality) and
`matchExpressions` (set-based) — that's exactly what a Deployment or Service uses
to find its pods.

```yaml
selector:
  matchLabels:
    app: node-app
  matchExpressions:
    - key: environment
      operator: In
      values: [dev, staging]
```

---

## Resource quotas (a namespace superpower)

Because namespaces group resources, you can cap how much a namespace may consume —
useful so one team can't starve the cluster:

```yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: dev-quota
  namespace: dev
spec:
  hard:
    pods: "10"
    requests.cpu: "2"
    requests.memory: 2Gi
    limits.cpu: "4"
    limits.memory: 4Gi
```

```bash
kubectl apply -f quota.yaml
kubectl describe resourcequota dev-quota -n dev
```

Now creating an 11th pod in `dev` is rejected. (We cover CPU/memory requests and
limits in Lesson 10.)

---

## Practice exercises

**Exercise 7.1** — Create two namespaces, `dev` and `prod`. Deploy `node-app:1.0`
(2 replicas) into each, and confirm each namespace has its own independent pods.

**Exercise 7.2** — List all pods across every namespace in one command. Then list
only the pods in `prod`.

**Exercise 7.3** — Give the pods in `dev` an extra label `environment=dev` (via the
Deployment template), re-apply, and write a selector that returns only dev pods
that are also `tier=backend` (add that label too).

**Exercise 7.4** — Set your kubectl context's default namespace to `dev`, confirm a
bare `kubectl get pods` now shows dev pods, then switch back to `default`.

**Exercise 7.5** — Apply a ResourceQuota to `dev` limiting it to 3 pods. Try to
scale your dev Deployment to 5 replicas and observe what happens. Read the event
that explains the failure.

---

## Solutions

<details>
<summary>Exercise 7.1</summary>

```bash
kubectl create namespace dev
kubectl create namespace prod
kubectl apply -f deployment.yaml -n dev    # deployment.yaml from earlier lessons
kubectl apply -f deployment.yaml -n prod
kubectl get pods -n dev
kubectl get pods -n prod
```
Same Deployment name in both namespaces — no conflict, because names are scoped to
a namespace.
</details>

<details>
<summary>Exercise 7.2</summary>

```bash
kubectl get pods -A            # or --all-namespaces
kubectl get pods -n prod
```
</details>

<details>
<summary>Exercise 7.3</summary>

In the dev Deployment's `template.metadata.labels`, add:
```yaml
        environment: dev
        tier: backend
```
(and make sure `selector.matchLabels` still matches `app`). Re-apply to dev, then:
```bash
kubectl apply -f deployment.yaml -n dev
kubectl get pods -n dev -l 'environment=dev,tier=backend'
```
</details>

<details>
<summary>Exercise 7.4</summary>

```bash
kubectl config set-context --current --namespace=dev
kubectl get pods                 # shows dev pods without -n
kubectl config set-context --current --namespace=default
```
</details>

<details>
<summary>Exercise 7.5</summary>

```yaml
# quota.yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: dev-quota
  namespace: dev
spec:
  hard:
    pods: "3"
```
```bash
kubectl apply -f quota.yaml
kubectl scale deployment node-app -n dev --replicas=5
kubectl get pods -n dev          # capped at 3
kubectl describe replicaset -n dev <rs-name>
# Events show: "exceeded quota: dev-quota, requested: pods=...; used: pods=3; limited: pods=3"
```
The ReplicaSet can't create the extra pods because the namespace quota is exhausted;
the reason appears in the ReplicaSet's events (the Deployment stays "desired 5,
available 3").
</details>

---

**Next:** [Lesson 08 — Storage: Volumes, PV & PVC](08-storage-volumes-pv-pvc.md)
