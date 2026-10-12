FROM node:22.15.0-alpine AS build
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22.15.0-alpine
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
RUN mkdir /logs && chown node:node /logs
USER node
ENV LOG_FILE=/logs/app.log
EXPOSE 8080
CMD ["node", "dist/src/main.js"]
