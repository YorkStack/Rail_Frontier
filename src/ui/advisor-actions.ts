import type {Id} from '../domain/model.js';

/** Tools the adviser may open that live outside its own module. The shell fills them in at start. */
export const advisorActions:{
  buildLoop:((routeId:Id<'route'>)=>void)|null;
  expandStation:((stationId:Id<'station'>,option:'track'|'goods-shed')=>void)|null;
  connectSiding:((industryId:Id<'industry'>)=>void)|null;
}={buildLoop:null,expandStation:null,connectSiding:null};
