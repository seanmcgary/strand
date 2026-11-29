{{- define "strand.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/*
Resource-name prefix. A release named "strand" gives "strand", not "strand-strand".
*/}}
{{- define "strand.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- $name := include "strand.name" . -}}
{{- if contains $name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}
{{- end -}}

{{/*
Selector labels. They are in Deployment.spec.selector, which cannot change in
place: changing them means deleting the Deployment.
*/}}
{{- define "strand.selectorLabels" -}}
app.kubernetes.io/name: {{ include "strand.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "strand.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{ include "strand.selectorLabels" . }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{/*
`required` makes a missing tag a render failure, not a silent "latest".
*/}}
{{- define "strand.image" -}}
{{- $tag := required "image.tag is required: set it to the commit SHA to run" .Values.image.tag -}}
{{- printf "%s:%s" .Values.image.repository $tag -}}
{{- end -}}

{{/*
ALLOWED_HOSTS: the ingress hosts, then extraAllowedHosts.
*/}}
{{- define "strand.allowedHosts" -}}
{{- $hosts := list -}}
{{- if .Values.ingress.enabled -}}
{{- $hosts = concat $hosts .Values.ingress.hosts -}}
{{- end -}}
{{- $hosts = concat $hosts .Values.extraAllowedHosts -}}
{{- join "," (uniq $hosts) -}}
{{- end -}}

{{- define "strand.claimName" -}}
{{- .Values.persistence.existingClaim | default (printf "%s-data" (include "strand.fullname" .)) -}}
{{- end -}}
