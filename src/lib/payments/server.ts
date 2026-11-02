import "server-only";
import { createTossTestClient } from "./toss-test-client";

// Deliberately not called by checkout until authenticated payment persistence exists.
export function getTossTestClient() {
  return createTossTestClient({
    mode: process.env.PAYMENTS_MODE,
    clientKey: process.env.TOSS_CLIENT_KEY,
    secretKey: process.env.TOSS_SECRET_KEY,
  });
}
