# Lesson 15 — RBAC & Security Basics

**Goal:** Lock down *who* (and *what*) can do *which* actions in your cluster, and
run your Node.js pods with the least privilege they need. By the end you'll
understand ServiceAccounts, Roles/RoleBindings, `kubectl auth can-i`,
`securityContext`, and a first NetworkPolicy.

---

## The big picture

Kubernetes authorization has two everyday questions:

1. **Who is making the request?** — a *human* user, or a *workload* (a pod) acting
   through a **ServiceAccount**.
2. **Are they allowed to do this verb on this resource?** — answered by **RBAC**
   (Role-Based Access Control): you grant *verbs* (get, list, create, delete…) on
   *resources* (pods, services, secrets…) and bind those grants to identities.

RBAC is **additive and deny-by-default**: nothing is allowed unless a rule grants
it. There are no "deny" rules — you simply don't grant what you don't want.

---

## ServiceAccounts: identity for pods

Every pod runs as a **ServiceAccount (SA)**. If you don't specify one, it uses the
`default` SA in its namespace. The SA's token is mounted into the pod so code can
call the Kubernetes API as that identity.

```yaml
# sa.yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: node-app-sa
  namespace: demo
```

Use it in a pod/Deployment template:

```yaml
spec:
  serviceAccountName: node-app-sa
  # If your app never calls the K8s API, turn the token mount off entirely:
  automountServiceAccountToken: false
```

> Good default for app pods: if your Node.js service doesn't talk to the
> Kubernetes API, set `automountServiceAccountToken: false` so a compromised pod
> can't use the token.

---

## Roles & RoleBindings (namespaced)

A **Role** is a set of permissions *within one namespace*. A **RoleBinding** grants
that Role to a subject (a user, group, or ServiceAccount).

```yaml
# role.yaml — allow reading pods & their logs in namespace "demo"
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  namespace: demo
  name: pod-reader
rules:
  - apiGroups: [""]                 # "" = the core API group
    resources: ["pods", "pods/log"]
    verbs: ["get", "list", "watch"]
---
# rolebinding.yaml — give that Role to our ServiceAccount
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  namespace: demo
  name: read-pods
subjects:
  - kind: ServiceAccount
    name: node-app-sa
    namespace: demo
roleRef:
  kind: Role
  name: pod-reader
  apiGroup: rbac.authorization.k8s.io
```

Apply and verify:

```bash
kubectl apply -f sa.yaml -f role.yaml -f rolebinding.yaml
# Can this SA list pods? (impersonate the SA with --as)
kubectl auth can-i list pods \
  --as=system:serviceaccount:demo:node-app-sa -n demo      # -> yes
kubectl auth can-i delete pods \
  --as=system:serviceaccount:demo:node-app-sa -n demo      # -> no
```

`kubectl auth can-i` is your single most useful RBAC debugging tool. `--list`
dumps everything an identity can do:

```bash
kubectl auth can-i --list --as=system:serviceaccount:demo:node-app-sa -n demo
```

---

## ClusterRoles & ClusterRoleBindings (cluster-wide)

Roles are namespaced. When you need cluster-scoped resources (nodes,
namespaces, PersistentVolumes) or the *same* permissions across *all* namespaces,
use a **ClusterRole**.

| Object | Scope | Binds to |
|--------|-------|----------|
| `Role` | one namespace | `RoleBinding` |
| `ClusterRole` | cluster-wide (or reusable per-ns) | `ClusterRoleBinding` *or* a `RoleBinding` |

A neat trick: bind a **ClusterRole** with a **RoleBinding** to grant its
permissions *only within one namespace* — reuse one definition everywhere.

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: secret-reader
rules:
  - apiGroups: [""]
    resources: ["secrets"]
    verbs: ["get", "list"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding          # namespaced binding of a ClusterRole
metadata:
  name: read-secrets-in-demo
  namespace: demo
subjects:
  - kind: ServiceAccount
    name: node-app-sa
    namespace: demo
roleRef:
  kind: ClusterRole
  name: secret-reader
  apiGroup: rbac.authorization.k8s.io
```

Kubernetes ships built-in ClusterRoles you can bind to instead of writing your own:
`view` (read-only), `edit` (read/write most things), `admin` (full control within a
namespace), and `cluster-admin` (god mode — grant sparingly).

---

## securityContext: hardening the pod itself

RBAC controls API access. **`securityContext`** controls how the *container
process* runs on the node. A least-privilege app container:

```yaml
spec:
  serviceAccountName: node-app-sa
  automountServiceAccountToken: false
  securityContext:                 # pod-level
    runAsNonRoot: true
    runAsUser: 1000
    fsGroup: 2000
    seccompProfile:
      type: RuntimeDefault
  containers:
    - name: node-app
      image: node-app:1.0
      imagePullPolicy: IfNotPresent
      securityContext:             # container-level (overrides/extends pod-level)
        allowPrivilegeEscalation: false
        readOnlyRootFilesystem: true
        capabilities:
          drop: ["ALL"]            # drop all Linux capabilities
      ports:
        - containerPort: 3000
      volumeMounts:
        - name: tmp                # readOnlyRootFilesystem needs writable temp
          mountPath: /tmp
  volumes:
    - name: tmp
      emptyDir: {}
```

What each line buys you:

| Field | Effect |
|-------|--------|
| `runAsNonRoot: true` | refuses to start if the image would run as root |
| `runAsUser: 1000` | run as a specific non-root UID |
| `allowPrivilegeEscalation: false` | process can't gain more privileges (no setuid) |
| `readOnlyRootFilesystem: true` | filesystem is read-only; mount `emptyDir` for paths you must write |
| `capabilities.drop: ["ALL"]` | remove all Linux capabilities; add back only what's needed |
| `seccompProfile.RuntimeDefault` | apply the runtime's default syscall filter |

Our course Dockerfile already does `USER node`, which pairs well with
`runAsNonRoot`. Because the app is a plain HTTP server that doesn't write to disk,
`readOnlyRootFilesystem: true` works as-is (with a writable `/tmp` if you ever need
it).

---

## NetworkPolicy: least privilege for traffic

By default **every pod can talk to every other pod**. A **NetworkPolicy** restricts
that — but only if your CNI plugin enforces it (kind's default `kindnet` does *not*;
install Calico, or use minikube with Calico, to see it bite).

A common pattern is "default deny, then allow what you need":

```yaml
# 1) Deny all ingress to pods in "demo"
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-ingress
  namespace: demo
spec:
  podSelector: {}                  # all pods in the namespace
  policyTypes: ["Ingress"]
  # no ingress rules => nothing is allowed in
---
# 2) Allow the frontend to reach the backend on port 3000
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-frontend-to-backend
  namespace: demo
spec:
  podSelector:
    matchLabels: { app: backend }
  policyTypes: ["Ingress"]
  ingress:
    - from:
        - podSelector:
            matchLabels: { app: frontend }
      ports:
        - protocol: TCP
          port: 3000
```

Mental model: a NetworkPolicy *selects* pods (`podSelector`) and then *whitelists*
the traffic described in its rules. Any traffic not matched is dropped — but only
for pods that some policy selects.

---

## Least-privilege checklist

When you ship a workload, ask:

- Does this pod need the Kubernetes API at all? If not → `automountServiceAccountToken: false`.
- If it does → a narrow **Role** with only the verbs/resources it uses, never `cluster-admin`.
- Is it running as non-root with capabilities dropped and root FS read-only?
- Are Secrets mounted only where needed, and is access to them restricted by RBAC?
- Is network traffic restricted to the connections the app actually makes?

---

## Practice exercises

Try these against your local cluster (create the namespace first with
`kubectl create namespace demo`). Attempt them before peeking at the solutions.

**Exercise 15.1** — Create a ServiceAccount `node-app-sa` in namespace `demo`, then
use `kubectl auth can-i` to confirm it *cannot* list pods yet.

**Exercise 15.2** — Write a `Role` + `RoleBinding` that lets `node-app-sa` `get`,
`list`, and `watch` **pods** and **pods/log** in `demo`. Verify with
`kubectl auth can-i list pods --as=system:serviceaccount:demo:node-app-sa -n demo`.

**Exercise 15.3** — Grant `node-app-sa` read access to **Secrets** in `demo` by
binding the built-in `view` ClusterRole *with a RoleBinding* (namespaced). Then
confirm it can `get secrets` but still cannot `delete` them.

**Exercise 15.4** — Take the course Deployment and add a hardened `securityContext`:
non-root, `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`,
`capabilities.drop: ["ALL"]`. Roll it out and confirm the pod becomes Ready (add a
writable `emptyDir` at `/tmp` if needed).

**Exercise 15.5** — Write two NetworkPolicies in `demo`: a default-deny-ingress, and
one that allows pods labelled `app: frontend` to reach pods labelled `app: backend`
on TCP 3000. (You don't need a Calico cluster to write them correctly — describe how
you'd verify the rules if enforcement were on.)

---

## Solutions

<details>
<summary>Exercise 15.1</summary>

```bash
kubectl create namespace demo
kubectl create serviceaccount node-app-sa -n demo
# or apply the YAML from the lesson

kubectl auth can-i list pods \
  --as=system:serviceaccount:demo:node-app-sa -n demo
# -> no   (deny-by-default: the SA has no Roles bound yet)
```
</details>

<details>
<summary>Exercise 15.2</summary>

```yaml
# role.yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: { namespace: demo, name: pod-reader }
rules:
  - apiGroups: [""]
    resources: ["pods", "pods/log"]
    verbs: ["get", "list", "watch"]
---
# rolebinding.yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: { namespace: demo, name: read-pods }
subjects:
  - kind: ServiceAccount
    name: node-app-sa
    namespace: demo
roleRef:
  kind: Role
  name: pod-reader
  apiGroup: rbac.authorization.k8s.io
```
```bash
kubectl apply -f role.yaml -f rolebinding.yaml
kubectl auth can-i list pods \
  --as=system:serviceaccount:demo:node-app-sa -n demo     # -> yes
kubectl auth can-i get pods/log \
  --as=system:serviceaccount:demo:node-app-sa -n demo     # -> yes
kubectl auth can-i delete pods \
  --as=system:serviceaccount:demo:node-app-sa -n demo     # -> no
```
</details>

<details>
<summary>Exercise 15.3</summary>

Bind the built-in `view` ClusterRole with a namespaced RoleBinding so the grant is
limited to `demo`:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: { name: view-in-demo, namespace: demo }
subjects:
  - kind: ServiceAccount
    name: node-app-sa
    namespace: demo
roleRef:
  kind: ClusterRole
  name: view            # built-in read-only ClusterRole
  apiGroup: rbac.authorization.k8s.io
```
```bash
kubectl apply -f view-binding.yaml
kubectl auth can-i get secrets \
  --as=system:serviceaccount:demo:node-app-sa -n demo     # -> yes
kubectl auth can-i delete secrets \
  --as=system:serviceaccount:demo:node-app-sa -n demo     # -> no
```
Note: `view` deliberately can read Secrets. If that's too broad, write a narrow Role
scoped to specific secret names instead.
</details>

<details>
<summary>Exercise 15.4</summary>

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: node-app, namespace: demo }
spec:
  replicas: 1
  selector: { matchLabels: { app: node-app } }
  template:
    metadata: { labels: { app: node-app } }
    spec:
      serviceAccountName: node-app-sa
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: node-app
          image: node-app:1.0
          imagePullPolicy: IfNotPresent
          ports: [{ containerPort: 3000 }]
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
          volumeMounts:
            - { name: tmp, mountPath: /tmp }
      volumes:
        - name: tmp
          emptyDir: {}
```
```bash
kubectl apply -f deploy-hardened.yaml
kubectl rollout status deploy/node-app -n demo
kubectl get pod -n demo                 # Running & Ready
# If it CrashLoops with a write error, find the path and back it with an emptyDir.
```
</details>

<details>
<summary>Exercise 15.5</summary>

```yaml
# default-deny-ingress.yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny-ingress, namespace: demo }
spec:
  podSelector: {}
  policyTypes: ["Ingress"]
---
# allow-frontend-to-backend.yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: allow-frontend-to-backend, namespace: demo }
spec:
  podSelector: { matchLabels: { app: backend } }
  policyTypes: ["Ingress"]
  ingress:
    - from:
        - podSelector: { matchLabels: { app: frontend } }
      ports:
        - { protocol: TCP, port: 3000 }
```
```bash
kubectl apply -f default-deny-ingress.yaml -f allow-frontend-to-backend.yaml
```
How you'd verify (on a Calico-enabled cluster):
```bash
# from a frontend pod -> should succeed
kubectl exec -n demo deploy/frontend -- wget -qO- backend:3000/
# from an unrelated pod -> should hang/fail (blocked)
kubectl run probe --image=busybox -n demo --rm -it --restart=Never \
  -- wget -T 3 -qO- backend:3000/
```
On kind's default CNI the policies are accepted but not enforced, so both would
succeed — the YAML is still correct.
</details>

---

**Next:** [Final Project — Deploy a Multi-Service Node.js App](../final-project/README.md)
