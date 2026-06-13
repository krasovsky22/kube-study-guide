# Lesson 05 — Services

**Goal:** Give your pods a stable network identity. Pods come and go with new IPs;
a **Service** provides one fixed address and load-balances across the pods behind
it. You'll learn ClusterIP, NodePort, and LoadBalancer, plus cluster DNS.

---

## The problem Services solve

Pods are mortal and each gets a fresh IP when recreated. If your frontend talked to
a backend pod by IP, that connection would break the moment the backend pod
restarted. You need a **stable address** that always points to "whatever healthy
pods currently match these labels." That's a **Service**.

A Service:

- has a **stable virtual IP** (the ClusterIP) and a **DNS name** that never change,
- uses a **label selector** to find its target pods (its *endpoints*),
- **load-balances** traffic across all matching, ready pods,
- automatically updates as pods come and go.

> Services select pods by labels — exactly the same labels your Deployment stamps
> on its pods. This is why labels matter so much.

---

## Service types

| Type | Reachable from | Use it for |
|------|----------------|------------|
| **ClusterIP** (default) | *Inside* the cluster only | Internal service-to-service traffic |
| **NodePort** | Outside, via `<NodeIP>:<port>` | Quick external access, dev/testing |
| **LoadBalancer** | Outside, via a cloud load balancer | Production external access on cloud |
| **ExternalName** | DNS alias to an external host | Pointing at an off-cluster service |

We'll use all the common ones. First make sure you have the Deployment from
Lesson 04 running with `app: node-app` labels (re-apply `deployment.yaml` if needed).

---

## ClusterIP — internal load balancing

Create `service-clusterip.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: node-app          # this becomes the DNS name inside the cluster
spec:
  type: ClusterIP         # the default; could be omitted
  selector:
    app: node-app         # send traffic to pods with this label
  ports:
    - port: 80            # the port the Service listens on
      targetPort: 3000    # the port on the pods to forward to
```

`port` is what clients call; `targetPort` is the container's port. Apply it:

```bash
kubectl apply -f service-clusterip.yaml
kubectl get service node-app
kubectl get endpoints node-app   # the pod IPs this Service routes to
```

The `endpoints` list should contain your pods' IPs. As pods change, this list
updates automatically.

### Seeing load balancing

Run a throwaway pod inside the cluster and curl the Service repeatedly:

```bash
kubectl run tester --rm -it --image=busybox:1.36 -- sh
# inside the tester pod:
wget -qO- http://node-app/        # hit it several times
# Notice "servedBy" changes between pod names — that's load balancing!
exit
```

Because the Service load-balances, consecutive requests land on different pods, and
our app's `servedBy` field (the pod hostname) reveals it.

---

## Cluster DNS — how names resolve

Kubernetes runs an internal DNS (CoreDNS). Every Service gets a name. From any pod:

- Same namespace: `http://node-app`
- Fully qualified: `http://node-app.default.svc.cluster.local`
  (pattern: `<service>.<namespace>.svc.cluster.local`)

This is how microservices find each other: the frontend just calls
`http://backend` and DNS + the Service do the rest. No IPs, no service discovery
code in your app.

---

## NodePort — basic external access

Create `service-nodeport.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: node-app-np
spec:
  type: NodePort
  selector:
    app: node-app
  ports:
    - port: 80
      targetPort: 3000
      nodePort: 30080     # optional; must be 30000–32767. Omit to auto-assign.
```

```bash
kubectl apply -f service-nodeport.yaml
kubectl get svc node-app-np
```

This opens port `30080` on **every node**. On a real multi-node cluster you'd hit
`http://<any-node-ip>:30080`. On kind/minikube there are extra steps:

```bash
# minikube gives you a URL directly:
minikube service node-app-np --url

# kind: easiest is still port-forward to the Service:
kubectl port-forward service/node-app-np 8080:80
curl http://localhost:8080
```

NodePort is fine for dev but clunky for production (high ports, one port per
service). That's what LoadBalancer and Ingress are for.

---

## LoadBalancer — production external access

```yaml
apiVersion: v1
kind: Service
metadata:
  name: node-app-lb
spec:
  type: LoadBalancer
  selector:
    app: node-app
  ports:
    - port: 80
      targetPort: 3000
```

On a cloud provider, this provisions a real external load balancer and gives you a
public IP. On a local cluster there's no cloud LB, so `EXTERNAL-IP` stays
`<pending>` unless you install a tool like **MetalLB** (minikube offers
`minikube tunnel`). For this course, know what it's *for*; you'll use ClusterIP +
Ingress (Lesson 11) for routing instead.

---

## port vs targetPort vs nodePort (don't mix these up)

- **`targetPort`** — the port your container actually listens on (3000 here).
- **`port`** — the port the Service exposes inside the cluster (clients use this).
- **`nodePort`** — (NodePort type only) the port opened on each node for outside
  access (30000–32767).

---

## Practice exercises

**Exercise 5.1** — With your `node-app` Deployment running (3+ replicas), create a
ClusterIP Service called `node-app` that forwards port 80 to the pods' port 3000.
Confirm its endpoints list contains all your pod IPs.

**Exercise 5.2** — From a temporary `busybox` pod inside the cluster, hit the
Service several times and observe the `servedBy` field changing. Write down why it
changes.

**Exercise 5.3** — From that same temporary pod, resolve the Service using its
**fully qualified domain name** (`...svc.cluster.local`) and confirm it works.

**Exercise 5.4** — Create a NodePort Service for the app on node port `30090` and
reach it from your laptop (via `minikube service` or `kubectl port-forward`).

**Exercise 5.5** — Scale the Deployment from 3 to 1 replica. Re-check the Service's
endpoints. What happened to the endpoint list, and did you have to touch the
Service at all?

---

## Solutions

<details>
<summary>Exercise 5.1</summary>

```yaml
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
kubectl apply -f service-clusterip.yaml
kubectl get endpoints node-app    # should list one IP per running pod
```
</details>

<details>
<summary>Exercise 5.2</summary>

```bash
kubectl run tester --rm -it --image=busybox:1.36 -- sh
# inside:
for i in 1 2 3 4 5 6; do wget -qO- http://node-app/; echo; done
exit
```

`servedBy` is each pod's hostname. The Service load-balances each request across
its ready endpoints, so different requests are served by different pods, and the
hostname changes accordingly.
</details>

<details>
<summary>Exercise 5.3</summary>

```bash
kubectl run tester --rm -it --image=busybox:1.36 -- sh
# inside (assuming the Service is in the default namespace):
wget -qO- http://node-app.default.svc.cluster.local/
nslookup node-app.default.svc.cluster.local
exit
```
</details>

<details>
<summary>Exercise 5.4</summary>

```yaml
apiVersion: v1
kind: Service
metadata:
  name: node-app-np
spec:
  type: NodePort
  selector:
    app: node-app
  ports:
    - port: 80
      targetPort: 3000
      nodePort: 30090
```
```bash
kubectl apply -f service-nodeport.yaml
# minikube:
minikube service node-app-np --url
# kind (or anywhere):
kubectl port-forward service/node-app-np 8080:80
curl http://localhost:8080
```
</details>

<details>
<summary>Exercise 5.5</summary>

```bash
kubectl scale deployment node-app --replicas=1
kubectl get endpoints node-app    # now just one IP
```

The endpoint list shrank to a single pod IP automatically. You did **not** touch
the Service — it tracks pods by label selector, and the endpoints controller keeps
the list in sync as pods appear and disappear. This decoupling is the whole point
of Services.
</details>

---

**Next:** [Lesson 06 — ConfigMaps & Secrets](06-configmaps-secrets.md)
