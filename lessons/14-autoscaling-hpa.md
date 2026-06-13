# Lesson 14 — Autoscaling (HPA)

**Goal:** Make your app scale itself. The **HorizontalPodAutoscaler (HPA)**
automatically adds and removes pod replicas based on observed load (CPU, memory, or
custom metrics), so you handle traffic spikes without manual `kubectl scale`.

---

## Three kinds of autoscaling (don't confuse them)

| Autoscaler | Scales | Trigger |
|------------|--------|---------|
| **HPA** (Horizontal Pod Autoscaler) | **number of pods** | pod metrics (CPU/mem/custom) |
| **VPA** (Vertical Pod Autoscaler) | a pod's **CPU/memory requests** | usage over time |
| **Cluster Autoscaler** | **number of nodes** | unschedulable pods |

This lesson is about **HPA** — the one you'll use most. It changes a Deployment's
`replicas` for you, in response to load.

---

## How HPA works

HPA runs a control loop (every ~15s by default):

> read current metric (e.g. average CPU across pods) → compare to your target →
> compute desired replica count → scale the Deployment toward it

The core formula:

```
desiredReplicas = ceil( currentReplicas × ( currentMetricValue / targetValue ) )
```

Example: 3 pods averaging 90% CPU, target 50% → `ceil(3 × 90/50)` = `ceil(5.4)` =
**6 pods**. As load drops, it scales back down (more cautiously, to avoid flapping).

**Prerequisites:**
1. **metrics-server** must be installed (HPA reads metrics from it).
2. Your pods **must have resource `requests`** set — HPA's CPU percentage is *a
   percentage of the request*. No request → CPU-based HPA can't compute a target.

---

## Set up metrics-server and a Deployment with requests

```bash
# minikube:
minikube addons enable metrics-server
# kind: apply the metrics-server components manifest (with --kubelet-insecure-tls)

kubectl top pods       # confirm metrics flow before continuing
```

Deployment **with requests** (HPA needs them):

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: node-app
spec:
  replicas: 1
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
          resources:
            requests:
              cpu: "100m"        # REQUIRED for CPU-based HPA
              memory: "64Mi"
            limits:
              cpu: "200m"
              memory: "128Mi"
---
apiVersion: v1
kind: Service
metadata:
  name: node-app
spec:
  selector:
    app: node-app
  ports:
    - port: 80
      targetPort: 3000
```

```bash
kubectl apply -f deployment.yaml
```

---

## Create an HPA

Imperative (quick):

```bash
kubectl autoscale deployment node-app --cpu-percent=50 --min=1 --max=10
```

Declarative (`hpa.yaml`, autoscaling/v2 — the modern API):

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: node-app
spec:
  scaleTargetRef:                  # what to scale
    apiVersion: apps/v1
    kind: Deployment
    name: node-app
  minReplicas: 1
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 50   # aim for ~50% of the CPU request, per pod
```

```bash
kubectl apply -f hpa.yaml
kubectl get hpa
kubectl get hpa node-app -w        # watch TARGETS and REPLICAS columns
```

`TARGETS` shows `current%/target%` (e.g. `12%/50%`). When current exceeds target,
replicas climb.

---

## Generate load and watch it scale

Drive CPU up with a load generator pod hammering the Service:

```bash
# Start a busybox that loops requests forever:
kubectl run load --rm -it --image=busybox:1.36 -- sh
# inside:
while true; do wget -qO- http://node-app/ >/dev/null; done
# leave it running
```

In another terminal:

```bash
kubectl get hpa node-app -w
kubectl get pods -w
```

Within a minute or two you'll see `TARGETS` rise above 50% and `REPLICAS` increase
toward `maxReplicas`. Stop the load (Ctrl+C in the load pod, which `--rm` cleans
up) and after the cooldown window the HPA scales back down.

> Our Node.js app is light, so a single busybox loop may not push CPU much. To make
> the demo pop, lower the CPU request (e.g. `50m`) and/or run several load pods. The
> *behavior* — replicas tracking load against the target — is the lesson.

---

## Scaling on memory and custom metrics

Swap `cpu` for `memory` in the metric block to scale on memory. For app-specific
signals (requests per second, queue depth), HPA supports **custom** and **external**
metrics, but those require an adapter (e.g. Prometheus Adapter) feeding the metrics
API. CPU/memory cover most needs; reach for custom metrics when load doesn't
correlate with CPU.

You can also tune **scaling behavior** to prevent flapping:

```yaml
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300   # wait 5 min of low load before scaling down
    scaleUp:
      stabilizationWindowSeconds: 0     # scale up immediately
```

---

## Practice exercises

> Requires metrics-server installed and a Deployment with CPU **requests** set.

**Exercise 14.1** — Confirm metrics-server works (`kubectl top pods` returns
numbers). If it doesn't, install/enable it and verify.

**Exercise 14.2** — Deploy `node-app` with a CPU request of `100m` and a Service.
Create an HPA targeting 50% CPU, min 1, max 6. Confirm the HPA shows a current/
target reading.

**Exercise 14.3** — Generate load against the Service and watch the HPA scale the
Deployment up. Record the replica count at peak. Then stop the load and confirm it
eventually scales back down.

**Exercise 14.4** — Explain, with the HPA formula, how many replicas you'd expect
if 4 pods are averaging 80% CPU against a 40% target.

**Exercise 14.5** — Modify the HPA to also scale on memory (in addition to CPU).
Apply it and confirm both metrics appear in `kubectl describe hpa`.

---

## Solutions

<details>
<summary>Exercise 14.1</summary>

```bash
minikube addons enable metrics-server     # or install components on kind
kubectl top pods
```
If you see CPU/memory numbers, you're set. "Metrics not available yet" just means
wait a minute after enabling.
</details>

<details>
<summary>Exercise 14.2</summary>

Apply the lesson's Deployment+Service (with `requests.cpu: 100m`), then:
```bash
kubectl autoscale deployment node-app --cpu-percent=50 --min=1 --max=6
# or apply hpa.yaml with maxReplicas: 6
kubectl get hpa node-app           # TARGETS shows e.g. 3%/50%
```
</details>

<details>
<summary>Exercise 14.3</summary>

```bash
kubectl run load --rm -it --image=busybox:1.36 -- sh
# inside: while true; do wget -qO- http://node-app/ >/dev/null; done

# other terminal:
kubectl get hpa node-app -w
kubectl get pods -l app=node-app -w
```
Replicas rise as TARGETS exceed 50%. Stop the load; after the scale-down
stabilization window (default ~5 min) replicas return toward `minReplicas`.
</details>

<details>
<summary>Exercise 14.4</summary>

`desiredReplicas = ceil(currentReplicas × current/target) = ceil(4 × 80/40) =
ceil(8) = 8`. You'd expect it to scale to **8** replicas (capped by `maxReplicas`
if that's lower).
</details>

<details>
<summary>Exercise 14.5</summary>

```yaml
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: { type: Utilization, averageUtilization: 50 }
    - type: Resource
      resource:
        name: memory
        target: { type: Utilization, averageUtilization: 70 }
```
```bash
kubectl apply -f hpa.yaml
kubectl describe hpa node-app      # shows both CPU and memory metrics
```
HPA scales based on whichever metric demands the *most* replicas at any moment.
</details>

---

**Next:** [Lesson 15 — RBAC & Security Basics](15-rbac-security.md)
