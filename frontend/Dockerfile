# Multi-stage non-root frontend image
FROM node:20-alpine AS assets
WORKDIR /src
COPY index.html styles.css app.js ./

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runner
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=assets /src /usr/share/nginx/html
EXPOSE 8080
