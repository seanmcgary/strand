# strand Helm chart

Runs [Strand for WLED](https://github.com/seanmcgary/strand) on Kubernetes: one Deployment (one replica), a Service, an optional Ingress, and a PersistentVolumeClaim for the SQLite database.

## Before you install

- **Strand has no login.** Anyone who can reach it can control the lights and change the controllers' settings, Wi-Fi included. Serve it on your LAN only, or put an access policy (for example Cloudflare Access) in front of a public host name.
- **Discovery needs the host network.** mDNS does not leave a pod network, so `hostNetwork` is `true` by default. The server then listens on the node at `port` (default `3000`), so pick a port nothing else on the node uses. The node must be on the controllers' LAN, or on a network that an mDNS reflector joins to it. With `hostNetwork: false`, Strand still works, but controllers must be added by address.
- **One process per database.** The chart always runs one replica, with the `Recreate` strategy. The claim has `helm.sh/resource-policy: keep`, so `helm uninstall` keeps the database.

## Images

`ghcr.io/seanmcgary/strand:<commit sha>`, for `linux/amd64` and `linux/arm64`, built by `.github/workflows/ci.yaml` for each commit on `master`. There is no moving tag, so `image.tag` is required.

## Install

Pin one commit and use it for both the chart and the image:

```sh
SHA=<a commit on master>
git clone https://github.com/seanmcgary/strand && git -C strand checkout "$SHA"
helm upgrade --install strand ./strand/charts/strand \
  --namespace strand --create-namespace \
  --set image.tag="$SHA" \
  -f values.yaml \
  --wait --atomic
```

A `values.yaml` for an ingress-nginx controller with cert-manager:

```yaml
port: 41300            # a free port on the node (hostNetwork)

ingress:
  enabled: true
  className: nginx
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
  hosts:
    - strand.example.com
  tls:
    - secretName: strand-tls
      hosts:
        - strand.example.com
```

Each ingress host is added to the server's `ALLOWED_HOSTS`. The proxy in front must pass the original `Host` header (ingress-nginx does), or every write fails the server's same-origin check.

## Values

| Key | Default | Meaning |
|---|---|---|
| `image.repository` | `ghcr.io/seanmcgary/strand` | |
| `image.tag` | `""` (required) | The commit SHA to run. |
| `hostNetwork` | `true` | Share the node's network, for mDNS discovery. Also sets `dnsPolicy: Default`. |
| `port` | `3000` | The server's port. With `hostNetwork`, a port on the node. |
| `service.type`, `service.port` | `ClusterIP`, `80` | |
| `ingress.enabled`, `className`, `annotations`, `hosts`, `tls` | off | `hosts` is a list of host names. |
| `extraAllowedHosts` | `[]` | More host names the server accepts for `/api`, for a proxy that isn't this Ingress. `"*"` turns the check off. |
| `persistence.enabled`, `existingClaim`, `storageClass`, `accessModes`, `size` | on, `""`, `""`, `[ReadWriteOnce]`, `1Gi` | With `enabled: false` the database is in an `emptyDir` and is lost with the pod. |
| `env` | `{}` | More environment variables, for example `DEVICE_TIMEOUT_MS` or `DISCOVERY_WINDOW_MS`. |
| `resources` | 25m / 96Mi requested, 384Mi limit | |
| `probes.*` | `GET /` | |
| `podSecurityContext`, `securityContext` | uid 1000, non-root, read-only root filesystem, no capabilities | `/data` and `/tmp` are the only writable paths. |
| `nodeSelector`, `tolerations`, `affinity`, `podAnnotations`, `podLabels`, `imagePullSecrets` | empty | |

## Checks

`./charts/strand/scripts/renderCheck.sh` lints the chart and renders it in three configurations. CI runs it.
