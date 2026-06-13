# Final Project — Deploy a Multi-Service Node.js App on Kubernetes

**Goal:** Bring together everything from Lessons 0–15 by deploying a small but
realistic **two-service Node.js application** to your local cluster, with
production-style configuration, health checking, autoscaling, and ingress routing.

This is your capstone. Try to build the whole thing yourself from the requirements
below *before* opening the worked solution. Struggling with `kubectl describe` and
`kubectl logs` is exactly the skill the course was building toward.

---

## The application

Two Node.js services (both provided in this course):

- **backend** — the course `node-app` (`examples/node-app`). Serves JSON at `/`,
  with `/healthz` and `/ready` probe endpoints. Reads `GREETING`, `COLOR`, and
  `API_KEY` from the environment.
- **frontend** — `final-project/app` (provided here). On `/` it calls the backend
  over **cluster DNS** and returns a combined JSON payload. Its `/ready` endpoint
  reports *not ready* when the backend is unreachable, so you can see readiness
  gating in action.

Request flow you're building:

```
   browser ──▶ Ingress ──▶ frontend Service ──▶ frontend Pods
                                                     │
                                          (cluster DNS: http://backend:3000)
                                                     ▼
                               backend Service ──▶ backend Pods ──▶ ConfigMap + Secret
```

---

## Requirements (your acceptance criteria)

Build all of this in a dedicated namespace called **`shop`**:

1. **Images built and loaded** into your cluster: `node-app:1.0` (backend) and
   `frontend-app:1.0` (frontend). Use `kind load docker-image ...` or
   `minikube image load ...` — no external registry needed.
2. **Backend Deployment** with **2 replicas**, exposed by a **ClusterIP Service**
   named `backend` on port 3000.
3. **Configuration**: backend gets `GREETING` and `COLOR` from a **ConfigMap** and
   `API_KEY` from a **Secret** (never hard-coded in the Deployment).
4. **Frontend Deployment** with **2 replicas**, exposed by a **ClusterIP Service**
   named `frontend` on port 3000, configured (via ConfigMap) to reach
   `http://backend:3000`.
5. **Probes** on both services: a **liveness** probe on `/healthz` and a
   **readiness** probe on `/ready`.
6. **Resource requests and limits** on every container.
7. **Security hardening** on both Deployments: run as non-root,
   `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, and drop all
   capabilities (mount an `emptyDir` at `/tmp` if a container needs scratch space).
8. **Ingress** routing host `shop.local` to the frontend Service, reachable from
   your machine.
9. **Autoscaling**: an **HPA** on the frontend (min 2, max 6, target ~60% CPU).
   Requires metrics-server.
10. *(Optional, stretch)* **NetworkPolicy**: default-deny ingress in `shop`, then
    allow only frontend→backend on 3000 (and the ingress controller→frontend).
11. *(Optional, stretch)* Package the whole thing as a **Helm chart** so it installs
    with a single `helm install`.

**Definition of done:** `curl -H "Host: shop.local" http://<ingress-ip>/` returns
JSON where `backendResponse.servedBy` changes between backend pod names across
requests, `backendResponse.apiKeyLoaded` is `true`, and `kubectl get hpa -n shop`
shows the frontend HPA with live metrics.

---

## Suggested order of work

1. Build & load both images.
2. `kubectl create namespace shop`.
3. ConfigMaps + Secret.
4. Backend Deployment + Service; confirm it answers via `kubectl port-forward`.
5. Frontend Deployment + Service; confirm it can reach the backend.
6. Ingress; test from your host with a `Host:` header or `/etc/hosts` entry.
7. metrics-server + HPA; generate load and watch it scale.
8. (Stretch) NetworkPolicy, then Helm.

Don't try to apply everything at once. Add one layer, verify it, then move on — the
same incremental debugging loop the lessons taught.

---

## Worked solution

Complete, applyable manifests live in **`final-project/solution/`**. Below is the
full walkthrough. Open each section only after you've attempted that part.

<details>
<summary>Step 1 — Build and load both images</summary>

```bash
# Backend (the course node-app)
cd examples/node-app
docker build -t node-app:1.0 .

# Frontend (this project)
cd ../../final-project/app
docker build -t frontend-app:1.0 .

# Load into your cluster (kind shown; cluster name from Lesson 0 was k8s-course)
kind load docker-image node-app:1.0     --name k8s-course
kind load docker-image frontend-app:1.0 --name k8s-course
# minikube equivalent:
#   minikube image load node-app:1.0
#   minikube image load frontend-app:1.0
```
Because the manifests use `imagePullPolicy: IfNotPresent`, Kubernetes uses these
locally-loaded images instead of trying to pull from a registry.
</details>

<details>
<summary>Step 2 — Namespace, ConfigMaps, and Secret</summary>

`solution/00-namespace.yaml` and `solution/01-config.yaml`:

```bash
kubectl apply -f solution/00-namespace.yaml
kubectl apply -f solution/01-config.yaml
kubectl get configmap,secret -n shop
```
The backend reads `GREETING`/`COLOR` via `envFrom` (ConfigMap) and `API_KEY` via a
`secretKeyRef`. The frontend reads `GREETING` and `BACKEND_URL` from its own
ConfigMap. Keeping `BACKEND_URL` in config (not code) is what lets you point the
frontend at a different backend per environment.
</details>

<details>
<summary>Step 3 — Backend Deployment + Service</summary>

`solution/02-backend.yaml` (2 replicas, probes, resources, hardened
securityContext, ClusterIP Service on 3000):

```bash
kubectl apply -f solution/02-backend.yaml
kubectl rollout status deploy/backend -n shop
kubectl get pods -n shop -l app=backend

# Smoke-test directly before wiring up the frontend:
kubectl port-forward -n shop svc/backend 8080:3000 &
curl -s localhost:8080/ | jq        # apiKeyLoaded should be true
kill %1
```
Note how `API_KEY` comes from the Secret (`apiKeyLoaded: true`) while `GREETING`
and `COLOR` come from the ConfigMap.
</details>

<details>
<summary>Step 4 — Frontend Deployment + Service</summary>

`solution/03-frontend.yaml`. The frontend's readiness probe only passes when the
backend is reachable, so it naturally waits for the backend.

```bash
kubectl apply -f solution/03-frontend.yaml
kubectl rollout status deploy/frontend -n shop

kubectl port-forward -n shop svc/frontend 8081:3000 &
# Repeat a few times: backendResponse.servedBy should rotate between backend pods
for i in 1 2 3 4; do curl -s localhost:8081/ | jq -c '.backendResponse.servedBy'; done
kill %1
```
The rotating `servedBy` proves the backend Service is load-balancing across its two
pods, and that frontend→backend DNS resolution works.
</details>

<details>
<summary>Step 5 — Ingress</summary>

Make sure an ingress controller is installed (Lesson 11): for kind, the
ingress-nginx manifest; for minikube, `minikube addons enable ingress`.

`solution/04-ingress.yaml` routes host `shop.local` to the frontend Service:

```bash
kubectl apply -f solution/04-ingress.yaml
kubectl get ingress -n shop

# kind (ingress-nginx listens on localhost):
curl -s -H "Host: shop.local" http://localhost/ | jq

# minikube:
echo "$(minikube ip) shop.local" | sudo tee -a /etc/hosts
curl -s http://shop.local/ | jq
```
You should get the combined frontend+backend JSON. That's the full path —
Ingress → frontend Service → frontend pod → backend Service → backend pod — working
end to end.
</details>

<details>
<summary>Step 6 — Autoscaling (HPA)</summary>

Ensure metrics-server is running (Lesson 14). Then apply `solution/05-hpa.yaml`:

```bash
kubectl apply -f solution/05-hpa.yaml
kubectl get hpa -n shop -w        # wait for TARGETS to show a % instead of <unknown>

# Generate load against the frontend and watch it scale toward maxReplicas:
kubectl run loadgen -n shop --image=busybox --restart=Never -- \
  /bin/sh -c "while true; do wget -q -O- http://frontend:3000/ >/dev/null; done"

kubectl get hpa,pods -n shop -w
# When done:
kubectl delete pod loadgen -n shop
```
HPA computes `desiredReplicas = ceil(currentReplicas × current/target)` and adjusts
the frontend Deployment between 2 and 6 replicas based on CPU.
</details>

<details>
<summary>Step 7 (stretch) — NetworkPolicy</summary>

`solution/06-networkpolicy.yaml` adds default-deny ingress plus the two allows
(frontend→backend, ingress-controller→frontend).

```bash
kubectl apply -f solution/06-networkpolicy.yaml
```
On kind's default CNI these are accepted but **not enforced** — to actually see them
block traffic, run a Calico-enabled cluster. The manifests are still correct and are
how you'd express least-privilege networking in production.
</details>

<details>
<summary>Step 8 (stretch) — Package as a Helm chart</summary>

Turn the manifests into a chart so the whole stack installs in one command:

```bash
helm create shop
# Replace the generated templates/ with the manifests above, parameterising
# replica counts, image tags, GREETING/COLOR, and BACKEND_URL into values.yaml.
# Move ConfigMap/Secret/Ingress/HPA in as templates too.

helm install shop ./shop -n shop --create-namespace
helm upgrade shop ./shop -n shop --set frontend.replicas=3
helm rollback shop 1 -n shop
helm uninstall shop -n shop
```
Per-environment overrides then become `-f values-dev.yaml` / `-f values-prod.yaml`,
exactly as in Lesson 12.
</details>

<details>
<summary>Verify the whole thing & tear down</summary>

```bash
# Acceptance checks:
kubectl get all -n shop
kubectl get hpa -n shop
curl -s -H "Host: shop.local" http://localhost/ | jq

# Tear down everything cleanly:
kubectl delete namespace shop
```
Deleting the namespace removes every object you created inside it — Deployments,
Services, ConfigMaps, Secret, Ingress, HPA, and NetworkPolicies — in one command.
</details>

---

## Where to go next

You've now deployed, configured, exposed, secured, scaled, and packaged a
multi-service Node.js application on Kubernetes. Natural next steps beyond this
course: a managed cluster on a cloud provider (EKS/GKE/AKS), GitOps with Argo CD or
Flux, a service mesh (Istio/Linkerd), and richer observability with Prometheus and
Grafana. The fundamentals you practiced here carry directly into all of them.

Congratulations on finishing the course.
