FROM node:22-alpine AS build

WORKDIR /app

RUN apk add --no-cache openssl python3 make g++

COPY package.json package-lock.json ./
COPY .npmrc .npmrc
COPY client/package.json client/package.json
COPY server/package.json server/package.json
COPY server/prisma server/prisma
COPY shared/package.json shared/package.json
RUN npm ci --include=dev

COPY . .
RUN npm run db:generate --workspace @endorfin/server
RUN npm run build --workspace @endorfin/server
RUN ./node_modules/.bin/tsc --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --skipLibCheck --rootDir shared/src --outDir shared/dist $(find shared/src -name '*.ts' -print)
RUN npm prune --omit=dev

FROM node:22-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV NODE_EXTRA_CA_CERTS=/app/server/certs/supabase-ca.crt

RUN apk add --no-cache openssl libstdc++

COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/server/package.json ./server/package.json
COPY --from=build --chown=node:node /app/server/node_modules ./server/node_modules
COPY --from=build --chown=node:node /app/server/dist ./server/dist
COPY --from=build --chown=node:node /app/server/prisma ./server/prisma
COPY --from=build --chown=node:node /app/server/certs/supabase-ca.crt ./server/certs/supabase-ca.crt
COPY --from=build --chown=node:node /app/shared/package.json ./shared/package.json
COPY --from=build --chown=node:node /app/shared/dist ./shared/dist

RUN node -e "const fs=require('node:fs');const file='shared/package.json';const pkg=JSON.parse(fs.readFileSync(file,'utf8'));pkg.exports=Object.fromEntries(Object.entries(pkg.exports).map(([key,value])=>[key,value.replace('./src/','./dist/').replace('.ts','.js')]));fs.writeFileSync(file,JSON.stringify(pkg));"

USER node

EXPOSE 3000

CMD ["node", "--experimental-strip-types", "server/dist/src/server.js"]
