FROM node:24-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.server.json ./
COPY shared ./shared
COPY server ./server

RUN npm run build:server

ENV NODE_ENV=production
ENV APP_ENV=production
ENV PORT=7860
ENV DATABASE_PATH=/tmp/campusbite.db
ENV PAYMENT_MODE=demo
ENV NOTIFICATION_MODE=demo
ENV SWIGGY_INTEGRATION_MODE=MOCK

EXPOSE 7860

CMD ["npm", "start"]
