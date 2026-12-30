FROM node:22-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY package.json ./
RUN npm install --omit=dev && npx playwright-core install --with-deps chromium && apt-get update && apt-get install -y fonts-noto-core fonts-noto-color-emoji python3 python3-pip git curl wget nano
COPY . .
CMD ["node", "--max-old-space-size=96", "server.js"]
