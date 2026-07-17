FROM node:18-alpine

# Install build dependencies for compiling sqlite3 native modules
RUN apk add --no-cache python3 make g++

# Create app directory
WORKDIR /usr/src/app

# Install app dependencies
COPY package*.json ./
RUN npm install --only=production

# Bundle app source
COPY . .

# Expose backend port
EXPOSE 5000

# Start backend server
CMD [ "npm", "start" ]
