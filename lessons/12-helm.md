# Lesson 12 — Helm

**Goal:** Package your whole app — Deployment, Service, ConfigMap, Ingress — into a
single, reusable, parameterized unit called a **Helm chart**. Helm is "the package
manager for Kubernetes": install, upgrade, roll back, and templatize apps.

---

## Why Helm?

By now your app is several YAML files. Problems:

- Per-environment differences (replicas, image tag, hostnames) mean copy-pasting
  near-identical files for dev/staging/prod.
- Installing someone else's app (Postgres, Redis, Prometheus) means hunting down
  and tweaking dozens of manifests.
- There's no single "install this app v1.2, then upgrade to v1.3, then roll back"
  command.

**Helm** solves this with **charts**: a templated bundle of manifests plus a
`values.yaml` of parameters. You install a chart as a **release**, override values
per environment, and Helm tracks revisions so you can upgrade and roll back.

```
Chart (templates + default values)  ──helm install──►  Release (running instance)
        │                                                      │
        └── override with -f values-prod.yaml or --set         └── helm upgrade / rollback
```

---

## Install Helm

- macOS: `brew install helm`
- Linux/Windows: download from helm.sh

```bash
helm version
```

## Using existing charts (the consumer side)

Most people first use Helm to install *other people's* software:

```bash
# Add a chart repository
helm repo add bitnami https://charts.bitnami.com/bitnami
helm repo update

# Search and install
helm search repo nginx
helm install my-nginx bitnami/nginx

# Manage releases
helm list
helm status my-nginx
helm uninstall my-nginx
```

That's the whole appeal: one command to deploy a complex app, with sane,
overridable defaults.

---

## Creating a chart for the Node.js app (the producer side)

Scaffold a chart:

```bash
helm create node-app-chart
```

This generates a directory:

```
node-app-chart/
├── Chart.yaml          # chart metadata (name, version, appVersion)
├── values.yaml         # default configuration values
├── templates/          # templated manifests
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── ingress.yaml
│   ├── _helpers.tpl    # reusable template snippets
│   └── ...
└── charts/             # subchart dependencies (if any)
```

The generated chart is already a working app. The magic is **templating**:
`templates/*.yaml` contain placeholders filled from `values.yaml`.

### values.yaml (the knobs)

```yaml
replicaCount: 3

image:
  repository: node-app
  tag: "1.0"
  pullPolicy: IfNotPresent

service:
  type: ClusterIP
  port: 80
  targetPort: 3000

env:
  GREETING: "Hello from Helm"
  COLOR: "indigo"

ingress:
  enabled: false
  host: myapp.local
```

### A template that consumes them

`templates/deployment.yaml` (simplified):

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}-node-app          # {{ }} = template directive
spec:
  replicas: {{ .Values.replicaCount }}        # pulled from values.yaml
  selector:
    matchLabels:
      app: {{ .Release.Name }}-node-app
  template:
    metadata:
      labels:
        app: {{ .Release.Name }}-node-app
    spec:
      containers:
        - name: node-app
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          ports:
            - containerPort: {{ .Values.service.targetPort }}
          env:
            {{- range $key, $val := .Values.env }}
            - name: {{ $key }}
              value: {{ $val | quote }}
            {{- end }}
```

Things to notice:
- `{{ .Values.x }}` reads from `values.yaml`.
- `{{ .Release.Name }}` is the release name you choose at install time.
- `{{- range ... }}` loops — here, turning the `env` map into env vars.
- `| quote` is a *pipeline function* that wraps the value in quotes.

---

## Install, override, upgrade, roll back

```bash
# Render templates locally WITHOUT installing (great for debugging):
helm template my-release ./node-app-chart

# Install as a release named "demo"
helm install demo ./node-app-chart

# Override values at install/upgrade time:
helm install demo ./node-app-chart --set replicaCount=5
helm install demo ./node-app-chart -f values-prod.yaml   # a whole override file

# See what's installed
helm list
kubectl get pods

# Upgrade (change a value, bump image, etc.)
helm upgrade demo ./node-app-chart --set image.tag=2.0
helm history demo               # revision list

# Roll back to a previous revision
helm rollback demo 1

# Remove everything the release created
helm uninstall demo
```

`--set` overrides single values inline; `-f file.yaml` overrides many at once. The
precedence is: command-line `--set` > `-f` files > chart's default `values.yaml`.

### Per-environment values pattern

The idiomatic approach: one chart, multiple value files.

```bash
helm install dev  ./node-app-chart -f values-dev.yaml
helm install prod ./node-app-chart -f values-prod.yaml -n prod
```

`values-prod.yaml` might set `replicaCount: 6`, `image.tag: "2.0"`, and
`ingress.enabled: true`. Same chart, different knobs — no copy-pasted manifests.

---

## Useful Helm commands

```bash
helm lint ./node-app-chart          # validate the chart
helm template ./node-app-chart      # render manifests to stdout
helm get values demo                # values used by a release
helm get manifest demo              # what was actually applied
helm diff upgrade ...               # (plugin) preview an upgrade's changes
```

---

## Practice exercises

**Exercise 12.1** — Scaffold a chart called `node-app-chart` with `helm create`.
Inspect the generated `values.yaml` and `templates/` to see how the default app is
wired.

**Exercise 12.2** — Edit `values.yaml` so the image is `node-app:1.0` with
`pullPolicy: IfNotPresent` and `replicaCount: 2`. Use `helm template` to render the
manifests and confirm your values appear, **without** installing.

**Exercise 12.3** — Install the chart as a release named `demo`. Confirm 2 pods
run. Then upgrade to 4 replicas with `--set` and confirm the change.

**Exercise 12.4** — Upgrade `demo` again to use a different `GREETING` value, then
view `helm history demo` and **roll back** to the previous revision. Confirm the
greeting reverted.

**Exercise 12.5** — Create a `values-prod.yaml` that sets `replicaCount: 4` and a
custom greeting, and install a second release `prod` from the same chart using
`-f values-prod.yaml`. Confirm both releases coexist with different configs.

---

## Solutions

<details>
<summary>Exercise 12.1</summary>

```bash
helm create node-app-chart
ls node-app-chart
cat node-app-chart/values.yaml
ls node-app-chart/templates
```
The default chart deploys an nginx-like app; you'll repoint it at node-app next.
</details>

<details>
<summary>Exercise 12.2</summary>

In `node-app-chart/values.yaml` set:
```yaml
replicaCount: 2
image:
  repository: node-app
  tag: "1.0"
  pullPolicy: IfNotPresent
```
```bash
helm template demo ./node-app-chart | grep -E "image:|replicas:"
```
You should see `image: "node-app:1.0"` and `replicas: 2` rendered, with nothing
applied to the cluster yet.
</details>

<details>
<summary>Exercise 12.3</summary>

```bash
helm install demo ./node-app-chart
kubectl get pods          # 2 pods
helm upgrade demo ./node-app-chart --set replicaCount=4
kubectl get pods          # 4 pods
helm list
```
</details>

<details>
<summary>Exercise 12.4</summary>

```bash
helm upgrade demo ./node-app-chart --set env.GREETING="Helm v2"
helm history demo                 # note revision numbers
helm rollback demo 2              # roll back to the revision before the change
helm history demo
```
(Adjust the revision number to the one you want. Verify by port-forwarding a pod
and curling — the greeting should match the rolled-back revision.)
</details>

<details>
<summary>Exercise 12.5</summary>

```yaml
# values-prod.yaml
replicaCount: 4
env:
  GREETING: "Production!"
```
```bash
kubectl create namespace prod
helm install prod ./node-app-chart -f values-prod.yaml -n prod
helm list -A                      # demo (default) and prod (prod ns)
kubectl get pods -n prod          # 4 pods with the prod greeting
```
One chart, two releases, different values — exactly the multi-environment pattern.
</details>

---

**Next:** [Lesson 13 — Observability](13-observability.md)
