# Lesson 06 — ConfigMaps & Secrets

**Goal:** Get configuration and credentials **out of your image** and inject them
at runtime. You'll use ConfigMaps for plain config and Secrets for sensitive
values, exposing both as environment variables and as mounted files.

---

## Why externalize config?

Baking config into your image is an anti-pattern: you'd need a new image per
environment (dev/staging/prod) and you'd risk committing secrets. The
[Twelve-Factor App](https://12factor.net) rule is **store config in the
environment**. Kubernetes gives you two objects for this:

- **ConfigMap** — non-sensitive key/value config (URLs, feature flags, greetings).
- **Secret** — sensitive values (passwords, API keys, tokens). Same idea, but
  treated more carefully by the platform.

Our Node.js app already reads `GREETING`, `COLOR`, and `API_KEY` from the
environment — so it's ready to receive injected config without code changes.

---

## ConfigMaps

### Creating one (declarative)

`configmap.yaml`:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: app-config
data:
  GREETING: "Hello from a ConfigMap"
  COLOR: "teal"
  # You can also store whole files:
  app.properties: |
    log.level=info
    feature.x=true
```

```bash
kubectl apply -f configmap.yaml
kubectl get configmap app-config
kubectl describe configmap app-config
```

You can also create one imperatively:
```bash
kubectl create configmap app-config2 --from-literal=COLOR=orange
```

### Consuming a ConfigMap as environment variables

Two styles. **Pick individual keys** with `valueFrom`:

```yaml
# inside a Deployment's container spec
env:
  - name: GREETING
    valueFrom:
      configMapKeyRef:
        name: app-config
        key: GREETING
```

Or **import every key at once** with `envFrom`:

```yaml
envFrom:
  - configMapRef:
      name: app-config
```

`envFrom` turns each key in the ConfigMap into an env var of the same name. Tidy
when you want all of them.

### Consuming a ConfigMap as mounted files

Sometimes apps want a config *file*, not env vars. Mount the ConfigMap as a volume
and each key becomes a file:

```yaml
spec:
  containers:
    - name: node-app
      image: node-app:1.0
      imagePullPolicy: IfNotPresent
      volumeMounts:
        - name: config-vol
          mountPath: /etc/appconfig    # files appear here
  volumes:
    - name: config-vol
      configMap:
        name: app-config
```

Now `/etc/appconfig/GREETING` and `/etc/appconfig/app.properties` exist inside the
container. A nice property: when you update the ConfigMap, mounted files update
automatically (after a short delay) — env vars do **not** (they're set at start).

---

## Secrets

Secrets work just like ConfigMaps but are intended for sensitive data. Values are
stored **base64-encoded** (note: base64 is *encoding, not encryption* — see the
security note below).

`secret.yaml` using `stringData` (you provide plain text, Kubernetes encodes it):

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: app-secret
type: Opaque              # generic secret
stringData:
  API_KEY: "super-secret-key-123"
```

```bash
kubectl apply -f secret.yaml
kubectl get secret app-secret
kubectl get secret app-secret -o jsonpath='{.data.API_KEY}' | base64 -d; echo
# decodes back to: super-secret-key-123
```

Or imperatively:
```bash
kubectl create secret generic app-secret2 --from-literal=API_KEY=abc123
```

### Consuming a Secret as an env var

```yaml
env:
  - name: API_KEY
    valueFrom:
      secretKeyRef:
        name: app-secret
        key: API_KEY
```

Secrets can also be mounted as files, exactly like ConfigMaps (each key → a file),
which is often safer than env vars because env vars can leak via logs or child
processes.

> **Security reality check:** base64 is *not* security — anyone with read access to
> the Secret can decode it. Real protection comes from: RBAC (Lesson 15) limiting
> who can read Secrets, enabling **encryption at rest** for etcd, and tools like
> Sealed Secrets or external secret managers (Vault, cloud KMS). Treat Secrets as
> "slightly more protected config," not as a vault by themselves.

---

## Putting it together

A Deployment that pulls greeting/color from a ConfigMap and the API key from a
Secret — no rebuild needed to change any of them:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: node-app
spec:
  replicas: 2
  selector:
    matchLabels:
      app: node-app
  template:
    metadata:
      labels:
        app: node-app
    spec:
      containers:
        - name: node-app
          image: node-app:1.0
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000
          envFrom:
            - configMapRef:
                name: app-config        # brings in GREETING and COLOR
          env:
            - name: API_KEY
              valueFrom:
                secretKeyRef:
                  name: app-secret
                  key: API_KEY
```

```bash
kubectl apply -f configmap.yaml -f secret.yaml -f deployment.yaml
kubectl port-forward deployment/node-app 3000:3000
curl http://localhost:3000
# message reflects the ConfigMap, and "apiKeyLoaded": true (from the Secret)
```

### Config changes don't auto-restart pods

If you edit a ConfigMap/Secret consumed as **env vars**, running pods keep the old
values until they restart. Force a clean rollout:

```bash
kubectl rollout restart deployment/node-app
```

(Mounted-file config does update live, but most apps still need a restart to
re-read it.)

---

## Practice exercises

**Exercise 6.1** — Create a ConfigMap `web-config` with `GREETING="Config wins"`
and `COLOR=crimson`. Create a Deployment of `node-app:1.0` that consumes both via
`envFrom`. Verify the response reflects them.

**Exercise 6.2** — Create a Secret `web-secret` holding `API_KEY=topsecret`. Inject
it into the same Deployment as the env var `API_KEY`. Confirm the app reports
`"apiKeyLoaded": true`.

**Exercise 6.3** — Prove that base64 in a Secret isn't encryption: retrieve the
stored `API_KEY` value from the Secret object and decode it back to plain text on
the command line.

**Exercise 6.4** — Change `COLOR` in the ConfigMap to `gold` and re-apply. Without
restarting, curl the app — is the color updated? Then trigger a rollout restart and
curl again. Explain the difference.

**Exercise 6.5** — Mount `web-config` as files under `/etc/config` in the pod and
`cat` one of the resulting files from inside the container.

---

## Solutions

<details>
<summary>Exercise 6.1</summary>

```yaml
# web-config.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: web-config
data:
  GREETING: "Config wins"
  COLOR: "crimson"
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 1
  selector:
    matchLabels: { app: web }
  template:
    metadata:
      labels: { app: web }
    spec:
      containers:
        - name: node-app
          image: node-app:1.0
          imagePullPolicy: IfNotPresent
          envFrom:
            - configMapRef: { name: web-config }
```
```bash
kubectl apply -f web-config.yaml
kubectl port-forward deployment/web 3000:3000
curl http://localhost:3000     # "Config wins", color "crimson"
```
(The `---` separates two YAML documents in one file.)
</details>

<details>
<summary>Exercise 6.2</summary>

```bash
kubectl create secret generic web-secret --from-literal=API_KEY=topsecret
```
Add to the container spec and re-apply:
```yaml
          env:
            - name: API_KEY
              valueFrom:
                secretKeyRef:
                  name: web-secret
                  key: API_KEY
```
```bash
kubectl rollout restart deployment/web
kubectl port-forward deployment/web 3000:3000
curl http://localhost:3000     # "apiKeyLoaded": true
```
</details>

<details>
<summary>Exercise 6.3</summary>

```bash
kubectl get secret web-secret -o jsonpath='{.data.API_KEY}'
# prints base64, e.g. dG9wc2VjcmV0
kubectl get secret web-secret -o jsonpath='{.data.API_KEY}' | base64 -d; echo
# prints: topsecret
```
Anyone who can read the Secret can trivially decode it — hence RBAC and
encryption-at-rest matter.
</details>

<details>
<summary>Exercise 6.4</summary>

```bash
# edit web-config.yaml COLOR: gold, then:
kubectl apply -f web-config.yaml
kubectl port-forward deployment/web 3000:3000
curl http://localhost:3000     # still crimson! env vars are fixed at pod start
kubectl rollout restart deployment/web
kubectl port-forward deployment/web 3000:3000
curl http://localhost:3000     # now gold
```
Env vars are injected once when the container starts, so they don't change in a
running pod. A restart creates new pods that read the new ConfigMap values.
</details>

<details>
<summary>Exercise 6.5</summary>

```yaml
      containers:
        - name: node-app
          image: node-app:1.0
          imagePullPolicy: IfNotPresent
          volumeMounts:
            - name: cfg
              mountPath: /etc/config
      volumes:
        - name: cfg
          configMap:
            name: web-config
```
```bash
kubectl apply -f web-config.yaml      # with the volume added to the Deployment
kubectl exec -it deploy/web -- cat /etc/config/GREETING
# prints: Config wins
```
</details>

---

**Next:** [Lesson 07 — Namespaces, Labels & Selectors](07-namespaces-labels-selectors.md)
