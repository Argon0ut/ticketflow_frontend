# Demo deployment (SRS §9): build the static site, then serve it with nginx,
# which also proxies /api to the backend so the browser sees one origin.

FROM node:22.23.5-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27.5-alpine
# The default matches the `api` service of the backend's docker-compose.yml.
ENV API_UPSTREAM=http://api:8000
# The nginx image fills ${API_UPSTREAM} into the template when it starts.
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
