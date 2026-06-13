# Lesson 04 — Deployments & ReplicaSets

**Goal:** Stop managing pods by hand. Learn how Deployments give you scaling,
self-healing, zero-downtime rollouts, and instant rollbacks — the workhorse object
you'll use for almost every stateless app.

---

## The hierarchy

```
Deployment  ──manages──►  ReplicaSet  ──manages──►  Pods
 (versioned,                (keeps N copies          (your containers)
  rollouts)                  running)
```

- A **ReplicaSet** ensures a specified number of identical pods are running. If one
  dies, it makes another. That's *self-healing*.
- A **Deployment** sits on top of ReplicaSets and adds **versioned updates**: when
  you change the image, it creates a *new* ReplicaSet and gradually shifts pods
  from old to new — a rolling update — and can roll back if something goes wrong.

You'll almost always create **Deployments**, not ReplicaSets or Pods directly. The
Deployment manages the ReplicaSet, which manages the Pods.

---

## Writing a Deployment

Create `deployment.yaml`:

```yaml
apiVersion: apps/v1        # Deployments live in the "apps" API group
kind: Deployment
metadata:
  name: node-app
  labels:
    app: node-app
spec:
  replicas: 3              # desired number of pods
  selector:               # how the Deployment finds the pods it owns
    matchLabels:
      app: node-app
  template:               # the pod template — a Pod spec, minus name
    metadata:
      labels:
        app: node-app     # MUST match spec.selector.matchLabels above
    spec:
      containers:
        - name: node-app
          image: node-app:1.0
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000
          env:
            - name: GREETING
              value: "Hello from a Deployment"
```

Two parts are crucial and trip people up:

1. **`selector.matchLabels`** tells the Deployment which pods belong to it.
2. **`template.metadata.labels`** are the labels stamped on the pods it creates.

**These two must match.** If they don't, Kubernetes rejects the manifest. The
Deployment literally finds its pods by their labels.

Apply and observe the hierarchy:

```bash
kubectl apply -f deployment.yaml
kubectl get deployments
kubectl get replicasets       # note the ReplicaSet the Deployment created
kubectl get pods              # 3 pods, names like node-app-<rs-hash>-<random>
kubectl get pods --show-labels
```

---

## Self-healing in action

Delete a pod and watch Kubernetes immediately replace it:

```bash
kubectl get pods
kubectl delete pod <one-of-the-pod-names>
kubectl get pods       # a new pod is already being created to restore count to 3
```

You declared `replicas: 3`. The ReplicaSet controller never lets the actual count
drift below that. You didn't ask it to recreate the pod — it just does, forever.

---

## Scaling

Two ways. Imperative (quick):

```bash
kubectl scale deployment node-app --replicas=5
kubectl get pods       # now 5
```

Declarative (preferred — edit the file and re-apply):

```bash
# change replicas: 3 to replicas: 5 in deployment.yaml, then:
kubectl apply -f deployment.yaml
```

Use the declarative way for anything you want to keep, so your YAML stays the
source of truth. The imperative way is handy for quick experiments.

---

## Rolling updates (zero-downtime deploys)

This is the headline feature. Change the image version and the Deployment replaces
pods **gradually**, keeping the app available throughout.

First make a `node-app:2.0` image (any change is fine — e.g. tweak the greeting in
`server.js`), build it, and load it into your cluster as in Lesson 01. Then:

```bash
# Update the image (imperative shortcut):
kubectl set image deployment/node-app node-app=node-app:2.0

# Watch the rollout happen pod-by-pod:
kubectl rollout status deployment/node-app
kubectl get pods -w
```

Behind the scenes the Deployment created a **new ReplicaSet** for 2.0 and scaled
the old one down to zero, a few pods at a time. You control the pace with
`spec.strategy.rollingUpdate` (`maxSurge`, `maxUnavailable`).

Check rollout history:

```bash
kubectl rollout history deployment/node-app
```

## Rollbacks

Shipped a bad version? Roll back instantly:

```bash
kubectl rollout undo deployment/node-app
kubectl rollout status deployment/node-app
```

It reactivates the previous ReplicaSet. Because the old ReplicaSet was scaled to
zero but not deleted, rollback is near-instant. This safety net is a huge reason
to use Deployments.

---

## Updating declaratively

The clean way to update in real life is to edit `image: node-app:1.0` →
`image: node-app:2.0` in `deployment.yaml` and run `kubectl apply -f deployment.yaml`.
Kubernetes diffs the new spec against the running one and performs the rolling
update. Your file always reflects what *should* be running.

---

## Practice exercises

**Exercise 4.1** — Create a Deployment named `web` running 4 replicas of
`node-app:1.0`. Confirm 4 pods are running and all share the label `app=web`.

**Exercise 4.2** — Delete two of the `web` pods at once. Without doing anything
else, confirm the Deployment restores the count back to 4. Explain *which*
controller did this and why.

**Exercise 4.3** — Scale `web` down to 2 replicas using the imperative command,
then scale it to 6 by editing the manifest and re-applying. Confirm each time.

**Exercise 4.4** — Build `node-app:2.0` (change the greeting), load it into the
cluster, and perform a rolling update of `web` to 2.0 while watching the rollout.
Then roll it back to 1.0 and confirm.

**Exercise 4.5** — Intentionally create a Deployment whose `selector.matchLabels`
does **not** match its `template.metadata.labels`. Apply it and read the error.
What does Kubernetes tell you?

---

## Solutions

<details>
<summary>Exercise 4.1</summary>

`web.yaml`:
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 4
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: node-app
          image: node-app:1.0
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000
```
```bash
kubectl apply -f web.yaml
kubectl get pods -l app=web --show-labels    # -l filters by label; expect 4 pods
```
</details>

<details>
<summary>Exercise 4.2</summary>

```bash
kubectl get pods -l app=web
kubectl delete pod <pod-a> <pod-b>
kubectl get pods -l app=web      # back to 4 quickly
```

The **ReplicaSet controller** (created and owned by the Deployment) did it. Its
reconciliation loop saw current replicas (2) < desired (4) and created two
replacement pods to close the gap.
</details>

<details>
<summary>Exercise 4.3</summary>

```bash
kubectl scale deployment web --replicas=2
kubectl get pods -l app=web      # 2

# Edit web.yaml: replicas: 6, then:
kubectl apply -f web.yaml
kubectl get pods -l app=web      # 6
```
</details>

<details>
<summary>Exercise 4.4</summary>

```bash
# Edit examples/node-app/server.js greeting, then:
cd examples/node-app
docker build -t node-app:2.0 .
kind load docker-image node-app:2.0 --name k8s-course   # or minikube image load

kubectl set image deployment/web node-app=node-app:2.0
kubectl rollout status deployment/web

# Roll back:
kubectl rollout undo deployment/web
kubectl rollout status deployment/web
```
</details>

<details>
<summary>Exercise 4.5</summary>

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mismatch
spec:
  replicas: 1
  selector:
    matchLabels:
      app: foo            # selector says foo
  template:
    metadata:
      labels:
        app: bar          # template says bar  ← mismatch!
    spec:
      containers:
        - name: c
          image: node-app:1.0
          imagePullPolicy: IfNotPresent
```
```bash
kubectl apply -f mismatch.yaml
# Error: "selector does not match template labels"
```

Kubernetes refuses because a Deployment must be able to find the pods it creates by
its own selector. This is one of the most common beginner mistakes — when you see
this error, line up `selector.matchLabels` with `template.metadata.labels`.
</details>

---

**Next:** [Lesson 05 — Services](05-services.md)
