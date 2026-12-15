FROM node:22-alpine AS base
WORKDIR /app
COPY package*.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/
COPY apps/api/package.json ./apps/api/
RUN npm ci --workspaces --if-present
COPY . .
RUN npm run build --workspace=packages/shared
RUN npm run db:generate --workspace=packages/db
RUN npm run build --workspace=apps/api
EXPOSE 4000
CMD ["node", "apps/api/dist/main.js"]
