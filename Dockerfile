# 1. Build the canvas island (React + Excalidraw) and fonts; the pages themselves are Jakarta Faces in the WAR
FROM node:22-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# 2. Build the Jakarta EE WAR (Faces pages + the island bundled inside it)
FROM maven:3.9-eclipse-temurin-21 AS war
WORKDIR /app/backend
COPY backend/pom.xml ./
RUN mvn -B -q dependency:go-offline
COPY backend/ ./
COPY shared/ /app/shared/
COPY --from=web /app/dist /app/dist
RUN mvn -B -q package

# 3. Run on WildFly with PostgreSQL as the default datasource
FROM quay.io/wildfly/wildfly:42.0.1.Final-jdk21
ARG PGJDBC_VERSION=42.7.15
USER root
RUN curl -fsSL -o /tmp/postgresql.jar \
      https://repo.maven.apache.org/maven2/org/postgresql/postgresql/${PGJDBC_VERSION}/postgresql-${PGJDBC_VERSION}.jar \
    && chown jboss:jboss /tmp/postgresql.jar
USER jboss
COPY --chown=jboss:jboss backend/wildfly/configure-postgresql.cli /tmp/
RUN /opt/jboss/wildfly/bin/jboss-cli.sh --file=/tmp/configure-postgresql.cli -Djdbc.jar=/tmp/postgresql.jar \
    && rm -rf /opt/jboss/wildfly/standalone/configuration/standalone_xml_history \
              /opt/jboss/wildfly/standalone/log
# Keep standalone/data: its content repository holds the deployed PostgreSQL driver.
COPY --from=war --chown=jboss:jboss /app/backend/target/ROOT.war /opt/jboss/wildfly/standalone/deployments/
COPY --chown=jboss:jboss backend/wildfly/start.sh /opt/jboss/start.sh
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s CMD curl -fs http://127.0.0.1:8080/api/health || exit 1
CMD ["sh", "/opt/jboss/start.sh"]
