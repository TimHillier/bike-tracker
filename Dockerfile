FROM node:22-alpine

RUN apk add --no-cache su-exec

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY server.js index.html entrypoint.sh ./
RUN chmod +x entrypoint.sh

# Unraid convention: files in appdata are owned by nobody:users (99:100)
ENV HOST=0.0.0.0 \
    PORT=3000 \
    DATA_DIR=/data \
    PUID=99 \
    PGID=100

VOLUME /data
EXPOSE 3000

ENTRYPOINT ["./entrypoint.sh"]
