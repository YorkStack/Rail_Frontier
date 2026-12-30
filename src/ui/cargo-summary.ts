import type {CargoKind, CargoLot} from '../domain/model.js';
import {freightCapacityOf, vehicleDefinition} from '../content/vehicles.js';
import {translate, translateSource} from '../i18n/index.js';

// Lots remain separate in the simulation for destinations and fares. Players
// need one total per cargo kind when inspecting a train.
export function cargoSummary(lots: readonly Pick<CargoLot, 'kind' | 'quantity'>[]): string {
  const totals = new Map<CargoKind, number>();
  for (const lot of lots) totals.set(lot.kind, (totals.get(lot.kind) ?? 0) + lot.quantity);
  return [...totals].filter(([,count]) => count > 0)
    .map(([kind,count]) => translate(`cargo.${kind}`, {count})).join(' · ') || translateSource('empty');
}

/** The cars of a train by kind: "5 coaches · 1 freight car". */
export function carSummary(vehicleIds: readonly string[]): string {
  const freight = vehicleIds.filter(id => freightCapacityOf(vehicleDefinition(id)) > 0).length, coaches = vehicleIds.length - freight;
  return [...(coaches || !freight ? [translate('office.coaches', {count: coaches})] : []), ...(freight ? [translate('office.freightCars', {count: freight})] : [])].join(' · ');
}
