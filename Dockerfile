# App CBLP: imagem única com o PWA de produção + API.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# (opcional) certificado extra para redes corporativas com proxy: --secret id=ca,src=arquivo.crt
RUN --mount=type=secret,id=ca,required=false NODE_EXTRA_CA_CERTS=/run/secrets/ca npm ci && test -x node_modules/.bin/tsc
COPY . .
RUN npm run build:app && npm run build:server

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=8787 STATIC_DIR=/app/dist UPLOAD_DIR=/data/uploads
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=ca,required=false NODE_EXTRA_CA_CERTS=/run/secrets/ca npm ci --omit=dev && test -d node_modules/hono && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/server-dist ./server-dist
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server-dist/index.mjs"]
