const crypto = require('crypto');

// Sin 0/O/1/I/L para evitar confusiones al dictar o escribir el código.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomChars(n) {
  let out = '';
  for (let i = 0; i < n; i++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return out;
}

/** Código de invitación de grupo: 8 caracteres. */
const inviteCode = () => randomChars(8);
/** Código de canje: ECO-XXXX-XXXX (criptográficamente aleatorio). */
const redemptionCode = () => `ECO-${randomChars(4)}-${randomChars(4)}`;

module.exports = { inviteCode, redemptionCode };
