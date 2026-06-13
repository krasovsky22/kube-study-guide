# Lesson 11 — Ingress

**Goal:** Route external HTTP(S) traffic to multiple Services through a single
entry point, using hostnames and paths. Ingress is how real apps expose
`api.example.com` and `app.example.com` without a separate LoadBalancer per service.

---

## Why Ingress?

From Lesson 05 you can expose a Service with NodePort (clunky high ports) or
LoadBalancer (one cloud LB — and bill — *per service*). Neither handles
"route `/api` to the backend and `/` to the frontend" or "host `a.example.com` vs
`b.example.com`." **Ingress** gives you a single HTTP entry point with smart
routing rules, TLS termination, and name-based virtual hosting — like nginx/HAProxy
config, but as Kubernetes objects.

Two pieces work together:

1. **Ingress resource** — the *rules* (which host/path goes to which Service). Just
   data; does nothing on its own.
2. **Ingress controller** — the *engine* that reads those rules and actually proxies
   traffic (e.g. **ingress-nginx**, Traefik, HAProxy). You must install one.

```
   Internet
      │
      ▼
 ┌─────────────────────┐
 │  Ingress Controller │  (a real proxy pod, exposed via LoadBalancer/NodePort)
 └─────────┬───────────┘
           │ reads rules from
           ▼
   ┌───────────────┐     /api  ──►  Service: backend  ──►  backend pods
   │   Ingress     │ ──►
   │   (rules)     │     /     ──►  Service: frontend ──►  frontend pods
   └───────────────┘
```

---

## Install an Ingress controller

**kind:**
```bash
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml
kubectl wait --namespace ingress-nginx \
  --for=condition=ready pod \
  --selector=app.kubernetes.io/component=controller \
  --timeout=120s
```
> For kind, create the cluster with port mappings for 80/443 so Ingress is
> reachable — see the kind ingress docs. If you didn't, you can still test with
> `kubectl port-forward` to the controller Service.

**minikube:**
```bash
minikube addons enable ingress
```

Verify:
```bash
kubectl get pods -n ingress-nginx
```

---

## A basic Ingress

Assume you have two Services in the default namespace from earlier lessons:
`node-app` (port 80) and another you'll create, `node-app-v2`. First make sure a
Service named `node-app` exists (Lesson 05). Create `ingress.yaml`:

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: app-ingress
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /
spec:
  ingressClassName: nginx          # which controller handles this Ingress
  rules:
    - host: myapp.local            # name-based virtual host
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: node-app     # send "/" to the node-app Service
                port:
                  number: 80
```

```bash
kubectl apply -f ingress.yaml
kubectl get ingress
kubectl describe ingress app-ingress
```

### Testing it locally

Ingress routes by `Host` header. Since `myapp.local` isn't real DNS, fake it:

```bash
# minikube: get the ingress IP
minikube ip                          # e.g. 192.168.49.2
# Add to /etc/hosts:  192.168.49.2  myapp.local
curl http://myapp.local/

# kind (or any): port-forward the controller and send a Host header
kubectl port-forward -n ingress-nginx service/ingress-nginx-controller 8080:80
curl -H "Host: myapp.local" http://localhost:8080/
```

---

## Path-based routing (one host, many services)

This is the common microservices layout: everything under one hostname, split by
path. Suppose you have a `frontend` Service and a `backend` Service:

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: app-ingress
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /$2
spec:
  ingressClassName: nginx
  rules:
    - host: myapp.local
      http:
        paths:
          - path: /api(/|$)(.*)        # /api/... → backend
            pathType: ImplementationSpecific
            backend:
              service:
                name: backend
                port:
                  number: 80
          - path: /()(.*)              # everything else → frontend
            pathType: ImplementationSpecific
            backend:
              service:
                name: frontend
                port:
                  number: 80
```

`pathType` matters:
- **Prefix** — matches by URL path prefix (`/api` matches `/api/x`). Most common.
- **Exact** — must match the path exactly.
- **ImplementationSpecific** — lets the controller interpret (used above for regex
  rewrites).

---

## Host-based routing (virtual hosts)

Different hostnames to different Services:

```yaml
spec:
  ingressClassName: nginx
  rules:
    - host: app.myapp.local
      http:
        paths:
          - path: /
            pathType: Prefix
            backend: { service: { name: frontend, port: { number: 80 } } }
    - host: api.myapp.local
      http:
        paths:
          - path: /
            pathType: Prefix
            backend: { service: { name: backend, port: { number: 80 } } }
```

Add both hostnames to `/etc/hosts` pointing at the ingress IP to test.

---

## TLS (HTTPS) in one breath

Ingress can terminate TLS using a Secret of type `kubernetes.io/tls`:

```yaml
spec:
  tls:
    - hosts: [myapp.local]
      secretName: myapp-tls         # a Secret holding tls.crt and tls.key
  rules:
    - host: myapp.local
      # ...rules as before
```

In production you'd automate certs with **cert-manager** + Let's Encrypt rather
than creating the Secret by hand. For this course, knowing where TLS plugs in is
enough.

---

## Practice exercises

> You'll need an Ingress controller installed (see above) and the `node-app`
> ClusterIP Service from Lesson 05.

**Exercise 11.1** — Install the Ingress controller for your cluster and confirm its
controller pod is `Running`.

**Exercise 11.2** — Create an Ingress that routes host `myapp.local` `/` to your
`node-app` Service on port 80. Test it with `curl` (using `/etc/hosts` or a `Host`
header) and confirm you get the app's JSON.

**Exercise 11.3** — Create a second Deployment+Service called `node-app-v2` (use
`node-app:1.0` but set `GREETING="I am v2"`). Add a path rule so `/v2` routes to
`node-app-v2` while `/` still routes to `node-app`. Verify both paths return
different greetings.

**Exercise 11.4** — Convert your routing to **host-based**: `v1.myapp.local` →
`node-app`, `v2.myapp.local` → `node-app-v2`. Test both hosts.

**Exercise 11.5** — Explain in writing the difference between the *Ingress resource*
and the *Ingress controller*, and what breaks if you create the resource without a
controller installed.

---

## Solutions

<details>
<summary>Exercise 11.1</summary>

```bash
# minikube:
minikube addons enable ingress
# kind:
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/kind/deploy.yaml

kubectl get pods -n ingress-nginx     # controller pod should be Running
```
</details>

<details>
<summary>Exercise 11.2</summary>

Use the lesson's basic `ingress.yaml`. Then:
```bash
kubectl apply -f ingress.yaml
# minikube:
echo "$(minikube ip) myapp.local" | sudo tee -a /etc/hosts
curl http://myapp.local/
# kind:
kubectl port-forward -n ingress-nginx service/ingress-nginx-controller 8080:80
curl -H "Host: myapp.local" http://localhost:8080/
```
You should get the node-app JSON response.
</details>

<details>
<summary>Exercise 11.3</summary>

```yaml
# v2.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: node-app-v2
spec:
  replicas: 1
  selector: { matchLabels: { app: node-app-v2 } }
  template:
    metadata: { labels: { app: node-app-v2 } }
    spec:
      containers:
        - name: node-app
          image: node-app:1.0
          imagePullPolicy: IfNotPresent
          env: [{ name: GREETING, value: "I am v2" }]
          ports: [{ containerPort: 3000 }]
---
apiVersion: v1
kind: Service
metadata: { name: node-app-v2 }
spec:
  selector: { app: node-app-v2 }
  ports: [{ port: 80, targetPort: 3000 }]
```
Ingress with two paths (use `rewrite-target: /$2` and regex paths as in the lesson):
```yaml
          - path: /v2(/|$)(.*)
            pathType: ImplementationSpecific
            backend: { service: { name: node-app-v2, port: { number: 80 } } }
          - path: /()(.*)
            pathType: ImplementationSpecific
            backend: { service: { name: node-app, port: { number: 80 } } }
```
```bash
kubectl apply -f v2.yaml -f ingress.yaml
curl -H "Host: myapp.local" http://localhost:8080/      # original greeting
curl -H "Host: myapp.local" http://localhost:8080/v2    # "I am v2"
```
</details>

<details>
<summary>Exercise 11.4</summary>

```yaml
spec:
  ingressClassName: nginx
  rules:
    - host: v1.myapp.local
      http:
        paths:
          - path: /
            pathType: Prefix
            backend: { service: { name: node-app, port: { number: 80 } } }
    - host: v2.myapp.local
      http:
        paths:
          - path: /
            pathType: Prefix
            backend: { service: { name: node-app-v2, port: { number: 80 } } }
```
```bash
curl -H "Host: v1.myapp.local" http://localhost:8080/
curl -H "Host: v2.myapp.local" http://localhost:8080/
```
</details>

<details>
<summary>Exercise 11.5</summary>

The **Ingress resource** is just declarative routing rules stored in the API — it
has no traffic-handling power itself. The **Ingress controller** is a running proxy
(e.g. ingress-nginx) that watches Ingress resources and configures itself to
actually route traffic. If you create an Ingress resource with **no controller
installed**, nothing reads the rules, so no routing happens — `curl` to your host
fails (connection refused / no response). The controller is the engine; the
resource is the config.
</details>

---

**Next:** [Lesson 12 — Helm](12-helm.md)
