import { createPrivateKey, sign as cryptoSign } from 'node:crypto';
import { buildLicenceToken } from '../src/lib/licence-verify.ts';

/**
 * Makes one FireGroom licence key.
 *
 *   LICENCE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----..." \
 *   npx tsx scripts/make-licence.ts --licensee "Calm Coat Studio" --plan studio --months 12
 *
 * The private key is the seller's signing key. Keep it out of the repository
 * and out of this project's folder. A key made this way works offline on the
 * studio's own install.
 */

function argValue(name: string): string {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return '';
  return (process.argv[index + 1] ?? '').trim();
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const privateKeyPem = (process.env.LICENCE_PRIVATE_KEY ?? '').trim();
if (!privateKeyPem) {
  fail(
    'LICENCE_PRIVATE_KEY is not set. Run the command with the seller key in front, for example:\n' +
      '  LICENCE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----..." npx tsx scripts/make-licence.ts --licensee "Studio" --plan studio --months 12',
  );
}

const licensee = argValue('licensee') || fail('Add --licensee "Studio Name".');
const plan = argValue('plan') || 'studio';
const months = Number(argValue('months') || '12');
if (!Number.isFinite(months) || months <= 0) {
  fail('--months must be a number above zero.');
}

const issued = new Date();
const expires = new Date(issued);
expires.setMonth(expires.getMonth() + Math.round(months));

let privateKey;
try {
  privateKey = createPrivateKey(privateKeyPem);
} catch {
  fail('LICENCE_PRIVATE_KEY is not a readable Ed25519 key.');
}

const token = buildLicenceToken(
  {
    v: 1,
    licensee,
    plan,
    issued: issued.toISOString().slice(0, 10),
    expires: expires.toISOString().slice(0, 10),
  },
  (data) => cryptoSign(null, data, privateKey),
);

console.log(`Licence for ${licensee} (${plan}), ${months} months, ends ${expires.toISOString().slice(0, 10)}:`);
console.log('');
console.log(token);
