FROM node:22-slim

WORKDIR /app

# 先装依赖，利用镜像层缓存
COPY package*.json ./
RUN npm install --omit=dev

# 再拷业务代码
COPY . .

ENV PORT=3000
ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "server.js"]
