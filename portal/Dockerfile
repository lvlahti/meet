FROM node:24-alpine
WORKDIR /app
COPY meet.svg meet-brand.js meet-icon.b64 meet-manifest.json ./
COPY settings.js server.mjs content.mjs portal.html index.html options.js Vazirmatn.woff2 OFL.txt ./
RUN mkdir /data && chown node:node /data
USER node
ENV DB=/data/meet.sqlite BIND=0.0.0.0
CMD ["node","server.mjs"]
