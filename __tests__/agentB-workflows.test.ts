import fs from 'fs';
import path from 'path';

const raiz = path.join(__dirname, '..');
const ler = (p: string) => fs.readFileSync(path.join(raiz, p), 'utf8');
const semBarras = (texto: string) => texto.replace(/\\"/g, '"');

const build = ler('.github/workflows/build-apk.yml');
const publicar = ler('.github/workflows/publicar-supabase.yml');
const nuvem = ler('.github/workflows/verificar-nuvem.yml');
const orfaos = ler('.github/workflows/limpar-orfaos.yml');
const paginas = ler('.github/workflows/pages.yml');
const verificadorSql = ler('scripts/verificar-sql.mjs');
const verificadorSchema = ler('scripts/verificar-schema.mjs');

describe('#111: a release não limpa um hash bom', () => {
  it('o PATCH sem digest omite apk_sha256 em vez de escrever null', () => {
    expect(semBarras(publicar)).not.toMatch(/"apk_sha256"\s*:\s*null/);
    expect(semBarras(publicar)).toMatch(/BODY="\$BODY,"apk_sha256":"\$SHA""/);
    expect(publicar).toMatch(/if \[ -n "\$SHA" \]/);
  });

  it('o ramo sem digest não acrescenta campo nenhum ao JSON', () => {
    const ramo = publicar.match(/else\s*\n\s*echo "::warning::sem digest[\s\S]*?fi/)?.[0];
    expect(ramo).toBeDefined();
    expect(semBarras(ramo ?? '')).not.toMatch(/BODY="\$BODY,"apk_sha256"/);
  });

  it('mantém o filtro que impede o rebaixamento do ponteiro', () => {
    expect(publicar.match(/version_code=lte\.\$CODE/g)?.length).toBeGreaterThanOrEqual(2);
    expect(build).toMatch(/version_code=lte\.\$CODE/);
  });

  it('mantém o título e o asset da versão publicada', () => {
    expect(build).toMatch(/ASSET="bussola-v\$\{CODE\}\.apk"/);
    expect(build).toMatch(/--title "Bussola APK \(\$NAME, cod \$CODE\)"/);
    expect(build).toMatch(/gh release edit bussola-apk[\s\S]*?--title "Bussola APK \(\$NAME, cod \$CODE\)"/);
    expect(publicar.includes('bussola-v[0-9]+')).toBe(true);
  });
});

describe('#115: builds paralelos não disputam a release', () => {
  it('o build tem concorrência por ref, sem cancelar a publicação em curso', () => {
    expect(build).toMatch(
      /concurrency:\s*\n\s*group: build-apk-\$\{\{ github\.ref \}\}\s*\n\s*cancel-in-progress: false/,
    );
    expect(build).not.toMatch(/cancel-in-progress:\s*true/);
  });

  it('o grupo usa o ref para não encadear branches diferentes da main', () => {
    const bloco = build.match(/concurrency:\s*\n[\s\S]*?\n\n/)?.[0];
    expect(bloco).toContain('github.ref');
  });

  it('não alterou a concorrência do Pages', () => {
    expect(paginas).toMatch(/group: pages/);
    expect(paginas).toMatch(/cancel-in-progress: true/);
  });
});

describe('#116: um nome canônico para a URL do Supabase', () => {
  const workflows = [
    ['build-apk.yml', build],
    ['publicar-supabase.yml', publicar],
    ['verificar-nuvem.yml', nuvem],
    ['limpar-orfaos.yml', orfaos],
  ] as const;

  it('todos usam SUPABASE_PROJECT_URL com fallback para SUPABASE_URL', () => {
    for (const [nome, texto] of workflows) {
      expect({ nome, texto: /secrets\.SUPABASE_PROJECT_URL \|\| secrets\.SUPABASE_URL/.test(texto) }).toEqual({
        nome,
        texto: true,
      });
      const linhas = texto.split('\n').filter(l => l.includes('secrets.SUPABASE_URL'));
      expect(linhas.length).toBeGreaterThan(0);
      for (const linha of linhas) {
        expect(linha).toContain('secrets.SUPABASE_PROJECT_URL || secrets.SUPABASE_URL');
      }
    }
  });

  it('a mensagem de erro do build aponta o nome canônico', () => {
    expect(build).toMatch(/defina o secret SUPABASE_PROJECT_URL/);
    expect(build).not.toMatch(/defina o secret SUPABASE_URL/);
  });

  it('o workflow da nuvem usa o fallback nos dois passos que escrevem', () => {
    expect(nuvem.match(/secrets\.SUPABASE_PROJECT_URL \|\| secrets\.SUPABASE_URL/g)?.length).toBe(2);
  });
});

describe('#117: schema versionado ligado ao verificador e ao CI', () => {
  it('o dump, o README e o verificador existem', () => {
    for (const f of [
      'scripts/schema/README.md',
      'scripts/schema/000001_base.sql',
      'scripts/verificar-schema.mjs',
    ]) {
      expect(fs.existsSync(path.join(raiz, f))).toBe(true);
    }
  });

  it('o pretest e o workflow chamam o verificador de schema', () => {
    expect(verificadorSql).toMatch(/import \{ verificarSchema \}/);
    expect(verificadorSql).toMatch(/await verificarSchema\(\{ dbProducao: db \}\)/);
    expect(nuvem).toMatch(/Confere o schema versionado/);
    expect(nuvem).toMatch(/node scripts\/verificar-schema\.mjs scripts\/schema\/000001_base\.sql/);
  });

  it('as migrações ficam fora da lista de SQL aplicados na nuvem', () => {
    const bloco = verificadorSql.match(/const FICHEIROS = \[([\s\S]*?)\]/)?.[1] ?? '';
    expect(bloco).not.toMatch(/schema\//);
    expect(verificadorSchema).toMatch(/as migrações não entram na lista de SQL aplicados na nuvem/);
  });

  it('o dump contém os oito SQL de produção', () => {
    const dump = ler('scripts/schema/000001_base.sql');
    for (const f of [
      'create table if not exists public.virgin_memory',
      'create table if not exists public.live_shares',
      'create table if not exists public.live_points',
      'add column if not exists apk_sha256 text',
      'set version_code = ',
      'create table if not exists public.crashes',
      'create table if not exists public.track_shares',
      'create or replace function public.delete_my_account()',
    ]) {
      expect(dump).toContain(f);
    }
  });
});
