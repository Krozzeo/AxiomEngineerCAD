// All numeric formatting consumes millimetres/degrees; it never edits measurement.
const factors={mm:1,cm:10,m:1000,in:25.4,ft:304.8};
const gcd=(a,b)=>b?gcd(b,a%b):a;
export function fraction(value,denominator=16){const negative=value<0,n=Math.round(Math.abs(value)*denominator),whole=Math.floor(n/denominator),part=n%denominator,d=gcd(part,denominator);return {negative,whole,numerator:part/d,denominator:denominator/d};}
const fractionText=f=>(f.negative?'-':'')+(f.whole?String(f.whole):'')+(f.whole&&f.numerator?' ':'')+(f.numerator?f.numerator+'/'+f.denominator:f.whole?'':'0');
export function formattedQuantity(value,style,angular=false,dual=false){
 const unit=angular?(dual?style.dualAngularUnits:style.angularUnits):dual?style.dualUnits:style.units,decimals=angular?(dual?style.dualAngularDecimals:style.angularDecimals):dual?style.dualDecimals:style.decimals,format=angular?style.angularFormat:style.numericFormat,show=dual?style.dualShowUnits:style.showUnits;
 let converted=angular?value/(unit==='rad'?180/Math.PI:unit==='grad'?.9:1):value/factors[unit],text;
 if(!Number.isFinite(converted))throw Error('Dimension units or value are invalid.');
 if(style.rounding>0&&!angular)converted=Math.round(converted/style.rounding)*style.rounding;
 if(Math.abs(converted)<.5*10**-decimals)converted=0;
 if(angular&&format==='dms'&&unit==='deg'){const scale=10**decimals,seconds=Math.round(Math.abs(converted)*3600*scale)/scale,d=Math.floor(seconds/3600),m=Math.floor((seconds-d*3600)/60),s=seconds-d*3600-m*60;text=(converted<0?'-':'')+d+'° '+String(m).padStart(2,'0')+"' "+s.toFixed(decimals)+'"';}
 else if(!angular&&format==='fractional')text=fractionText(fraction(converted,style.fractionDenominator));
 else if(!angular&&['engineering','architectural'].includes(format)){const inches=Math.abs(value)/25.4,den=style.fractionDenominator??16,rounded=format==='architectural'?Math.round(inches*den)/den:Number(inches.toFixed(decimals)),feet=Math.floor(rounded/12),rest=rounded-feet*12;text=(value<0?'-':'')+feet+"' "+(format==='architectural'?fractionText(fraction(rest,den)):rest.toFixed(decimals))+'"';}
 else text=format==='scientific'?converted.toExponential(decimals):converted.toFixed(decimals);
 if(!style.leadingZero)text=text.replace(/^(-?)0\./,'$1.');if(style.separator===',')text=text.replace(/\./g,',');
 if(converted===0&&style.zeroDisplay==='dash')return '—';if(converted===0&&style.zeroDisplay==='blank')return '';
 const explicit=!angular&&['engineering','architectural'].includes(format)||angular&&format==='dms'&&unit==='deg',symbol=angular&&unit==='deg'?'°':show?unit:'',space=style.unitSpace&&symbol?' ':'';
 if(!explicit&&symbol)text=style.unitPosition==='prefix'?symbol+space+text:text+space+symbol;
 return text;
}
