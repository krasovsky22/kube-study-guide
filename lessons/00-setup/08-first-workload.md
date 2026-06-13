# Setup · Part 8 of 10 — Run Your First Workload

**Goal:** Prove your cluster actually runs containers. You'll schedule a pod, reach
it over the network with port-forwarding, then clean up. Everything else in the
course is an elaboration of this one idea.

---

## Run a pod

We'll run **nginx** (a tiny, public web server) just to see a workload land on the
cluster.

```bash
# Create a pod running nginx
kubectl run my-first-pod --image=nginx

# Watch it start. -w means "watch" (live updates)
kubectl get pods -w
# Press Ctrl+C once it shows "Running"
```

`kubectl run` created a single **pod** — the smallest deployable unit in Kubernetes
(Lesson 03 goes deep). The scheduler placed it on your node, the kubelet pulled the
image and started the container.

---

## Reach it over the network

The pod is running inside the cluster. To hit it from your laptop, forward a local
port to the pod:

```bash
kubectl port-forward pod/my-first-pod 8080:80
# Now open http://localhost:8080 — you should see the nginx welcome page.
# Press Ctrl+C to stop forwarding.
```

`port-forward` maps `localhost:8080` on your machine to port `80` inside the pod.
It's a quick way to test something without setting up Services or Ingress (those
come in Lessons 05 and 11).

---

## Clean up

```bash
kubectl delete pod my-first-pod
```

You just scheduled a container onto a cluster and reached it over the network —
the core loop the whole course builds on.

---

## Practice exercises

**Exercise 8.1** — Run a pod named `web` using the `httpd` (Apache) image, confirm
it reaches `Running`, then delete it.

**Exercise 8.2** — Run an nginx pod and port-forward local port `9090` to its
container port `80`. Confirm it works in your browser, then clean up.

---

## Solutions

<details>
<summary>Exercise 8.1</summary>

```bash
kubectl run web --image=httpd
kubectl get pods -w          # wait for Running, then Ctrl+C
kubectl delete pod web
```
</details>

<details>
<summary>Exercise 8.2</summary>

```bash
kubectl run nginx --image=nginx
kubectl get pod nginx -w                 # wait for Running, then Ctrl+C
kubectl port-forward pod/nginx 9090:80   # open http://localhost:9090, then Ctrl+C
kubectl delete pod nginx
```

The first number in `9090:80` is the local port, the second is the container port.
You can pick any free local port.
</details>

---

**Next:** [Setup · Part 9 — Built-in Docs with `kubectl explain`](09-kubectl-explain.md)
