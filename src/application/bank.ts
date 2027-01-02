import {bankTerms} from '../content/bank.js';
import type {Id} from '../domain/model.js';
import {bankApplicant,drawLoan,evaluateLoan,repayLoanEarly,type PlanSummary} from '../simulation/bank.js';
import {planFigures,type PlanFigures} from './bank-plan.js';
import {validateCommand,type CommandHandlers} from './commands.js';
import {constructionCommandHandlers} from './construction.js';
import {purchaseTrainHandler} from './trains.js';

/** The part of a priced plan the bank decides on. */
export const planSummary=(figures:PlanFigures):PlanSummary=>({cost:figures.cost,paidShare:figures.paidShare,monthlyProfit:figures.monthlyProfit,monthlyCost:figures.monthlyCost,hasService:figures.forecast!==null||figures.goods!==null,towns:figures.forecast?.towns??0});

/**
 * `acceptLoan` signs an offer and makes the purchase in one atomic command: the plan is priced and
 * forecast again on a trial copy with the game's own build rules, the bank repeats its decision against
 * the current company, and only an unchanged offer is paid out. Then the track is built or the train
 * bought on the same working copy. If any of it fails the whole command is discarded, so there is never
 * a loan without its purchase. For a new line the money for the recommended train stays in the cash box.
 * Created IDs are those of the purchase, followed by the loan.
 */
export const bankCommandHandlers:CommandHandlers={
  acceptLoan:(state,command,context)=>{
    if(state.learning?.status==='active')throw new Error('The bank opens after the introduction');
    const terms=bankTerms(state.campaignId),figures=planFigures(state,command.plan,context),decision=evaluateLoan(planSummary(figures),bankApplicant(state),{amount:command.amount,termMonths:command.termMonths},terms);
    if(decision.kind!=='offer'||decision.offer.instalment!==command.expectedInstalment)throw new Error('The bank offer has changed');
    const {offer}=decision,loanId=drawLoan(state,{kind:'project',amount:offer.amount,rateBp:offer.rateBp,termMonths:offer.termMonths,instalment:offer.instalment,graceMonths:terms.firstInstalmentMonths,stationIds:figures.stationIds}),createdIds:string[]=[];
    const {build,train}=command.plan;
    if(build){validateCommand(state,build);createdIds.push(...(build.type==='buildAlignment'?constructionCommandHandlers.buildAlignment!(state,build,context):constructionCommandHandlers.buildTrack!(state,build,context)).createdIds);}
    if(train){const purchase={type:'purchaseTrain' as const,locomotiveId:train.locomotiveId,vehicleIds:train.vehicleIds,stationId:train.stationId};validateCommand(state,purchase);createdIds.push(...purchaseTrainHandler(state,purchase,context).createdIds);}
    return {createdIds:[...createdIds,loanId]};
  },
  repayLoan:(state,command)=>{repayLoanEarly(state,command.loanId as Id<'loan'>,command.amount);return {createdIds:[]};}
};
