import type { Waypoint } from '../services/waypointsService';

/**
 * Grupos, busca e ações em massa para waypoints (ideia #131).
 *
 * Tudo aqui é puro: recebe a lista e devolve a lista. A persistência fica no
 * `waypointsService` e a interface no `WaypointModal` — assim a busca pode ser
 * testada sem aparelho, sem armazenamento e sem rede.
 *
 * Um grupo é um nome curto escolhido pela pessoa ("Casa", "Trabalho",
 * "Trilhas"). Não há tabela de grupos: os grupos existem enquanto algum ponto
 * os usa — renomear é mover, e o último ponto que sai de um grupo o apaga.
 */

/** Teto do nome de um grupo: chip na tela e comparação estável. */
export const GROUP_MAX_LEN = 40;

/**
 * Filtro "sem grupo": ponto com `group` ausente, `null` ou vazio. É uma
 * string vazia de propósito para caber no mesmo tipo do filtro por nome.
 */
export const NO_GROUP = '';

/**
 * Normaliza o nome de um grupo: espaços colapsados, sem pontas, com teto.
 * Vazio (ou que não seja texto) vira `null` — "sem grupo" é a ausência.
 */
export const normalizeGroupName = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) return null;
  if (collapsed.length <= GROUP_MAX_LEN) return collapsed;
  return collapsed.slice(0, GROUP_MAX_LEN).replace(/\s+$/, '');
};

/** Minúsculas sem acentos: "Café" e "cafe" são a mesma busca. */
const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** O nome bate com a busca? Busca vazia bate com tudo. */
export const searchMatches = (name: string, query: string): boolean => {
  const q = fold(query.trim());
  if (q.length === 0) return true;
  return fold(name).includes(q);
};

/**
 * Os grupos que existem agora: nomes únicos já normalizados, em ordem
 * alfabética. Grupo não é entidade separada — é o que os pontos usam.
 *
 * "trabalho" e "Trabalho" são o mesmo grupo: a dedupe ignora caixa (fica a
 * primeira grafia vista, que é a que os chips mostram), mas a busca por nome
 * e o filtro comparam sem acento e sem caixa.
 */
export const listWaypointGroups = (waypoints: Waypoint[]): string[] => {
  const porChave = new Map<string, string>();
  for (const wp of waypoints) {
    const group = normalizeGroupName(wp.group);
    if (group === null) continue;
    const chave = fold(group);
    if (!porChave.has(chave)) porChave.set(chave, group);
  }
  return [...porChave.values()].sort((a, b) => a.localeCompare(b, 'pt'));
};

/**
 * Filtro de grupo: `null` = todos; `NO_GROUP` (`''`) = sem grupo; qualquer
 * outro texto = os pontos daquele grupo (comparado já normalizado).
 */
export type GroupFilter = string | null;

/** Busca por nome + filtro de grupo, na ordem da lista guardada. */
export const filterWaypoints = (
  waypoints: Waypoint[],
  query: string,
  groupFilter: GroupFilter = null,
): Waypoint[] =>
  waypoints.filter(wp => {
    if (!searchMatches(wp.name, query)) return false;
    if (groupFilter === null) return true;
    const group = normalizeGroupName(wp.group);
    if (groupFilter === NO_GROUP) return group === null;
    const alvo = normalizeGroupName(groupFilter);
    if (alvo === null) return true;
    return group !== null && fold(group) === fold(alvo);
  });