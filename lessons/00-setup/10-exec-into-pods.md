# Setup · Part 10 of 10 — Shell Into a Pod & Cleanup Habits

**Goal:** Learn to open a shell *inside* a running container — one of the most
useful debugging tools you have — and pick up tidy cleanup habits. Then you're done
with setup and ready for Lesson 01.

---

## Exec into a running container

```bash
kubectl run nginx --image=nginx
kubectl get pod nginx -w        # wait until Running, then Ctrl+C

# Open an interactive shell inside the container:
kubectl exec -it nginx -- sh
# You're now inside the container:
hostname
ls /
exit
```

`kubectl exec -it <pod> -- <command>` runs a command inside a container. With `sh`
(or `bash`) plus the `-it` flags (**i**nteractive + **t**TY) you get a live shell.
You'll use this constantly to inspect a misbehaving app from the inside.

The `--` separates kubectl's own flags from the command you want to run in the
container. Everything after `--` is passed to the container.

---

## One-off commands without a shell

You don't have to open a full shell for a single command:

```bash
kubectl exec nginx -- hostname
kubectl exec nginx -- cat /etc/nginx/nginx.conf
```

---

## Cleanup habits

Local clusters are cheap to reset. Build these habits now:

```bash
kubectl delete pod nginx              # remove a single pod
kubectl get all                       # see what's still running in this namespace
```

And when you want a completely clean slate, recreate the whole cluster:

```bash
# kind:
kind delete cluster --name k8s-course && kind create cluster --name k8s-course
# minikube:
minikube delete && minikube start
```

Throwing the cluster away and starting fresh is a perfectly normal move whenever
things get into a confusing state.

---

## Practice exercises

**Exercise 10.1** — Run an nginx pod, get a shell *inside* it, print its hostname,
then clean up.

**Exercise 10.2** — Without opening a shell, run a single command inside an nginx
pod to print its hostname.

---

## Solutions

<details>
<summary>Exercise 10.1</summary>

```bash
kubectl run nginx --image=nginx
kubectl get pod nginx -w        # Ctrl+C when Running

kubectl exec -it nginx -- sh
hostname
exit

kubectl delete pod nginx
```

`kubectl exec -it <pod> -- sh` is the workhorse for poking around inside a container
while it runs.
</details>

<details>
<summary>Exercise 10.2</summary>

```bash
kubectl exec nginx -- hostname
```

No `-it` and no `sh` needed for a single non-interactive command — kubectl runs it,
prints the output, and returns you to your prompt.
</details>

---

## Setup complete 🎉

You now have:

- Docker, kubectl, and a local cluster (`k8s-course`) installed and verified,
- an understanding of kubeconfig and contexts,
- and hands-on practice running pods, port-forwarding, reading built-in docs, and
  shelling into containers.

That's the entire foundation the rest of the course builds on.

---

**Next:** [Lesson 01 — Containers & Docker for Node.js](../01-containers-and-docker.md)
