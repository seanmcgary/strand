#!/usr/bin/env bash
# Lints the chart and renders it with the defaults, with an Ingress and without
# persistence or host networking, then checks what each render must hold.
# `helm template` parses its own output, so invalid YAML fails too.
#
# Run from anywhere: ./charts/strand/scripts/renderCheck.sh
set -euo pipefail

CHART="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fail() { echo "renderCheck: $*" >&2; exit 1; }
has() { grep -qE -- "$2" "$WORK/$1.yaml" || fail "$1: expected /$2/ ($3)"; }
lacks() { ! grep -qE -- "$2" "$WORK/$1.yaml" || fail "$1: did not expect /$2/ ($3)"; }

TAG=(--set image.tag=0123456789abcdef0123456789abcdef01234567)

helm lint "$CHART" "${TAG[@]}"

helm template strand "$CHART" "${TAG[@]}" > "$WORK/default.yaml"
has default 'image: "?ghcr.io/seanmcgary/strand:0123456789abcdef0123456789abcdef01234567' "the image is the given SHA"
has default 'hostNetwork: true' "mDNS discovery needs the host network"
has default 'dnsPolicy: Default' "hostNetwork uses the node's resolver"
has default 'type: Recreate' "one process per database"
has default 'kind: PersistentVolumeClaim' "the database is kept on a volume"
has default 'helm.sh/resource-policy: keep' "uninstall keeps the database"
has default 'readOnlyRootFilesystem: true' "the root filesystem is read-only"
lacks default 'kind: Ingress' "no Ingress unless enabled"
lacks default 'ALLOWED_HOSTS' "no ALLOWED_HOSTS without hosts"

helm template strand "$CHART" "${TAG[@]}" \
  --set ingress.enabled=true \
  --set ingress.className=nginx \
  --set 'ingress.hosts[0]=strand.example.com' \
  --set 'ingress.tls[0].secretName=strand-tls' \
  --set 'ingress.tls[0].hosts[0]=strand.example.com' \
  --set 'extraAllowedHosts[0]=strand.lan' > "$WORK/ingress.yaml"
has ingress 'kind: Ingress' "the Ingress is rendered"
has ingress 'host: "strand.example.com"' "the rule names the host"
has ingress 'secretName: strand-tls' "TLS is passed through"
has ingress 'value: "strand.example.com,strand.lan"' "ALLOWED_HOSTS lists the ingress hosts, then the extra hosts"

helm template strand "$CHART" "${TAG[@]}" --set hostNetwork=false --set persistence.enabled=false > "$WORK/plain.yaml"
has plain 'hostNetwork: false' "hostNetwork can be turned off"
lacks plain 'dnsPolicy' "the cluster resolver without hostNetwork"
lacks plain 'kind: PersistentVolumeClaim' "no claim without persistence"
has plain 'emptyDir: \{\}' "an emptyDir holds the database without persistence"

if helm template strand "$CHART" > /dev/null 2>&1; then
  fail "a render without image.tag must fail"
fi
if helm template strand "$CHART" "${TAG[@]}" --set ingress.enabled=true > /dev/null 2>&1; then
  fail "an enabled Ingress without hosts must fail"
fi

echo "renderCheck: chart OK"
