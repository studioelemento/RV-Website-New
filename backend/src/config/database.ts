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

  // Hostinger MySQL/MariaDB often uses a different connection collation than
  // table columns (e.g. utf8mb4_general_ci vs utf8mb4_unicode_ci). String
  // filters like startsWith/contains then throw MySQL 1267 and break Admin
  // Products + Dashboard while simpler equality queries still work.
  const requested =
    url.searchParams.get("collation")?.trim() ||
    process.env.DATABASE_COLLATION?.trim() ||
    "utf8mb4_unicode_ci";
  const collation = /^[a-z0-9_]+$/i.test(requested) ? requested : "utf8mb4_unicode_ci";

  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    charset: "utf8mb4",
    collation,
    initSql: `SET NAMES utf8mb4 COLLATE ${collation}`,
    ...(url.searchParams.get("sslaccept") === "strict" && { ssl: true }),
    ...(allowPublicKeyRetrieval && { allowPublicKeyRetrieval: true }),
    connectTimeout: 5000,
    acquireTimeout: 5000,
  };
}
