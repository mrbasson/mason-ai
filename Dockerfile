FROM node:22-alpine AS builder

# Install build tools for better-sqlite3 and other native dependencies
RUN apk add --no-cache python3 make g++ 

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (including dev tools like typescript)
RUN npm ci

# Copy source code
COPY . .

# Build the TypeScript project
RUN npm run build

# Production image
FROM node:22-alpine

# Install build tools for production dependencies (better-sqlite3 needs them to install)
RUN apk add --no-cache python3 make g++ 

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install ONLY production dependencies
RUN npm ci --omit=dev

# Copy compiled JavaScript files from builder
COPY --from=builder /app/dist ./dist

# Create a data directory for the SQLite database
# Note: In production (e.g., Railway), you'll mount a persistent volume here
RUN mkdir -p /data

# Set environment variable to store the database in the data directory by default
ENV DATABASE_URL=/data/mason.db

# Expose port (not strictly necessary for Telegram long-polling, but good practice if adding webhooks later)
EXPOSE 3000

# Start the bot
CMD ["npm", "start"]
