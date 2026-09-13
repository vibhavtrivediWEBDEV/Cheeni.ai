FROM node:20-alpine

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY index.js payment-security.js plan-compat.js resume-optimizer.js ./

USER node
EXPOSE 8080
CMD ["node", "index.js"]