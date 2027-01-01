FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
USER node
EXPOSE 9000
# Node gets the stop signal itself, so that running jobs can finish.
CMD ["node", "--import", "tsx", "src/main.ts"]
