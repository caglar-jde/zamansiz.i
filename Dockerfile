# Production Cloud Run container for Zamansız'ı Video Stüdyosu
FROM node:22-slim

# Install ffmpeg for MP4 transcoding, audio clipping, and whisper DSP
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .

# Build Vite + PWA static bundle into /app/dist
RUN npm run build

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["npm", "start"]
