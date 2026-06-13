# Setup · Part 3 of 10 — Install kubectl

**Goal:** Install the Kubernetes command-line client and set up a time-saving
alias. `kubectl` is how you issue *every* command to *every* cluster for the rest
of the course.

---

## Install

`kubectl` (pronounced "cube-control" or "cube-cuttle") talks to a cluster's API
server.

- **macOS:** `brew install kubectl`
- **Linux:** download the official binary from `dl.k8s.io` (see the Kubernetes
  docs for the current one-liner), then `chmod +x` it and move it onto your `PATH`.
- **Windows:** `choco install kubernetes-cli` or `winget install Kubernetes.kubectl`

---

## Verify

```bash
kubectl version --client
```

This prints the client version without needing a cluster yet. (Once you have a
cluster, plain `kubectl version` shows both client and server versions.)

---

## A handy alias

You'll type `kubectl` hundreds of times. Add this to your shell profile
(`~/.bashrc`, `~/.zshrc`, etc.):

```bash
alias k=kubectl
```

Open a new terminal (or `source` your profile) and `k version --client` should now
work. The course writes `kubectl` in full for clarity, but feel free to use `k`.

> Optional power-up: many people also enable shell completion
> (`kubectl completion bash|zsh`). It's not required, but it makes long resource
> names and flags much easier to type.

---

## Practice exercises

**Exercise 3.1** — Verify your kubectl client version, then set up the `k` alias and
confirm it works in a new shell.

**Exercise 3.2** — Without a cluster yet, what happens if you run
`kubectl get nodes`? Predict the result, then try it.

---

## Solutions

<details>
<summary>Exercise 3.1</summary>

```bash
kubectl version --client
echo 'alias k=kubectl' >> ~/.bashrc   # or ~/.zshrc
source ~/.bashrc                       # reload, or just open a new terminal
k version --client                     # should behave identically to kubectl
```
</details>

<details>
<summary>Exercise 3.2</summary>

```bash
kubectl get nodes
# Something like:
#   The connection to the server localhost:8080 was refused - did you specify
#   the right host or port?
```

With no cluster configured, kubectl has nothing to talk to, so the connection is
refused. That's expected — you'll create a cluster in the next part, after which
this command will list your node(s).
</details>

---

**Next:** [Setup · Part 4 — Create a Local Cluster with kind](04-create-cluster-kind.md)
