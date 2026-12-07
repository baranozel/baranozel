const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const envFile = path.join(root, ".env");
if (fs.existsSync(envFile) && typeof process.loadEnvFile === "function") process.loadEnvFile(envFile);

const api = require("../api/index");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function serveFile(req, res, file) {
  const absolute = path.resolve(file);

  fs.stat(absolute, (error, stat) => {
    if (error || !stat.isFile()) {
      res.statusCode = 404;
      res.end("Not found.");
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", TYPES[path.extname(absolute).toLowerCase()] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");

    if (req.method === "HEAD") {
      res.end();
      return;
    }

    fs.createReadStream(absolute).pipe(res);
  });
}

const PORT = Number(process.env.PORT || 3000);

const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");

  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);

    if (pathname.startsWith("/api/")) {
      return api(req, res);
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.statusCode = 405;
      res.end("Not allowed.");
      return;
    }

    if (pathname === "/" || pathname === "/index.html") {
      return serveFile(req, res, path.join(root, "public", "index.html"));
    }

    if (pathname === "/admin" || pathname === "/admin/") {
      return serveFile(req, res, path.join(root, "admin", "index.html"));
    }

    if (pathname.startsWith("/admin/")) {
      return serveFile(req, res, path.join(root, pathname));
    }

    return serveFile(req, res, path.join(root, "public", pathname));
  } catch (error) {
    console.error(error);
    res.statusCode = 500;
    res.end("Server error.");
  }
});

server.listen(PORT, () => {
  console.log(`http://localhost:${PORT}`);
  console.log("Storage: Supabase");
});
