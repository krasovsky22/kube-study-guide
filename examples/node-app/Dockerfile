# Use a small, official Node base image. "alpine" keeps the image tiny.
FROM node:20-alpine

# Create and switch to an app directory inside the image.
WORKDIR /app

# Copy package files first so Docker can cache the npm install layer.
# (Our app has no dependencies, but this is best practice.)
COPY package*.json ./
RUN npm install --omit=dev

# Copy the rest of the source.
COPY . .

# Document the port the app listens on.
EXPOSE 3000

# Run as a non-root user for better security.
USER node

# Start the server.
CMD ["node", "server.js"]
