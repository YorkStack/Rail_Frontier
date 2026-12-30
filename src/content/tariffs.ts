import type {CargoKind,Money} from '../domain/model.js';

export interface Tariff {basePerUnit:Money;perUnitKm:Money}
export type TariffTable=Readonly<Record<'passengers'|'mail'|'freight',Tariff>>;
/** Minor currency units; distance is the loaded distance travelled. This is Norway's table and the default. */
export const tariffs:TariffTable=Object.freeze({
  passengers:Object.freeze({basePerUnit:2_000,perUnitKm:800}),
  mail:Object.freeze({basePerUnit:1_000,perUnitKm:400}),
  /** A freight train loads one way and its wagons hold less than coaches; below this rate per kilometre it does not cover its own upkeep on a first line. */
  freight:Object.freeze({basePerUnit:3_000,perUnitKm:700})
});
/** Rhine and Tyne lines are four to five times as long as the first Norwegian one and far dearer to build,
 * while a train completes only two or three trips a month. Their fares carry that difference. */
export const regionalTariffs:Readonly<Record<string,TariffTable>>=Object.freeze({
  'middle-rhine':Object.freeze({
    passengers:Object.freeze({basePerUnit:2_000,perUnitKm:4_200}),
    mail:Object.freeze({basePerUnit:1_000,perUnitKm:2_100}),
    freight:Object.freeze({basePerUnit:3_000,perUnitKm:1_400})
  }),
  'tyne-wear-coast':Object.freeze({
    passengers:Object.freeze({basePerUnit:2_000,perUnitKm:1_800}),
    mail:Object.freeze({basePerUnit:1_000,perUnitKm:900}),
    freight:Object.freeze({basePerUnit:3_000,perUnitKm:800})
  })
});
export const tariffTable=(campaignId?:string):TariffTable=>(campaignId===undefined?undefined:regionalTariffs[campaignId])??tariffs;
/** Fare for one delivered unit, rounded once to a whole minor unit. Pass the campaign: fares differ by region. */
export function unitFare(kind:CargoKind,distanceM:number,campaignId?:string):Money {
  const table=tariffTable(campaignId),tariff=kind==='passengers'||kind==='mail'?table[kind]:table.freight;
  return tariff.basePerUnit+Math.round(distanceM/1000*tariff.perUnitKm);
}
