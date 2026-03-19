FROM node:18-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

FROM node:18-alpine

WORKDIR /app

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=build /app .

USER appuser

ENV NODE_ENV=production

EXPOSE 3001

CMD ["node", "src/index.js"]
