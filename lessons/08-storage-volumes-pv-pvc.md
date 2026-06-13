# Lesson 08 — Storage: Volumes, PV & PVC

**Goal:** Persist data beyond the life of a pod. You'll learn the difference
between ephemeral and persistent storage, and how PersistentVolumes (PV),
PersistentVolumeClaims (PVC), and StorageClasses work together.

---

## The core problem: pods are ephemeral

A container's filesystem is **wiped when the container restarts**. A pod restart =
fresh disk. That's fine for stateless web apps (like our node-app), but a database
or upload store would lose everything. Storage in Kubernetes is about giving data a
life *independent of* any single pod.

There are three layers to understand:

1. **Volumes** — storage attached to a pod, defined inside the pod spec.
2. **PersistentVolume (PV)** — a piece of real storage in the cluster, managed at
   the cluster level, independent of any pod.
3. **PersistentVolumeClaim (PVC)** — a *request* for storage by a workload. The
   workload asks "I need 1Gi"; the cluster binds a matching PV to it.

---

## Volumes: emptyDir (ephemeral but shared)

The simplest volume is `emptyDir`: a scratch directory created when the pod starts
and deleted when the pod is removed. It survives container *restarts* within the
same pod, and it can be **shared between containers** in that pod.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: shared-data
spec:
  containers:
    - name: writer
      image: busybox:1.36
      command: ["sh", "-c", "while true; do date >> /data/log.txt; sleep 5; done"]
      volumeMounts:
        - name: shared
          mountPath: /data
    - name: reader
      image: busybox:1.36
      command: ["sh", "-c", "tail -f /data/log.txt"]
      volumeMounts:
        - name: shared
          mountPath: /data
  volumes:
    - name: shared
      emptyDir: {}
```

```bash
kubectl apply -f shared-data.yaml
kubectl logs shared-data -c reader -f     # reader sees what writer writes
```

`emptyDir` is great for caches and inter-container sharing — but it does **not**
survive pod deletion. For that, you need persistent storage.

---

## PersistentVolumes and Claims

The persistent-storage workflow separates *who provides storage* from *who uses it*:

```
   Admin / cluster                          App developer
   ───────────────                          ─────────────
   PersistentVolume (PV)   ◄── bound to ──►  PersistentVolumeClaim (PVC)
   "here is 5Gi of disk"                     "I need 1Gi of disk"
                                                     │
                                                     ▼
                                               mounted into a Pod
```

You (the app developer) write a **PVC**. The cluster finds or creates a **PV** that
satisfies it and **binds** them 1:1. Your pod then mounts the PVC — it never refers
to a PV directly.

### A PersistentVolumeClaim

`pvc.yaml`:

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: data-pvc
spec:
  accessModes:
    - ReadWriteOnce          # one node can mount it read-write
  resources:
    requests:
      storage: 1Gi           # how much you want
  # storageClassName: standard   # usually omitted to use the default class
```

```bash
kubectl apply -f pvc.yaml
kubectl get pvc                # STATUS should become "Bound"
kubectl get pv                 # the auto-created PV backing it
```

On kind/minikube a default **StorageClass** dynamically provisions a PV for you the
moment the claim is created — so `data-pvc` binds automatically. That's *dynamic
provisioning* (next section).

### Access modes

- **ReadWriteOnce (RWO)** — mounted read-write by a single node. Most common.
- **ReadOnlyMany (ROX)** — read-only by many nodes.
- **ReadWriteMany (RWX)** — read-write by many nodes (needs special storage like NFS).

### Mounting a PVC into a pod

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: pvc-user
spec:
  containers:
    - name: app
      image: busybox:1.36
      command: ["sh", "-c", "echo persisted >> /mnt/store/data.txt; sleep 3600"]
      volumeMounts:
        - name: store
          mountPath: /mnt/store
  volumes:
    - name: store
      persistentVolumeClaim:
        claimName: data-pvc
```

```bash
kubectl apply -f pvc-user.yaml
kubectl exec pvc-user -- cat /mnt/store/data.txt
# Delete and recreate the pod — the data is still there:
kubectl delete pod pvc-user
kubectl apply -f pvc-user.yaml
kubectl exec pvc-user -- cat /mnt/store/data.txt   # still shows "persisted"
```

The data outlived the pod because it lives on the PV, not in the container.

---

## StorageClasses & dynamic provisioning

A **StorageClass** describes a *type* of storage and a provisioner that creates PVs
on demand. Instead of an admin pre-creating PVs, the StorageClass makes one
automatically whenever a PVC asks for that class.

```bash
kubectl get storageclass        # your cluster's classes; one is marked (default)
```

When your PVC omits `storageClassName`, it uses the default class, and a PV is
provisioned dynamically. On cloud clusters this maps to real disks (EBS, Persistent
Disk, etc.). This is how storage works in practice — you rarely create PVs by hand.

### Reclaim policy

A PV's `persistentVolumeReclaimPolicy` decides what happens to the underlying
storage when its PVC is deleted: `Delete` (destroy the disk — common for dynamic
provisioning) or `Retain` (keep the data for manual recovery). Know which one your
default class uses before you delete a PVC in production.

---

## Stateless vs stateful — where this is heading

Our node-app is **stateless**: any replica can serve any request, nothing to
persist. Stateless apps + Deployments + Services is the easy, scalable path, and
where you should keep state out of pods whenever possible.

When you genuinely need per-pod stable storage and identity (databases, queues),
you use **StatefulSets**, which give each pod its own PVC — that's Lesson 09.

---

## Practice exercises

**Exercise 8.1** — Create a pod with two busybox containers sharing an `emptyDir`.
One writes the current date to a file every few seconds; the other tails it. Show
the reader picking up the writer's output.

**Exercise 8.2** — Create a 1Gi PVC named `mydata` using your cluster's default
StorageClass. Confirm it reaches `Bound` and inspect the PV that got created.

**Exercise 8.3** — Mount `mydata` into a pod at `/data`, write a file into it, then
**delete and recreate the pod** and confirm the file is still there. Explain why.

**Exercise 8.4** — Show your cluster's StorageClasses and identify which one is the
default. Explain what "dynamic provisioning" means in one sentence.

**Exercise 8.5** — Demonstrate that an `emptyDir` does NOT persist across pod
deletion: write a file into an emptyDir-backed pod, delete the pod, recreate it,
and show the file is gone. Contrast with Exercise 8.3.

---

## Solutions

<details>
<summary>Exercise 8.1</summary>

Use the `shared-data.yaml` from the lesson:
```bash
kubectl apply -f shared-data.yaml
kubectl logs shared-data -c reader -f
```
The reader container tails the file the writer appends to, via the shared
`emptyDir` volume mounted at `/data` in both containers.
</details>

<details>
<summary>Exercise 8.2</summary>

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: mydata
spec:
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 1Gi
```
```bash
kubectl apply -f pvc.yaml
kubectl get pvc mydata        # STATUS Bound
kubectl get pv                # the dynamically-created PV
kubectl describe pvc mydata
```
</details>

<details>
<summary>Exercise 8.3</summary>

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: writer
spec:
  containers:
    - name: app
      image: busybox:1.36
      command: ["sh", "-c", "echo hello-persistent > /data/note.txt; sleep 3600"]
      volumeMounts:
        - name: vol
          mountPath: /data
  volumes:
    - name: vol
      persistentVolumeClaim:
        claimName: mydata
```
```bash
kubectl apply -f writer.yaml
kubectl exec writer -- cat /data/note.txt    # hello-persistent
kubectl delete pod writer
kubectl apply -f writer.yaml
kubectl exec writer -- cat /data/note.txt    # still there
```
The data lives on the PV bound to the PVC, which is independent of the pod's
lifecycle, so a new pod mounting the same PVC sees the same data.
</details>

<details>
<summary>Exercise 8.4</summary>

```bash
kubectl get storageclass
# The default one has "(default)" next to its name.
```
Dynamic provisioning = the cluster automatically creates a PersistentVolume to
satisfy a PVC at claim time, instead of an admin pre-provisioning volumes by hand.
</details>

<details>
<summary>Exercise 8.5</summary>

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: ephemeral
spec:
  containers:
    - name: app
      image: busybox:1.36
      command: ["sh", "-c", "echo temp > /scratch/file.txt; sleep 3600"]
      volumeMounts:
        - name: vol
          mountPath: /scratch
  volumes:
    - name: vol
      emptyDir: {}
```
```bash
kubectl apply -f ephemeral.yaml
kubectl exec ephemeral -- cat /scratch/file.txt   # temp
kubectl delete pod ephemeral
kubectl apply -f ephemeral.yaml
kubectl exec ephemeral -- cat /scratch/file.txt   # No such file — it's gone
```
`emptyDir` is tied to the pod's lifetime, so deleting the pod destroys the data.
The PVC in 8.3 survived because its storage exists independently of the pod.
</details>

---

**Next:** [Lesson 09 — StatefulSets, DaemonSets, Jobs & CronJobs](09-statefulsets-daemonsets-jobs.md)
