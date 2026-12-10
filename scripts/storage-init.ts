import { ensureBucket } from "@apollo/infra";
import { env } from "@apollo/config";

ensureBucket().then(
  () => console.log(`Bucket "${env().S3_BUCKET}" ready at ${env().S3_ENDPOINT}`),
  (err) => {
    console.error("Could not reach object storage:", err.message);
    process.exit(1);
  },
);
