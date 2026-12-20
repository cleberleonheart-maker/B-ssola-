import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const RAIZ = dirname(fileURLToPath(import.meta.url));
const DIRETORIO_SCHEMA = join(RAIZ, 'schema');

export const FICHEIROS = [
  'rls.sql',
  'live_rls.sql',
  'live_points.sql',
  'app_version_sha.sql',
  'app_version.sql',
  'crashes.sql',
  'track_shares.sql',
  'account_delete.sql',
  'photos.sql',
];

export const MIGRACOES = ['schema/000001_base.sql', 'schema/000002_photos.sql'];

const TABELAS = [
  'app_version',
  'live_shares',
  'live_points',
  'virgin_memory',
  'tracks',
  'notes',
  'waypoints',
  'crashes',
  'track_shares',
  'photos',
];

const FUNCOES = [
  'get_live_position(p_token text)',
  'get_live_status(p_token text)',
  'get_live_track(p_token text, p_after bigint)',
  'get_track_share(p_token text)',
  'delete_my_account()',
];

export const novaDb = async () => {
  const db = await PGlite.create();
  await db.exec(`
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
  `);
  return db;
};

const assinaturaDe = async db => {
  const tabelas = await db.query(
    `select tablename from pg_tables where schemaname = 'public' order by tablename`,
  );
  const colunas = await db.query(
    `select table_name, column_name, data_type, is_nullable, ordinal_position
       from information_schema.columns
      where table_schema = 'public'
      order by table_name, ordinal_position`,
  );
  const funcoes = await db.query(
    `select p.proname as nome,
            pg_get_function_identity_arguments(p.oid) as args,
            pg_get_function_result(p.oid) as resultado
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
      order by p.proname, args`,
  );
  const politicas = await db.query(
    `select tablename, cmd, roles::text as roles, qual, with_check
       from pg_policies
      where schemaname = 'public'
      order by tablename, cmd, policyname`,
  );
  return JSON.stringify({
    tabelas: tabelas.rows,
    colunas: colunas.rows,
    funcoes: funcoes.rows,
    politicas: politicas.rows,
  });
};

export async function verificarSchema({ dbProducao, esperadas } = {}) {
  const ok = [];
  const falhas = [];
  const propriedade = !dbProducao;
  const origem = dbProducao ?? (await novaDb());
  const dump = await novaDb();

  try {
    const noDisco = readdirSync(DIRETORIO_SCHEMA)
      .filter(f => f.endsWith('.sql'))
      .sort();
    const invalidos = noDisco.filter(f => !/^\d{6}_.+\.sql$/.test(f));
    if (invalidos.length > 0) {
      falhas.push(`migrações com nome inválido: ${invalidos.join(', ')}`);
    } else {
      ok.push('todas as migrações seguem NNNNNN_nome.sql');
    }

    const numeros = noDisco.map(f => Number(f.slice(0, 6)));
    if (numeros.some((n, i) => n !== i + 1)) {
      falhas.push(`a sequência de migrações tem buraco: ${noDisco.join(', ')}`);
    } else {
      ok.push(`sequência contínua de ${noDisco.length} migração(ões)`);
    }

    const doVerificador = MIGRACOES.map(f => f.replace(/^schema\//, ''))
      .slice()
      .sort();
    if (noDisco.join() !== doVerificador.join()) {
      falhas.push(
        `scripts/schema/ tem ${noDisco.join(', ')} e a lista MIGRACOES tem ${doVerificador.join(', ')}`,
      );
    } else {
      ok.push('a lista MIGRACOES cobre todas as migrações em disco');
    }

    if (esperadas && esperadas.length > 0) {
      const lista = esperadas.map(f => f.replace(/^(scripts\/)?schema\//, ''));
      if (lista.join() !== MIGRACOES.map(f => f.replace(/^schema\//, '')).join()) {
        falhas.push(
          `o workflow passou ${lista.join(', ')} e o verificador tem ${MIGRACOES.join(', ')}`,
        );
      } else {
        ok.push('o workflow conhece as migrações na mesma ordem');
      }
    }

    const verificadorSql = readFileSync(join(RAIZ, 'verificar-sql.mjs'), 'utf8');
    const bloco = verificadorSql.match(/const FICHEIROS = \[([\s\S]*?)\]/)?.[1] ?? '';
    if (/schema\//.test(bloco)) {
      falhas.push('uma migração entrou em FICHEIROS e seria aplicada duas vezes na nuvem');
    } else {
      ok.push('as migrações não entram na lista de SQL aplicados na nuvem');
    }

    for (const ficheiro of FICHEIROS) {
      const sql = readFileSync(join(RAIZ, ficheiro), 'utf8');
      try {
        await origem.exec(sql);
      } catch (e) {
        falhas.push(`${ficheiro} não aplica na origem: ${String(e?.message ?? e).split('\n')[0]}`);
      }
    }

    for (const ficheiro of MIGRACOES) {
      const sql = readFileSync(join(RAIZ, ficheiro), 'utf8');
      try {
        await dump.exec(sql);
        await dump.exec(sql);
        ok.push(`${ficheiro} aplica em ordem, e aplica outra vez`);
      } catch (e) {
        falhas.push(`${ficheiro} não aplica: ${String(e?.message ?? e).split('\n')[0]}`);
      }
    }

    const { rows: tabelas } = await dump.query(
      `select tablename as tabela from pg_tables where schemaname = 'public'`,
    );
    for (const tabela of TABELAS) {
      if (tabelas.some(t => t.tabela === tabela)) ok.push(`tabela ${tabela}`);
      else falhas.push(`a tabela ${tabela} não existe depois das migrações`);
    }

    const { rows: funcoes } = await dump.query(
      `select p.proname as nome,
              pg_get_function_identity_arguments(p.oid) as args
         from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'`,
    );
    const assinaturas = funcoes.map(f => `${f.nome}(${f.args})`);
    for (const assinatura of FUNCOES) {
      if (assinaturas.includes(assinatura)) ok.push(`função ${assinatura}`);
      else falhas.push(`a função ${assinatura} não existe depois das migrações`);
    }

    const { rows: colunas } = await dump.query(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'app_version'`,
    );
    if (colunas.some(c => c.column_name === 'apk_sha256')) {
      ok.push('coluna app_version.apk_sha256');
    } else {
      falhas.push('app_version.apk_sha256 não existe depois das migrações');
    }

    if ((await assinaturaDe(origem)) === (await assinaturaDe(dump))) {
      ok.push('o dump produz o mesmo catálogo que os SQL de produção, pela mesma ordem');
    } else {
      falhas.push(
        'o catálogo das migrações divergiu dos SQL de produção — algum ALTER da nuvem ficou fora do dump',
      );
    }
  } finally {
    if (propriedade) await origem.close();
    await dump.close();
  }

  return { ok, falhas };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ok, falhas } = await verificarSchema({ esperadas: process.argv.slice(2) });
  for (const linha of ok) console.log(`  ok    ${linha}`);
  for (const linha of falhas) console.log(`  FALHA ${linha}`);
  console.log();
  if (falhas.length > 0) {
    console.error(`${falhas.length} problema(s) no schema versionado.`);
    process.exit(1);
  }
  console.log(`schema versionado: ${ok.length} verificações, tudo como prometeram.`);
}
