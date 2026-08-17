FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
RUN npm install
COPY packages/contracts packages/contracts
COPY apps/api apps/api
RUN npm run build -w @field-ops/api
CMD ["sh","-c","npm run db:migrate -w @field-ops/api && npm run db:seed -w @field-ops/api && npm start -w @field-ops/api"]
