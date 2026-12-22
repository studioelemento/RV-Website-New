import "server-only";

export function databaseOptions() {
  const value = process.env.DATABASE_URL;
  if (!value) throw new Error("DATABASE_URL is required");

  const url = new URL(value);
  if (
    (url.protocol !== "mysql:" && url.protocol !== "mariadb:") ||
    !url.hostname ||
    !url.username ||
    url.pathname.length < 2
  ) {
    throw new Error("Invalid MySQL/MariaDB configuration");
  }

  const isLoopback = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "::1";
  const allowPublicKeyRetrieval =
    url.searchParams.get("allowPublicKeyRetrieval") === "true" ||
    (isLoopback &&
      url.searchParams.get("sslaccept") !== "strict" &&
      url.searchParams.get("allowPublicKeyRetrieval") !== "false");

  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    ...(url.searchParams.get("sslaccept") === "strict" && { ssl: true }),
    ...(allowPublicKeyRetrieval && { allowPublicKeyRetrieval: true }),
    connectTimeout: 5000,
    acquireTimeout: 5000,
  };
}
