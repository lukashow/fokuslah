import { generateVAPIDKeys } from 'web-push';

// Prints a fresh key pair; secrets are never written to disk by this script.
const keys = generateVAPIDKeys();
process.stdout.write(`VAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\n`);
