# Setup · Part 2 of 10 — Install Docker

**Goal:** Get a working container engine on your machine and prove it can run a
container. Everything else — kind, minikube, and the images you'll build — sits on
top of Docker.

---

## Install

- **macOS / Windows:** install **Docker Desktop** from docker.com.
- **Linux:** install **Docker Engine** from docker.com (or your distro's package
  manager). On Linux, add your user to the `docker` group so you don't need `sudo`
  for every command.

> On Linux, after `sudo usermod -aG docker $USER` you must log out and back in
> (or run `newgrp docker`) for the group change to take effect.

---

## Verify

```bash
docker --version
docker run hello-world   # downloads a tiny image and prints a success message
```

If `hello-world` prints its confirmation message, Docker is working. If you get a
permission error on Linux, revisit the `docker` group step above. If the daemon
isn't running, start Docker Desktop (macOS/Windows) or
`sudo systemctl start docker` (Linux).

---

## Why Docker matters here

A **container** is your app plus everything it needs to run, isolated from the
host. Docker builds these from a recipe (a `Dockerfile`) and runs them. Kubernetes
orchestrates containers across machines — so before Kubernetes can run your Node.js
app, you need to be able to build and run it as a container. Lesson 01 goes deep on
this; right now you only need the engine installed.

---

## Practice exercises

**Exercise 2.1** — Run the `hello-world` container, then list the containers that
have run on your machine (including stopped ones).

**Exercise 2.2** — Pull and run `nginx` in the background, confirm it's running,
then stop and remove it.

---

## Solutions

<details>
<summary>Exercise 2.1</summary>

```bash
docker run hello-world
docker ps -a        # -a shows stopped containers too; you'll see hello-world exited
```

`docker ps` alone shows only *running* containers; `-a` (all) includes ones that
have already exited, like the short-lived `hello-world`.
</details>

<details>
<summary>Exercise 2.2</summary>

```bash
docker run -d --name web nginx     # -d = detached (runs in background)
docker ps                          # confirm "web" is running
docker stop web
docker rm web                      # remove the stopped container
```

`-d` runs the container in the background and prints its ID. `docker stop` sends a
graceful shutdown; `docker rm` deletes the stopped container record.
</details>

---

**Next:** [Setup · Part 3 — Install kubectl](03-install-kubectl.md)
