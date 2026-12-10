// Docker-free stand-in for MinIO: an S3-compatible server backed by ./.local-s3.
// Development only. Matches the defaults in .env.example.
import S3rver from "s3rver";
import path from "node:path";

new S3rver({
  port: 9000,
  address: "127.0.0.1",
  silent: true,
  directory: path.resolve(".local-s3"),
  allowMismatchedSignatures: true,
  configureBuckets: [{ name: process.env.S3_BUCKET ?? "apollo", configs: [] }],
})
  .run()
  .then(() => console.log("Local S3 listening on http://localhost:9000"));
