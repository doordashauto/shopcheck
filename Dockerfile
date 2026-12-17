FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json server.mjs cloud.mjs ./
COPY app ./app
COPY scripts ./scripts
COPY bot ./bot
RUN node scripts/build-pages.mjs && node scripts/validate-data.mjs
CMD ["node", "cloud.mjs"]
