/**
 * Importa un archivo .sql a la base indicada en DATABASE_URL (conexión normal, con escritura y TLS).
 * Útil cuando el editor web del hosting es de solo lectura.
 *
 * Uso (PowerShell, desde la carpeta del proyecto):
 *   $env:DATABASE_URL='mysql://usuario:contraseña@host:3306/base?ssl-mode=REQUIRED'
 *   node scripts/importar-sql.js database/ecopuntos_nube.sql
 *   Remove-Item Env:DATABASE_URL        # (opcional) borra la variable al terminar
 * Para solo comprobar el archivo sin conectarse:  node scripts/importar-sql.js database/ecopuntos_nube.sql --dry-run
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const file = process.argv[2];
const dryRun = process.argv.includes('--dry-run');
if (!file) { console.error('Indica el archivo SQL. Ej.: node scripts/importar-sql.js database/ecopuntos_nube.sql'); process.exit(1); }

// Divide el archivo en sentencias: quita comentarios de línea y separa por ";" al final de línea.
function splitStatements(sql) {
  const clean = sql.split(/\r?\n/).filter((l) => !l.trim().startsWith('--')).join('\n');
  return clean.split(/;\s*(?:\r?\n|$)/).map((s) => s.trim()).filter(Boolean);
}

(async () => {
  const statements = splitStatements(fs.readFileSync(path.resolve(file), 'utf8'));
  console.log(`Archivo leído: ${statements.length} sentencias.`);
  if (dryRun) { statements.forEach((s, i) => console.log(`  ${i + 1}. ${s.split('\n')[0].slice(0, 70)}`)); return; }

  if (!process.env.DATABASE_URL) { console.error('Falta DATABASE_URL (ver instrucciones al inicio de este archivo).'); process.exit(1); }
  const mysql = require('mysql2/promise');
  const u = new URL(process.env.DATABASE_URL);
  const conn = await mysql.createConnection({
    host: u.hostname, port: Number(u.port) || 3306,
    user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, '')),
    ssl: { minVersion: 'TLSv1.2' }, connectTimeout: 30000, charset: 'utf8mb4',
  });
  console.log(`Conectado a ${u.hostname} / base "${decodeURIComponent(u.pathname.slice(1))}".`);
  try { await conn.query('SET SESSION TRANSACTION READ WRITE'); } catch (e) { /* si no se puede, se intentará igual */ }

  for (let i = 0; i < statements.length; i++) {
    const label = statements[i].split('\n')[0].slice(0, 60);
    try { await conn.query(statements[i]); console.log(`  OK  ${i + 1}/${statements.length}  ${label}`); }
    catch (err) {
      console.error(`\n  ERROR en la sentencia ${i + 1}: ${label}\n  ${err.code || ''} ${err.message}\n`);
      await conn.end(); process.exit(1);
    }
  }
  const [rows] = await conn.query('SHOW TABLES');
  console.log(`\nTablas en la base (${rows.length}):`, rows.map((r) => Object.values(r)[0]).join(', '));
  await conn.end();
  console.log('Importación terminada.');
})().catch((e) => { console.error('No se pudo importar:', e.code || '', e.message); process.exit(1); });
