import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const raiz = path.join(__dirname, '..');
const script = path.join(raiz, 'scripts', 'verificar-schema.mjs');
const ler = (p: string) => fs.readFileSync(path.join(raiz, p), 'utf8');
const codigo = ler('scripts/verificar-schema.mjs');

const rodar = (...args: string[]) =>
  execFileSync(process.execPath, [script, ...args], {
    cwd: raiz,
    encoding: 'utf8',
    stdio: 'pipe',
  });

describe('scripts/verificar-schema.mjs', () => {
  it('tem a lista dos SQL de produção e a lista numerada de migrações', () => {
    const ficheiros = codigo.match(/export const FICHEIROS = \[([\s\S]*?)\]/)?.[1] ?? '';
    const migracoes = codigo.match(/export const MIGRACOES = \[([\s\S]*?)\]/)?.[1] ?? '';
    expect([...ficheiros.matchAll(/'([^']+\.sql)'/g)].map(x => x[1])).toEqual([
      'rls.sql',
      'live_rls.sql',
      'live_points.sql',
      'app_version_sha.sql',
      'app_version.sql',
      'crashes.sql',
      'track_shares.sql',
      'account_delete.sql',
      'photos.sql',
    ]);
    expect([...migracoes.matchAll(/'([^']+\.sql)'/g)].map(x => x[1])).toEqual([
      'schema/000001_base.sql',
      'schema/000002_photos.sql',
    ]);
  });

  it('exige sequência contínua e nomes de seis dígitos', () => {
    expect(codigo.includes('^\\d{6}_.+\\.sql$')).toBe(true);
    expect(codigo).toMatch(/n !== i \+ 1/);
    expect(codigo).toMatch(/f\.slice\(0, 6\)/);
  });

  it('aplica cada migração duas vezes e compara o catálogo com os SQL de produção', () => {
    expect(codigo).toMatch(/dump\.exec\(sql\);\s*await dump\.exec\(sql\);/);
    expect(codigo).toMatch(/assinaturaDe\(origem\)\) === \(await assinaturaDe\(dump\)\)/);
    expect(codigo).toMatch(/pg_policies/);
  });

  it('aplica o dump em ordem no PGlite e devolve verde', () => {
    const saida = rodar(
      'scripts/schema/000001_base.sql',
      'scripts/schema/000002_photos.sql',
    );
    expect(saida).toMatch(/schema versionado: \d+ verificações/);
    expect(saida).not.toMatch(/FALHA/);
  }, 30000);

  it('reprova quando a lista passada pelo workflow diverge do verificador', () => {
    expect(() => rodar('scripts/schema/000002_fantasma.sql')).toThrow();
  }, 30000);
});
