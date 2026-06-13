# Lesson 13 — Observability

**Goal:** Know what your cluster and apps are doing, and debug them fast. You'll
master logs, events, and metrics, and walk through a systematic debugging playbook
for the failures you'll actually hit.

---

## The three pillars (and where Kubernetes fits)

Observability is usually framed as **logs** (what happened), **metrics** (how much/
how fast), and **traces** (the path of a request across services). Kubernetes gives
you logs and basic metrics out of the box; full metrics/tracing come from add-ons
(Prometheus, Grafana, OpenTelemetry, Jaeger). This lesson focuses on the built-in
tools you'll use every day, then points at the ecosystem.

---

## Logs

Containers should log to **stdout/stderr** (our node-app does). Kubernetes captures
that stream so you can read it without touching the container.

```bash
kubectl logs <pod>                    # current logs
kubectl logs <pod> -f                 # follow (stream live)
kubectl logs <pod> --tail=50          # last 50 lines
kubectl logs <pod> --since=10m        # last 10 minutes
kubectl logs <pod> -c <container>     # a specific container in the pod
kubectl logs <pod> --previous         # logs from the PREVIOUS (crashed) container
```

`--previous` is gold for crash loops: it shows the output of the container instance
that just died, which is usually where the error message is.

For Deployments (multiple pods), select by label and aggregate:

```bash
kubectl logs -l app=node-app --tail=20 --prefix       # logs across all matching pods
```

> In production you ship logs to a central system (Loki, Elasticsearch, a cloud
> logging service) via a DaemonSet collector, because pod logs vanish when pods do.
> `kubectl logs` is for live debugging, not long-term storage.

---

## Events: the cluster's narration

When something can't be scheduled, an image won't pull, or a probe fails,
Kubernetes records an **Event**. Events are the first place to look when a pod is
stuck.

```bash
kubectl get events --sort-by=.lastTimestamp        # recent events, namespace-wide
kubectl get events --sort-by=.lastTimestamp -A     # across all namespaces
kubectl describe pod <pod>                          # Events for THIS pod at the bottom
```

The Events section of `kubectl describe pod` answers "why isn't this working?" more
often than anything else — read it first.

---

## Metrics

`kubectl top` shows live CPU/memory usage — but only if **metrics-server** is
installed.

```bash
# Install metrics-server first:
# minikube: minikube addons enable metrics-server
# kind: kubectl apply -f <metrics-server components manifest> (add --kubelet-insecure-tls for kind)

kubectl top nodes        # CPU/memory per node
kubectl top pods         # per pod
kubectl top pods -A      # everywhere
kubectl top pods --containers   # break down by container
```

For real monitoring you install **Prometheus** (scrapes and stores metrics) and
**Grafana** (dashboards), usually via the `kube-prometheus-stack` Helm chart. Your
Node.js app would expose a `/metrics` endpoint (e.g. with the `prom-client` npm
package) that Prometheus scrapes. That's beyond this course's scope, but know the
shape of it: app exposes metrics → Prometheus scrapes → Grafana visualizes →
Alertmanager pages you.

---

## A systematic debugging playbook

When something's wrong, go in this order. Don't skip steps.

**1. Is the pod running?**
```bash
kubectl get pods
```
Read the STATUS column. Common values and what they mean:

| STATUS | Meaning | First thing to check |
|--------|---------|----------------------|
| `Pending` | Not scheduled yet | `describe pod` → events (no node has resources? PVC unbound?) |
| `ContainerCreating` | Pulling image / mounting | `describe pod` → events |
| `ImagePullBackOff` / `ErrImagePull` | Can't fetch the image | image name/tag, registry auth, `imagePullPolicy` |
| `CrashLoopBackOff` | Container keeps exiting | `logs --previous` (the app is erroring on startup) |
| `Running` but `0/1` READY | Readiness probe failing | `describe pod` → probe events; the `/ready` logic |
| `OOMKilled` (in describe) | Exceeded memory limit | raise memory limit or fix the leak |

**2. Why? Read the events.**
```bash
kubectl describe pod <pod>     # scroll to Events
```

**3. What did the app say?**
```bash
kubectl logs <pod>
kubectl logs <pod> --previous  # if it crashed
```

**4. Get inside and poke around.**
```bash
kubectl exec -it <pod> -- sh
# check env vars, hit localhost, look at files, test DNS:
printenv
wget -qO- http://localhost:3000/
nslookup node-app
```

**5. Is networking/Service the problem?**
```bash
kubectl get endpoints <service>     # empty? your selector matches no ready pods
kubectl get svc
```
An empty endpoints list almost always means the Service selector doesn't match any
**ready** pod labels — a classic, and the readiness link is why this lives next to
Lesson 10.

**6. Ephemeral debug container (advanced).** If your image has no shell, attach a
debugging toolbox to a running pod:
```bash
kubectl debug -it <pod> --image=busybox:1.36 --target=<container>
```

---

## Other handy inspection commands

```bash
kubectl get all                       # pods, services, deployments, etc. at a glance
kubectl get pod <pod> -o yaml         # the full live object (great for diffing)
kubectl get pod <pod> -o jsonpath='{.status.phase}'
kubectl explain deployment.spec.strategy   # offline docs for any field
kubectl api-resources                 # every resource type available
```

---

## Practice exercises

**Exercise 13.1** — Deploy `node-app` (3 replicas). Stream the logs from **all**
three pods at once using a label selector.

**Exercise 13.2** — Create a pod that references a non-existent image and use the
debugging playbook (get → describe → events) to state precisely why it's stuck.

**Exercise 13.3** — Cause a `CrashLoopBackOff` (e.g. a busybox pod whose command is
`sh -c "echo starting; exit 1"`). Use `kubectl logs --previous` to read the output
of the crashed container and confirm your diagnosis.

**Exercise 13.4** — Install metrics-server and use `kubectl top pods` to find which
pod is using the most memory. (If you can't install it, write down the exact
command you would run and what it reports.)

**Exercise 13.5** — Create a Service whose selector matches **no** pods (wrong
label). Show that its endpoints list is empty, then explain why traffic to it would
fail and how you'd fix it.

---

## Solutions

<details>
<summary>Exercise 13.1</summary>

```bash
kubectl apply -f deployment.yaml      # 3 replicas, label app=node-app
kubectl logs -l app=node-app -f --prefix --max-log-requests=3
```
`--prefix` tags each line with its pod name; `--max-log-requests` raises the limit
so all three streams attach.
</details>

<details>
<summary>Exercise 13.2</summary>

```bash
kubectl run bad --image=does-not-exist:1.0
kubectl get pod bad                    # ImagePullBackOff
kubectl describe pod bad               # Events: "Failed to pull image ... not found"
```
State: it's stuck because the container runtime cannot pull the image (it doesn't
exist), so the container never starts. Fix: correct the image name/tag (and ensure
it's loaded locally or pullable). Clean up: `kubectl delete pod bad`.
</details>

<details>
<summary>Exercise 13.3</summary>

```bash
kubectl run crasher --image=busybox:1.36 -- sh -c "echo starting; exit 1"
kubectl get pod crasher -w             # CrashLoopBackOff after a few restarts
kubectl logs crasher --previous        # prints "starting" from the dead container
```
Diagnosis: the command exits 1 immediately, so the kubelet restarts it, repeatedly,
with backoff. `--previous` shows the last instance's output. Clean up:
`kubectl delete pod crasher`.
</details>

<details>
<summary>Exercise 13.4</summary>

```bash
# minikube:
minikube addons enable metrics-server
# (kind needs the components manifest with --kubelet-insecure-tls)

kubectl top pods --all-namespaces --sort-by=memory
```
The top row is the heaviest memory user. (`kubectl top` returns "Metrics not
available" until metrics-server has been running for a minute or two.)
</details>

<details>
<summary>Exercise 13.5</summary>

```yaml
apiVersion: v1
kind: Service
metadata: { name: broken-svc }
spec:
  selector: { app: nonexistent-label }
  ports: [{ port: 80, targetPort: 3000 }]
```
```bash
kubectl apply -f broken-svc.yaml
kubectl get endpoints broken-svc       # <none> — no endpoints
```
Traffic fails because the Service has no endpoints: its selector matches no ready
pods, so there's nowhere to route. Fix: change the selector to match your pods'
actual labels (e.g. `app: node-app`) — then endpoints populate and traffic flows.
</details>

---

**Next:** [Lesson 14 — Autoscaling (HPA)](14-autoscaling-hpa.md)
