import {
  GROUP_MAX_LEN,
  NO_GROUP,
  filterWaypoints,
  listWaypointGroups,
  normalizeGroupName,
  searchMatches,
} from '../src/utils/waypointGroups';
import type { Waypoint } from '../src/services/waypointsService';

/**
 * Grupos, busca e ações em massa (ideia #131) — a camada pura.
 *
 * O contrato: normalização previsível (espaços, teto, vazio = sem grupo),
 * busca que ignora acento e caixa, grupos deduplicados sem ignorar caixa e
 * filtros combináveis na ordem da lista guardada.
 */

const ponto = (id: string, name: string, group?: string | null): Waypoint => ({
  id,
  name,
  latitude: -23.5,
  longitude: -46.6,
  altitude: null,
  createdAt: 1,
  group,
});

describe('normalizeGroupName', () => {
  it('apara pontas e colapsa espaços', () => {
    expect(normalizeGroupName('  Casa  ')).toBe('Casa');
    expect(normalizeGroupName('Trilhas   2027')).toBe('Trilhas 2027');
  });

  it('respeita o teto sem deixar espaço na ponta', () => {
    expect(normalizeGroupName('a'.repeat(GROUP_MAX_LEN + 5))).toBe(
      'a'.repeat(GROUP_MAX_LEN),
    );
    const longo = 'a'.repeat(39) + ' ' + 'b'.repeat(10);
    expect(normalizeGroupName(longo)).toBe('a'.repeat(39));
  });

  it('vazio — ou que não seja texto — é "sem grupo"', () => {
    expect(normalizeGroupName('')).toBeNull();
    expect(normalizeGroupName('   ')).toBeNull();
    expect(normalizeGroupName(null)).toBeNull();
    expect(normalizeGroupName(undefined)).toBeNull();
    expect(normalizeGroupName(42)).toBeNull();
  });
});

describe('searchMatches', () => {
  it('busca vazia bate com tudo', () => {
    expect(searchMatches('Casa', '')).toBe(true);
    expect(searchMatches('Casa', '   ')).toBe(true);
  });

  it('ignora caixa e acentos nos dois lados', () => {
    expect(searchMatches('Café do Zé', 'cafe')).toBe(true);
    expect(searchMatches('CAFE', 'café')).toBe(true);
  });

  it('casa por trecho do meio do nome', () => {
    expect(searchMatches('Trilha da Cachoeira', 'cach')).toBe(true);
    expect(searchMatches('Casa', 'xyz')).toBe(false);
  });
});

describe('listWaypointGroups', () => {
  it('devolve nomes únicos, normalizados e em ordem alfabética', () => {
    const lista = [
      ponto('1', 'A', 'trabalho'),
      ponto('2', 'B', ' casa '),
      ponto('3', 'C', null),
      ponto('4', 'D'),
    ];
    expect(listWaypointGroups(lista)).toEqual(['casa', 'trabalho']);
  });

  it('caixa não cria grupo duplicado (fica a primeira grafia)', () => {
    const lista = [ponto('1', 'A', 'trabalho'), ponto('2', 'B', 'Trabalho')];
    expect(listWaypointGroups(lista)).toEqual(['trabalho']);
  });

  it('sem grupo nenhum, a lista é vazia', () => {
    expect(listWaypointGroups([])).toEqual([]);
    expect(listWaypointGroups([ponto('1', 'A')])).toEqual([]);
  });
});

describe('filterWaypoints', () => {
  const lista = [
    ponto('1', 'Café', 'Trabalho'),
    ponto('2', 'Casa', null),
    ponto('3', 'Praça'),
    ponto('4', 'Trilha', ''),
  ];

  it('sem filtro devolve tudo, na ordem guardada', () => {
    expect(filterWaypoints(lista, '').map(w => w.id)).toEqual(['1', '2', '3', '4']);
  });

  it('combina a busca por nome com o grupo', () => {
    expect(filterWaypoints(lista, 'cafe', 'Trabalho').map(w => w.id)).toEqual(['1']);
  });

  it('NO_GROUP guarda quem está sem grupo — vazio também é sem grupo', () => {
    expect(filterWaypoints(lista, '', NO_GROUP).map(w => w.id)).toEqual([
      '2',
      '3',
      '4',
    ]);
  });

  it('o filtro por grupo ignora caixa', () => {
    expect(filterWaypoints(lista, '', 'trabalho').map(w => w.id)).toEqual(['1']);
  });
});