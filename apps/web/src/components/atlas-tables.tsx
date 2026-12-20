import type {
  AtlasDepartementDetail,
  AtlasSummary,
  AtlasSummaryDepartement,
} from '@hexamap/shared';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { ATLAS_ROOM, coveragePercent } from '../content/atlas';
import type { OpenDepartement, OpenRegion } from '../lib/atlas-view';
import {
  cellClass,
  entityButtonClass,
  headClass,
  linkClass,
  numericCellClass,
  numericHeadClass,
  rowHeadClass,
} from './atlas-classes';

interface NationalTableProps {
  summary: AtlasSummary;
  onOpen: (departement: OpenDepartement) => void;
  onOpenRegion?: (region: OpenRegion) => void;
}

export function NationalTable({ summary, onOpen, onOpenRegion }: NationalTableProps) {
  return (
    <TableFrame>
      <tbody>
        {summary.regions.map((region) => (
          <tr key={`region-${region.code}`} className="border-t border-veil/40 align-top">
            <th scope="row" className={rowHeadClass}>
              {onOpenRegion === undefined ? (
                region.nom
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenRegion({ code: region.code, nom: region.nom })}
                  className={entityButtonClass}
                >
                  <span className="sr-only">{ATLAS_ROOM.openRegion}</span>
                  {region.nom}
                </button>
              )}
            </th>
            <td
              className={`${cellClass} ${region.hasRegionCard ? 'text-brass' : 'text-vellum/70'}`}
            >
              {region.hasRegionCard ? ATLAS_ROOM.possessed : ATLAS_ROOM.missing}
            </td>
            <td className={numericCellClass}>
              {coveragePercent(region.communesOwned, region.communesTotal)}
            </td>
          </tr>
        ))}
        {summary.departements.map((departement) => (
          <tr key={`departement-${departement.code}`} className="border-t border-veil/40 align-top">
            <th scope="row" className={rowHeadClass}>
              <button
                type="button"
                onClick={() => onOpen({ code: departement.code, nom: departement.nom })}
                className={entityButtonClass}
              >
                <span className="sr-only">{ATLAS_ROOM.openDepartment}</span>
                {departement.nom}
              </button>
            </th>
            <td
              className={`${cellClass} ${departement.hasDepartementCard ? 'text-brass' : 'text-vellum/70'}`}
            >
              {departement.hasDepartementCard ? ATLAS_ROOM.possessed : ATLAS_ROOM.missing}
            </td>
            <td className={numericCellClass}>
              <span className="block">
                {coveragePercent(departement.communesOwned, departement.communesTotal)}
              </span>
              <Link to="/collection" search={{ q: departement.code }} className={linkClass}>
                <span className="sr-only">{ATLAS_ROOM.openDepartmentAtCadastre}</span>
                {ATLAS_ROOM.cadastreLink}
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </TableFrame>
  );
}

interface RegionTableProps {
  departements: readonly AtlasSummaryDepartement[];
  onOpen: (departement: OpenDepartement) => void;
}

/** Le niveau région : les seuls départements de la région ouverte. */
export function RegionTable({ departements, onOpen }: RegionTableProps) {
  return (
    <TableFrame>
      <tbody>
        {departements.map((departement) => (
          <tr key={departement.code} className="border-t border-veil/40 align-top">
            <th scope="row" className={rowHeadClass}>
              <button
                type="button"
                onClick={() => onOpen({ code: departement.code, nom: departement.nom })}
                className={entityButtonClass}
              >
                <span className="sr-only">{ATLAS_ROOM.openDepartment}</span>
                {departement.nom}
              </button>
            </th>
            <td
              className={`${cellClass} ${departement.hasDepartementCard ? 'text-brass' : 'text-vellum/70'}`}
            >
              {departement.hasDepartementCard ? ATLAS_ROOM.possessed : ATLAS_ROOM.missing}
            </td>
            <td className={numericCellClass}>
              <span className="block">
                {coveragePercent(departement.communesOwned, departement.communesTotal)}
              </span>
              <Link to="/collection" search={{ q: departement.code }} className={linkClass}>
                <span className="sr-only">{ATLAS_ROOM.openDepartmentAtCadastre}</span>
                {ATLAS_ROOM.cadastreLink}
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </TableFrame>
  );
}

/** Le cadre commun des trois tables : même légende, mêmes colonnes, même encre. */
function TableFrame({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-sheet border border-veil bg-cabinet-raised">
      <table className="w-full table-fixed border-collapse text-xs">
        <caption className="sr-only">{ATLAS_ROOM.tableCaption}</caption>
        <colgroup>
          <col className="w-[48%]" />
          <col className="w-[24%]" />
          <col className="w-[28%]" />
        </colgroup>
        <thead>
          <tr className="border-b border-veil">
            <th scope="col" className={headClass}>
              {ATLAS_ROOM.columnEntity}
            </th>
            <th scope="col" className={headClass}>
              {ATLAS_ROOM.columnState}
            </th>
            <th scope="col" className={numericHeadClass}>
              {ATLAS_ROOM.columnCoverage}
            </th>
          </tr>
        </thead>
        {children}
      </table>
    </div>
  );
}

interface DepartementTableProps {
  detail: AtlasDepartementDetail;
  /** Le code INSEE de la commune désignée, ou `null`. */
  selectedCommune: string | null;
  /** Bascule la sélection d'une commune — la même action que son tracé. */
  onSelect: (code: string) => void;
}

/**
 * Le niveau département. Le nom **sélectionne** la commune, comme le tracé : la
 * carte n'est pas le seul chemin, et la table reste le chemin accessible. Le
 * Cadastre garde son action propre, une colonne à droite, comme aux niveaux
 * national et région — aucune destination ne disparaît.
 */
export function DepartementTable({ detail, selectedCommune, onSelect }: DepartementTableProps) {
  return (
    <div className="overflow-hidden rounded-sheet border border-veil bg-cabinet-raised">
      <table className="w-full table-fixed border-collapse text-xs">
        <caption className="sr-only">{ATLAS_ROOM.tableCaption}</caption>
        <colgroup>
          <col className="w-[50%]" />
          <col className="w-[26%]" />
          <col className="w-[24%]" />
        </colgroup>
        <thead>
          <tr className="border-b border-veil">
            <th scope="col" className={headClass}>
              {ATLAS_ROOM.columnEntity}
            </th>
            <th scope="col" className={headClass}>
              {ATLAS_ROOM.columnState}
            </th>
            <th scope="col" className={numericHeadClass}>
              {ATLAS_ROOM.columnCoverage}
            </th>
          </tr>
        </thead>
        <tbody>
          {detail.communes.map((commune) => {
            const selected = commune.codeInsee === selectedCommune;
            return (
              <tr
                key={commune.codeInsee}
                aria-current={selected ? 'true' : undefined}
                className={`border-t border-veil/40 align-top ${selected ? 'bg-brass/10' : ''}`}
              >
                <th scope="row" className={rowHeadClass}>
                  <button
                    type="button"
                    onClick={() => onSelect(commune.codeInsee)}
                    aria-pressed={selected}
                    className={`${entityButtonClass} ${selected ? 'text-brass' : ''}`}
                  >
                    <span className="sr-only">{ATLAS_ROOM.selectCommune}</span>
                    {commune.nom}
                  </button>
                </th>
                <td
                  className={`${cellClass} ${commune.ownedCards > 0 ? 'text-brass' : 'text-vellum/70'}`}
                >
                  {commune.ownedCards > 0
                    ? `${ATLAS_ROOM.possessed} (${ATLAS_ROOM.copies(commune.ownedCards)})`
                    : ATLAS_ROOM.missing}
                </td>
                <td className={numericCellClass}>
                  <span className="block">
                    {coveragePercent(commune.ownedCards > 0 ? 1 : 0, 1)}
                  </span>
                  <Link
                    to="/collection"
                    search={{ commune: commune.codeInsee }}
                    className={linkClass}
                  >
                    <span className="sr-only">{ATLAS_ROOM.openCommune}</span>
                    {ATLAS_ROOM.cadastreLink}
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
