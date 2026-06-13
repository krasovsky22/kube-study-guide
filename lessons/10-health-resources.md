# Lesson 10 — Health Checks & Resource Management

**Goal:** Make your app production-ready. You'll add liveness, readiness, and
startup probes so Kubernetes knows when to restart or route traffic, and set CPU/
memory requests and limits so the scheduler and node behave predictably.

Our Node.js app already exposes `/healthz` (liveness) and `/ready` (readiness),
plus `/toggle-health` and `/toggle-ready` so you can break them on purpose.

---

## Probes: how Kubernetes checks your app

By default Kubernetes only knows your container is "running" if its process is
alive. But a process can be alive and **broken** (deadlocked, out of memory, stuck
on a dependency). Probes let Kubernetes ask your app directly.

| Probe | Question | If it fails… |
|-------|----------|--------------|
| **livenessProbe** | "Are you alive/healthy?" | Kubernetes **restarts** the container |
| **readinessProbe** | "Ready to receive traffic?" | Pod is **removed from Service endpoints** (no restart) |
| **startupProbe** | "Have you finished starting up?" | Holds off liveness/readiness until startup completes |

The distinction between liveness and readiness is the key idea:

- **Readiness failing** = "don't send me traffic right now" (temporary; e.g. warming
  a cache, waiting on a DB). The pod keeps running.
- **Liveness failing** = "I'm broken, restart me." The container is killed and
  recreated.

Getting these backwards causes outages — e.g. a liveness probe that fails during a
slow startup will restart-loop your app forever. That's what startup probes fix.

---

## Probe types

A probe can check health three ways:

- **httpGet** — HTTP request to a path/port; 2xx–3xx = success. (Most common.)
- **tcpSocket** — can a TCP connection be opened on a port?
- **exec** — run a command in the container; exit code 0 = success.

---

## Adding probes to the Node.js app

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: node-app
spec:
  replicas: 3
  selector:
    matchLabels:
      app: node-app
  template:
    metadata:
      labels:
        app: node-app
    spec:
      containers:
        - name: node-app
          image: node-app:1.0
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000

          # "Has the app finished booting?" — runs first, protects slow starts
          startupProbe:
            httpGet:
              path: /healthz
              port: 3000
            failureThreshold: 30      # allow up to 30 * 5s = 150s to start
            periodSeconds: 5

          # "Is the app healthy?" — restarts the container if it fails
          livenessProbe:
            httpGet:
              path: /healthz
              port: 3000
            initialDelaySeconds: 0    # startupProbe already gated the start
            periodSeconds: 10
            failureThreshold: 3

          # "Should this pod receive traffic right now?"
          readinessProbe:
            httpGet:
              path: /ready
              port: 3000
            periodSeconds: 5
            failureThreshold: 2
```

Key timing fields: `initialDelaySeconds` (wait before first check),
`periodSeconds` (how often), `timeoutSeconds` (per-check timeout),
`failureThreshold` (consecutive failures before acting), `successThreshold`.

```bash
kubectl apply -f deployment.yaml
kubectl get pods               # READY column shows readiness (e.g. 1/1)
kubectl describe pod <pod>     # Events show probe activity
```

### See readiness in action

```bash
# Make ONE pod report not-ready and watch it leave the Service endpoints:
kubectl exec <pod> -- wget -qO- http://localhost:3000/toggle-ready
kubectl get endpoints node-app      # that pod's IP disappears from the list
# Toggle back:
kubectl exec <pod> -- wget -qO- http://localhost:3000/toggle-ready
```

The pod stays running the whole time — readiness only controls traffic. If you'd
toggled `/toggle-health` instead, the liveness probe would fail and Kubernetes
would **restart** that container (watch the RESTARTS count climb).

---

## Resource requests & limits

Each container can declare how much CPU and memory it needs. This drives scheduling
and protects nodes from noisy neighbors.

- **requests** — the amount **guaranteed** to the container. The scheduler uses
  this to decide which node has room. A pod won't be placed on a node that can't
  satisfy its requests.
- **limits** — the **maximum** the container may use. Exceed the memory limit and
  the container is **OOM-killed** (terminated). Exceed the CPU limit and it's
  **throttled** (slowed), not killed.

```yaml
          resources:
            requests:
              cpu: "100m"        # 100 millicores = 0.1 of a CPU core
              memory: "128Mi"
            limits:
              cpu: "500m"        # may burst up to 0.5 core
              memory: "256Mi"    # killed if it exceeds 256Mi
```

Units: CPU in cores or millicores (`1` = one core, `500m` = half a core). Memory in
bytes with suffixes (`Mi` = mebibytes, `Gi` = gibibytes).

```bash
kubectl describe pod <pod>     # see Requests/Limits
kubectl top pods               # live usage (needs metrics-server installed)
kubectl top nodes
```

> `kubectl top` needs **metrics-server**. minikube: `minikube addons enable
> metrics-server`. kind: install the metrics-server manifest. You'll also need it
> for autoscaling in Lesson 14.

---

## Quality of Service (QoS) classes

Based on requests/limits, Kubernetes assigns each pod a QoS class that decides
**who gets evicted first** when a node runs low on memory:

- **Guaranteed** — requests == limits for every resource. Evicted last. Best for
  critical workloads.
- **Burstable** — has requests but limits are higher (or partially set). Middle
  priority.
- **BestEffort** — no requests or limits at all. **Evicted first.** Avoid in
  production.

Setting sensible requests/limits isn't optional polish — it's what keeps your nodes
stable and your important pods alive under pressure.

---

## Practice exercises

**Exercise 10.1** — Add liveness and readiness probes to a `node-app` Deployment,
pointing at `/healthz` and `/ready`. Confirm pods report `1/1` ready.

**Exercise 10.2** — Toggle one pod's readiness off (via `/toggle-ready`) and prove
its IP is removed from the Service endpoints while the pod keeps running. Toggle it
back.

**Exercise 10.3** — Toggle one pod's health off (via `/toggle-health`) and observe
Kubernetes restart that container. Confirm by watching the RESTARTS count.

**Exercise 10.4** — Add resource requests (`100m` CPU / `128Mi`) and limits (`500m`
CPU / `256Mi`) to the Deployment. Verify them with `kubectl describe`.

**Exercise 10.5** — Identify the QoS class your pod was assigned and explain why.
Then change the spec so it becomes `Guaranteed`.

---

## Solutions

<details>
<summary>Exercise 10.1</summary>

Use the lesson's Deployment manifest (with the liveness/readiness probes). Then:
```bash
kubectl apply -f deployment.yaml
kubectl get pods               # READY 1/1 once readiness passes
kubectl describe pod <pod> | grep -A3 -i liveness
```
</details>

<details>
<summary>Exercise 10.2</summary>

```bash
P=$(kubectl get pods -l app=node-app -o jsonpath='{.items[0].metadata.name}')
kubectl exec $P -- wget -qO- http://localhost:3000/toggle-ready
kubectl get pod $P             # still Running, but READY becomes 0/1
kubectl get endpoints node-app # $P's IP no longer listed
kubectl exec $P -- wget -qO- http://localhost:3000/toggle-ready   # restore
```
Readiness gates traffic only; the container is never restarted.
</details>

<details>
<summary>Exercise 10.3</summary>

```bash
P=$(kubectl get pods -l app=node-app -o jsonpath='{.items[0].metadata.name}')
kubectl exec $P -- wget -qO- http://localhost:3000/toggle-health
kubectl get pod $P -w          # RESTARTS increments after liveness fails 3x
```
Liveness failure → the kubelet kills and restarts the container. After restart the
fresh process reports healthy again.
</details>

<details>
<summary>Exercise 10.4</summary>

Add under the container spec:
```yaml
          resources:
            requests: { cpu: "100m", memory: "128Mi" }
            limits:   { cpu: "500m", memory: "256Mi" }
```
```bash
kubectl apply -f deployment.yaml
kubectl describe pod <pod> | grep -A6 -i requests
```
</details>

<details>
<summary>Exercise 10.5</summary>

```bash
kubectl get pod <pod> -o jsonpath='{.status.qosClass}'; echo
```
With requests `< ` limits you'll get **Burstable**. To make it **Guaranteed**, set
requests **equal to** limits for every resource:
```yaml
          resources:
            requests: { cpu: "500m", memory: "256Mi" }
            limits:   { cpu: "500m", memory: "256Mi" }
```
Re-apply and re-check — `qosClass` becomes `Guaranteed`, so it's evicted last under
memory pressure.
</details>

---

**Next:** [Lesson 11 — Ingress](11-ingress.md)
