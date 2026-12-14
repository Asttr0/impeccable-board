#!/bin/sh
# Starts WildFly. Hosts such as Render hand out the database as separate
# host/port/name values, so build the JDBC URL from them when DB_URL is unset.
if [ -z "$DB_URL" ] && [ -n "$DB_HOST" ]; then
  DB_URL="jdbc:postgresql://${DB_HOST}:${DB_PORT:-5432}/${DB_NAME:-board}"
  export DB_URL
fi
exec /opt/jboss/wildfly/bin/standalone.sh -b 0.0.0.0 "$@"
