FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY .npmrc .npmrc
COPY client/package.json client/package.json
COPY server/package.json server/package.json
COPY shared/package.json shared/package.json
RUN npm ci

COPY . .
RUN npm run db:generate --workspace @endorfin/server

EXPOSE 3000 5173
