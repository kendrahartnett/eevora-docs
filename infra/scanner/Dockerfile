FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends clamav-daemon clamav-freshclam tini ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /scanner
COPY app/document-quarantine.ts ./app/document-quarantine.ts
COPY scripts/synthetic-scanner.mjs ./scripts/synthetic-scanner.mjs
COPY infra/scanner/clamd.conf /etc/clamav/clamd.conf
COPY infra/scanner/freshclam.conf /etc/clamav/freshclam.conf
COPY infra/scanner/start.sh ./start.sh
RUN chmod 755 ./start.sh && mkdir -p /var/lib/clamav && chown -R clamav:clamav /var/lib/clamav
USER clamav
ENV SCANNER_BIND_HOST=0.0.0.0 PORT=10000
EXPOSE 10000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["/bin/sh", "/scanner/start.sh"]
