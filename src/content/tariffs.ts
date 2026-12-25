import type {CargoKind,Money} from '../domain/model.js';

export interface Tariff {basePerUnit:Money;perUnitKm:Money}
/** Minor currency units. Every region uses the same table; distance is the loaded distance travelled. */
export const tariffs=Object.freeze({
  passengers:Object.freeze<Tariff>({basePerUnit:2_000,perUnitKm:800}),
  mail:Object.freeze<Tariff>({basePerUnit:1_000,perUnitKm:400}),
  freight:Object.freeze<Tariff>({basePerUnit:3_000,perUnitKm:400})
});
/** Fare for one delivered unit, rounded once to a whole minor unit. */
export function unitFare(kind:CargoKind,distanceM:number):Money {
  const tariff=kind==='passengers'||kind==='mail'?tariffs[kind]:tariffs.freight;
  return tariff.basePerUnit+Math.round(distanceM/1000*tariff.perUnitKm);
}
