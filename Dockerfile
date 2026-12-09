FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src

# Build the React app into web/dist (served by Express)
COPY web ./web
RUN npm run build:web

ENV NODE_ENV=production
EXPOSE 3000

# Apply any new migrations, then start the server
CMD ["npm", "run", "start:prod"]
