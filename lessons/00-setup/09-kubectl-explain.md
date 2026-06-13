# Setup · Part 9 of 10 — Built-in Docs with `kubectl explain`

**Goal:** Learn to look up any field of any Kubernetes resource straight from the
command line, so you can write YAML without guessing or constantly searching the
web.

---

## The problem `explain` solves

Kubernetes manifests have a lot of fields, nested deeply. Instead of memorizing
them, ask the cluster itself. **`kubectl explain`** prints the schema and
documentation for any resource and any field path.

```bash
# What fields exist on a Pod?
kubectl explain pod

# Drill into the spec:
kubectl explain pod.spec

# Keep going — the containers array:
kubectl explain pod.spec.containers

# A specific field:
kubectl explain pod.spec.containers.resources
```

Each call shows the field's type, whether it's required, and a description. This is
your **offline reference** for every resource you'll meet in the course.

---

## Recursive view

To see the whole tree at once:

```bash
kubectl explain pod.spec --recursive
```

That dumps every nested field name (without descriptions) — great for getting the
overall shape of a resource before you write its YAML.

---

## Discovering resource types

```bash
kubectl api-resources       # every resource type, its short name and API group
```

This lists things like `pods` (short name `po`), `services` (`svc`),
`deployments` (`deploy`) — the short names you can use in commands to save typing.

---

## Practice exercises

**Exercise 9.1** — Use kubectl's built-in docs to find out what fields exist under a
Pod's `spec`.

**Exercise 9.2** — Find the short name for `services` and list services using it.

---

## Solutions

<details>
<summary>Exercise 9.1</summary>

```bash
kubectl explain pod.spec
# Drill deeper as needed:
kubectl explain pod.spec.containers
```

`kubectl explain` beats guessing YAML field names — use it constantly throughout
the course.
</details>

<details>
<summary>Exercise 9.2</summary>

```bash
kubectl api-resources | grep -i services
# services  svc  v1  true  Service

kubectl get svc          # uses the short name; same as: kubectl get services
```
</details>

---

**Next:** [Setup · Part 10 — Shell Into a Pod & Cleanup Habits](10-exec-into-pods.md)
