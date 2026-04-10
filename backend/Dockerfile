# Build stage
FROM node:20-alpine AS builder

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /usr/src/app

# Copy package files and install only production dependencies
COPY package*.json ./
RUN npm ci --only=production

# Copy built files and required assets
COPY --from=builder /usr/src/app/dist ./dist
COPY openapi.yaml ./
# We don't need src folder for production if it's completely compiled, but the package.json scripts points to dist/index.js anyway.

# Expose port
EXPOSE 5000

# Start server
CMD ["npm", "start"]
