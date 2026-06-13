# Lesson 09 — StatefulSets, DaemonSets, Jobs & CronJobs

**Goal:** Learn the workload controllers beyond Deployments, and when to reach for
each. Deployments are for stateless apps; these cover stateful apps, per-node
agents, and run-to-completion tasks.

---

## The workload controller map

| Controller | Runs | Use for |
|------------|------|---------|
| **Deployment** | N identical, interchangeable pods | Stateless apps (web/API) |
| **StatefulSet** | N pods with **stable identity + storage** | Databases, queues, clustered apps |
| **DaemonSet** | **One pod per node** | Node agents: logs, metrics, networking |
| **Job** | Pods that **run once to completion** | Batch tasks, migrations |
| **CronJob** | Jobs **on a schedule** | Backups, reports, periodic cleanup |

You already know Deployments. Here are the other four.

---

## StatefulSets

A Deployment's pods are cattle: identical and interchangeable, random names, any
one can be replaced by any other. Some software can't live like that. A database
cluster needs each member to have a **stable name**, **stable network identity**,
and **its own persistent storage** that follows it across restarts. That's a
**StatefulSet**.

What a StatefulSet guarantees:

- **Stable, ordinal pod names**: `db-0`, `db-1`, `db-2` (not random hashes).
- **Stable DNS** per pod via a *headless Service*: `db-0.db`, `db-1.db`, …
- **Stable storage**: each pod gets its **own** PVC (via `volumeClaimTemplates`)
  that is re-attached to the same ordinal across restarts.
- **Ordered** creation/scaling/deletion (0, then 1, then 2, …).

```yaml
apiVersion: v1
kind: Service
metadata:
  name: db                 # headless Service gives each pod a DNS name
spec:
  clusterIP: None          # "None" = headless (no load-balancing VIP)
  selector:
    app: db
  ports:
    - port: 5432
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: db
spec:
  serviceName: db          # must reference the headless Service above
  replicas: 3
  selector:
    matchLabels:
      app: db
  template:
    metadata:
      labels:
        app: db
    spec:
      containers:
        - name: db
          image: busybox:1.36           # stand-in; a real one would be e.g. postgres
          command: ["sh", "-c", "echo $(hostname) booting; sleep 3600"]
          volumeMounts:
            - name: data
              mountPath: /var/lib/data
  volumeClaimTemplates:                 # each pod gets its OWN PVC
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOnce"]
        resources:
          requests:
            storage: 1Gi
```

```bash
kubectl apply -f statefulset.yaml
kubectl get pods -w           # watch db-0, then db-1, then db-2 appear in order
kubectl get pvc               # one PVC per pod: data-db-0, data-db-1, data-db-2
```

Delete `db-1` and it comes back **as `db-1`** with the **same PVC** — identity and
data preserved. That's the whole point.

> In production you usually don't hand-write StatefulSets for databases — you use a
> Helm chart or Operator. But understanding the primitive makes those tools make
> sense. And the best practice remains: keep state out of your cluster when a
> managed database will do.

---

## DaemonSets

A **DaemonSet** runs exactly **one copy of a pod on every node** (or every node
matching a selector). When a new node joins the cluster, the DaemonSet
automatically schedules its pod there. This is the pattern for node-level agents:
log collectors (Fluentd), metrics agents (node-exporter), storage daemons, and
networking plugins (kube-proxy itself runs as a DaemonSet).

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: node-logger
spec:
  selector:
    matchLabels:
      app: node-logger
  template:
    metadata:
      labels:
        app: node-logger
    spec:
      containers:
        - name: logger
          image: busybox:1.36
          command: ["sh", "-c", "while true; do echo logging on $(hostname); sleep 30; done"]
```

```bash
kubectl apply -f daemonset.yaml
kubectl get daemonset
kubectl get pods -o wide -l app=node-logger   # one pod per node
```

On your single-node cluster you'll see exactly one pod. On a 10-node cluster you'd
see 10 — and a new one auto-appears whenever a node is added. You don't set a
replica count; the node count *is* the count.

---

## Jobs

A **Job** runs one or more pods **until they complete successfully**, then stops.
Unlike a Deployment (which keeps pods running forever), a Job is for finite tasks:
a database migration, a batch import, a one-off computation.

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: pi
spec:
  completions: 1            # how many successful runs we need
  backoffLimit: 4           # retries before marking the Job failed
  template:
    spec:
      restartPolicy: Never  # Jobs use Never or OnFailure (not Always)
      containers:
        - name: pi
          image: busybox:1.36
          command: ["sh", "-c", "echo computing; sleep 3; echo done"]
```

```bash
kubectl apply -f job.yaml
kubectl get jobs            # COMPLETIONS goes 0/1 -> 1/1
kubectl get pods           # the pod ends in STATUS "Completed"
kubectl logs job/pi
```

Useful knobs: `completions` (how many successes), `parallelism` (how many pods at
once), `backoffLimit` (retry budget), `activeDeadlineSeconds` (timeout).

---

## CronJobs

A **CronJob** creates a Job on a **schedule**, using standard cron syntax. Perfect
for backups, nightly reports, periodic cleanup.

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: hello-cron
spec:
  schedule: "*/1 * * * *"          # every minute (min hr dom mon dow)
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: hello
              image: busybox:1.36
              command: ["sh", "-c", "date; echo Hello from CronJob"]
```

```bash
kubectl apply -f cronjob.yaml
kubectl get cronjob
kubectl get jobs -w            # a new Job appears each minute
kubectl get pods              # completed pods accumulate (history is limited)
```

Cron format reminder: `minute hour day-of-month month day-of-week`. `*/5 * * * *`
= every 5 minutes; `0 2 * * *` = 02:00 daily; `0 0 * * 0` = midnight every Sunday.
`successfulJobsHistoryLimit` / `failedJobsHistoryLimit` control how many old jobs
are kept.

---

## Choosing the right controller (decision guide)

- Stateless app, scale freely → **Deployment**
- Needs stable identity + own persistent disk per replica → **StatefulSet**
- Must run on every node → **DaemonSet**
- Runs once and finishes → **Job**
- Runs on a schedule → **CronJob**

---

## Practice exercises

**Exercise 9.1** — Create a StatefulSet named `cache` with 3 replicas (use the
`busybox` sleep trick) and a headless Service. Confirm the pods are named
`cache-0/1/2` and that each has its own PVC.

**Exercise 9.2** — Delete `cache-1`. Confirm it returns with the **same name** and
is re-bound to the **same PVC**. Explain how this differs from deleting a
Deployment's pod.

**Exercise 9.3** — Create a DaemonSet running a busybox logger. Confirm there's one
pod per node. (On a single-node cluster, that's one pod — note what the replica
count is governed by.)

**Exercise 9.4** — Write a Job that prints the numbers 1 to 5 and then exits. Run
it, confirm it reaches `Completed`, and read its logs.

**Exercise 9.5** — Create a CronJob that runs every minute and prints the date.
Watch two Jobs get created over two minutes, then suspend the CronJob so no further
Jobs run. (Hint: there's a `suspend` field / `kubectl patch`.)

---

## Solutions

<details>
<summary>Exercise 9.1</summary>

Use the lesson's StatefulSet manifest but rename `db` → `cache`:
```bash
kubectl apply -f statefulset.yaml
kubectl get pods -l app=cache       # cache-0, cache-1, cache-2
kubectl get pvc                     # data-cache-0/1/2
```
</details>

<details>
<summary>Exercise 9.2</summary>

```bash
kubectl delete pod cache-1
kubectl get pods -w           # cache-1 is recreated, same name
kubectl get pvc               # data-cache-1 still exists and is reused
```
A Deployment replaces a deleted pod with a **brand-new** pod (new random name, new
identity, no inherent storage). A StatefulSet recreates the **same ordinal**
(`cache-1`) and re-attaches its **existing PVC**, preserving identity and data.
</details>

<details>
<summary>Exercise 9.3</summary>

```bash
kubectl apply -f daemonset.yaml
kubectl get pods -o wide -l app=node-logger
kubectl get nodes              # compare: one logger pod per node
```
The number of pods equals the number of (matching) nodes — you never set a replica
count. Add nodes and pods appear automatically.
</details>

<details>
<summary>Exercise 9.4</summary>

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: counter
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: count
          image: busybox:1.36
          command: ["sh", "-c", "for i in 1 2 3 4 5; do echo $i; done"]
```
```bash
kubectl apply -f job.yaml
kubectl get jobs               # COMPLETIONS 1/1
kubectl logs job/counter       # 1 2 3 4 5
```
</details>

<details>
<summary>Exercise 9.5</summary>

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: dateprinter
spec:
  schedule: "*/1 * * * *"
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: d
              image: busybox:1.36
              command: ["sh", "-c", "date"]
```
```bash
kubectl apply -f cronjob.yaml
kubectl get jobs -w            # a new job each minute; wait ~2 min, Ctrl+C
# Suspend it:
kubectl patch cronjob dateprinter -p '{"spec":{"suspend":true}}'
kubectl get cronjob dateprinter   # SUSPEND = True; no new jobs created
```
</details>

---

**Next:** [Lesson 10 — Health Checks & Resource Management](10-health-resources.md)
