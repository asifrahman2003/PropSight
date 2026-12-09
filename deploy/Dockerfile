# File: deploy/Dockerfile
# Author: Asifur Rahman
# Purpose: The API's production image: gunicorn on localhost, behind the floodGate rate limiter on Render's public port.

# floodGate (github.com/asifrahman2003/floodGate) is a rate-limiting reverse
# proxy. It takes Render's public port, turns away callers who go too fast,
# and forwards everyone else to gunicorn on 127.0.0.1:8000. See
# deploy/start.sh for how the two run together.
#
# floodGate is built from source at a pinned version (go.sum verifies every
# dependency). To try unreleased floodGate changes, build it from a local
# checkout instead:
#   docker build -f deploy/Dockerfile --build-arg FLOODGATE_SRC=local \
#     --build-context floodgate-src=../floodGate -t propsight-api .
ARG FLOODGATE_SRC=release

FROM golang:1.27-alpine AS floodgate-release
ARG FLOODGATE_VERSION=v0.1.1
RUN CGO_ENABLED=0 GOBIN=/out go install -trimpath \
      -ldflags "-s -w -X main.version=${FLOODGATE_VERSION}" \
      github.com/asifrahman2003/floodGate/cmd/floodgate@${FLOODGATE_VERSION}

FROM golang:1.27-alpine AS floodgate-local
WORKDIR /src
COPY --from=floodgate-src . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X main.version=local" -o /out/floodgate ./cmd/floodgate

FROM floodgate-${FLOODGATE_SRC} AS floodgate

FROM python:3.14-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY --from=floodgate /out/floodgate /usr/local/bin/floodgate
COPY backend backend
COPY deploy/floodgate.yaml deploy/start.sh deploy/

# Fail the build, not the deploy, if floodGate's config is invalid.
RUN PORT=8080 PROPSIGHT_ALLOWED_ORIGINS=https://example.com floodgate -config deploy/floodgate.yaml -check

RUN useradd --system --create-home --uid 10001 propsight
USER propsight
WORKDIR /app/backend
CMD ["/bin/bash", "/app/deploy/start.sh"]
