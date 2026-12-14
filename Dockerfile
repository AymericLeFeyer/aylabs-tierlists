# syntax=docker/dockerfile:1

# Compilation de l'interface (React + Vite + Vibe Design) : seul dist/ en sort.
FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY index.html vite.config.ts tsconfig.json ./
COPY src/ ./src/
COPY static/ ./static/
RUN npm run build

# Le serveur n'a aucune dépendance : node seul suffit.
FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATA_DIR=/app/data \
    TZ=Europe/Paris

COPY server.mjs ./
COPY legacy/ ./legacy/
# copie de secours de l'historique, si GitHub ne répond pas
COPY history/ ./history/
COPY --from=web /app/dist/ ./dist/

# Le classement en cours (state.json) vit dans un volume : sans ça, chaque redéploiement l'effacerait.
RUN mkdir -p /app/data && chown -R node:node /app/data
VOLUME ["/app/data"]

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.mjs"]
