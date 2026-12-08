import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const usage = 'Usage: node scripts/drawing-pilot-report.mjs <orders.json | ->';
const outcomes = ['accepted', 'rejected', 'failed', 'abandoned'];
const groups = ['family', 'origin', 'configuration'];
const numberFields = ['correctionMinutes', 'manualMinutes', 'criticalErrors', 'reportedTokens'];

function validateOrders(input) {
  const orders = Array.isArray(input) ? input : input?.orders;
  if (!Array.isArray(orders)) throw Error('Expected an array of orders or an object with an orders array.');
  const ids = new Set();
  for (const [i, row] of orders.entries()) {
    const invalid = key => { throw Error('Invalid '+key+' in order '+(i+1)+'.'); };
    if (!row || typeof row !== 'object' || Array.isArray(row)) invalid('record');
    if (row.id != null) {
      if (typeof row.id !== 'string' || !row.id.trim() || ids.has(row.id)) invalid('or duplicate id');
      ids.add(row.id);
    }
    for (const key of groups) {
      if (row[key] != null && (typeof row[key] !== 'string' || !row[key].trim())) invalid(key);
    }
    if (row.outcome != null && !outcomes.includes(row.outcome)) invalid('outcome');
    if (row.untouched != null && typeof row.untouched !== 'boolean') invalid('untouched');
    if (row.untouched === true && row.outcome != null && row.outcome !== 'accepted') invalid('untouched for an unaccepted order');
    for (const key of numberFields) {
      const v = row[key];
      if (v == null) continue;
      if (!Number.isFinite(v) || v < 0) invalid(key);
      if (['criticalErrors','reportedTokens'].includes(key) && !Number.isSafeInteger(v)) invalid(key);
    }
    if (row.untouched === true && row.correctionMinutes > 0) invalid('positive correction time for an untouched order');
  }
  return orders;
}

// Linear interpolation between adjacent ordered observations (R-7).
function distribution(values, eligible, quantile) {
  values.sort((a,b)=>a-b);
  let value = null;
  if (values.length) {
    const index = (values.length-1)*quantile, lower = Math.floor(index), upper = Math.ceil(index);
    value = values[lower] + (values[upper]-values[lower])*(index-lower);
  }
  return {value, observed:values.length, missing:eligible-values.length};
}

function observationTotal(orders, key) {
  const observed = orders.filter(o=>o[key] != null);
  const knownSubtotal = observed.reduce((sum,o)=>sum+o[key],0);
  const missing = orders.length-observed.length;
  return {value:observed.length && !missing ? knownSubtotal : null, knownSubtotal, observed:observed.length, missing};
}

function metrics(orders) {
  const accepted = orders.filter(o=>o.outcome==='accepted');
  const unknownOutcomes = orders.filter(o=>o.outcome==null).length;
  const count = Object.fromEntries(outcomes.map(k=>[k,orders.filter(o=>o.outcome===k).length]));
  const untouched = accepted.filter(o=>o.untouched===true).length;
  const unknownUntouched = accepted.filter(o=>o.untouched==null).length + unknownOutcomes;
  const ratios = accepted.filter(o=>o.correctionMinutes!=null && o.manualMinutes>0).map(o=>o.correctionMinutes/o.manualMinutes);
  const minutes = accepted.filter(o=>o.correctionMinutes!=null).map(o=>o.correctionMinutes);
  const reportedTokens = observationTotal(orders,'reportedTokens');
  return {
    orders:orders.length, outcomes:{...count,unknown:unknownOutcomes},
    acceptedUntouched:{
      observedAcceptedUntouched:untouched, denominator:orders.length, unknown:unknownUntouched,
      fraction:orders.length && !unknownUntouched ? untouched/orders.length : null,
      lowerBound:orders.length ? untouched/orders.length : null,
      upperBound:orders.length ? (untouched+unknownUntouched)/orders.length : null,
    },
    medianCorrectionToManualFraction:distribution(ratios,accepted.length,.5),
    p90CorrectionMinutes:distribution(minutes,accepted.length,.9),
    criticalErrors:observationTotal(orders,'criticalErrors'),
    reviewedOrdersWithCriticalErrors:orders.filter(o=>o.criticalErrors>0).length,
    abandonmentFraction:orders.length && !unknownOutcomes ? count.abandoned/orders.length : null,
    reportedTokens,
    reportedTokensPerAccepted:accepted.length && !unknownOutcomes && reportedTokens.value!=null
      ? reportedTokens.value/accepted.length : null,
  };
}

function breakdown(orders, keys) {
  const buckets = new Map();
  for (const order of orders) {
    const dimensions = Object.fromEntries(keys.map(k=>[k,order[k]??null]));
    const key = JSON.stringify(dimensions);
    if (!buckets.has(key)) buckets.set(key,{dimensions,rows:[]});
    buckets.get(key).rows.push(order);
  }
  return [...buckets.values()].map(({dimensions,rows})=>({...dimensions,...metrics(rows)}));
}

export function drawingPilotReport(input) {
  const orders = validateOrders(input);
  return {
    profile:'axiom-drawing-pilot/1', overall:metrics(orders),
    byFamily:breakdown(orders,['family']), byOrigin:breakdown(orders,['origin']),
    byConfiguration:breakdown(orders,['configuration']), byCombination:breakdown(orders,groups),
  };
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const [file,...rest] = process.argv.slice(2);
    if (file==='--help') {
      console.log(usage);
    } else {
      if (!file || rest.length) throw Error(usage);
      let source;
      if (file==='-') {
        process.stdin.setEncoding('utf8');
        const chunks=[];
        for await (const chunk of process.stdin) chunks.push(chunk);
        source=chunks.join('');
      } else source=await readFile(file,'utf8');
      console.log(JSON.stringify(drawingPilotReport(JSON.parse(source.replace(/^\uFEFF/,''))),null,2));
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode=1;
  }
}
