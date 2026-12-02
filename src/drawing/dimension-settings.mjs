// Printable dimension style: document defaults, type overrides, explicit local overrides.
const num=(minimum,maximum)=>({type:'number',minimum,maximum});
const choice=values=>({type:'string',enum:values});
const bool={type:'boolean'},text={type:'string',maxLength:128};
export const DIMENSION_STYLE_PROPERTIES={
 standard:choice(['ISO','ASME','DIN','JIS','BSI','GB','GOST','Custom']),
 units:choice(['mm','cm','m','in','ft']),decimals:{type:'integer',minimum:0,maximum:8},angularDecimals:{type:'integer',minimum:0,maximum:8},angularUnits:choice(['deg','rad','grad']),separator:choice(['.',',']),showUnits:bool,unitSpace:bool,leadingZero:bool,rounding:num(0,1e6),
 font:choice(['Helvetica','Times','Courier']),bold:bool,italic:bool,textHeight:num(.1,100),textColor:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},textGap:num(0,100),widthFactor:num(.1,10),textPlacement:choice(['above','centered','below']),orientation:choice(['horizontal','aligned']),prefix:text,suffix:text,referenceParentheses:bool,
 arrow:choice(['closed-filled','closed-unfilled','open','dot','tick','oblique','small-dot','box','none']),arrowLength:num(.1,100),arrowWidth:num(.1,100),arrowPlacement:choice(['automatic','inside','outside']),
 lineWidth:num(.01,10),lineColor:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},lineStyle:choice(['solid','dashed']),extensionWidth:num(.01,10),extensionColor:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},extensionStyle:choice(['solid','dashed']),extensionOvershoot:num(0,100),extensionOffset:num(0,100),fixedExtension:bool,extensionLength:num(0,1000),suppressExtension1:bool,suppressExtension2:bool,suppressDimension:bool,
 toleranceMode:choice(['none','symmetric','deviation','limits','basic']),toleranceUpper:{type:['number','string'],maxLength:128},toleranceLower:{type:['number','string'],maxLength:128},toleranceDecimals:{type:'integer',minimum:0,maximum:8},toleranceHeight:num(10,200),
 dual:bool,dualUnits:choice(['mm','cm','m','in','ft']),dualDecimals:{type:'integer',minimum:0,maximum:8},dualPosition:choice(['above','below']),dualBrackets:choice(['parentheses','brackets','plain']),dualHeight:num(10,200),dualShowUnits:bool,
};
export const DIMENSION_STYLE_SCHEMA={type:'object',properties:DIMENSION_STYLE_PROPERTIES,required:[],additionalProperties:false};
export const DIMENSION_TYPES=['auto','horizontal','vertical','distance','radial','diametral','angle','cylindrical','arc','chamfer'];
export const DIMENSION_TYPES_SCHEMA={type:'object',properties:Object.fromEntries(DIMENSION_TYPES.map(k=>[k,DIMENSION_STYLE_SCHEMA])),required:[],additionalProperties:false};
export const DEFAULT_DIMENSION_STYLE={standard:'ISO',units:'mm',decimals:3,angularDecimals:3,angularUnits:'deg',separator:'.',showUnits:false,unitSpace:false,leadingZero:true,rounding:0,font:'Helvetica',bold:false,italic:false,textHeight:3.5,textColor:'#172b40',textGap:.75,widthFactor:1,textPlacement:'above',orientation:'horizontal',prefix:'',suffix:'',referenceParentheses:false,arrow:'closed-filled',arrowLength:3,arrowWidth:1,arrowPlacement:'automatic',lineWidth:.25,lineColor:'#172b40',lineStyle:'solid',extensionWidth:.25,extensionColor:'#172b40',extensionStyle:'solid',extensionOvershoot:2,extensionOffset:1,fixedExtension:false,extensionLength:10,suppressExtension1:false,suppressExtension2:false,suppressDimension:false,toleranceMode:'none',toleranceUpper:0,toleranceLower:0,toleranceDecimals:3,toleranceHeight:66,dual:false,dualUnits:'in',dualDecimals:3,dualPosition:'below',dualBrackets:'brackets',dualHeight:75,dualShowUnits:false};
export function dimensionStyle(feature,preferences={}){
 const style={...DEFAULT_DIMENSION_STYLE,...preferences.dimensionStyle,...preferences.dimensionTypes?.[feature.mode??'auto'],...(feature.customDimension?feature.dimensionStyle:{})};
 // Historic dimensions retain their explicit presentation on old native documents.
 if(feature.customDimension===undefined){if(feature.decimals!==undefined){style.decimals=feature.decimals;style.toleranceDecimals=feature.decimals;}if(feature.arrowOutside!==undefined)style.arrowPlacement=feature.arrowOutside?'outside':'inside';}
 return style;
}
const FACTORS={mm:1,cm:10,m:1000,in:25.4,ft:304.8};
export function formatDimensionNumber(value,style,angular=false,dual=false){
 const unit=angular?style.angularUnits:dual?style.dualUnits:style.units,factor=angular?(unit==='rad'?180/Math.PI:unit==='grad'?.9:1):FACTORS[unit];
 let n=value/factor;if(style.rounding>0&&!angular)n=Math.round(n/style.rounding)*style.rounding;
 const decimals=angular?style.angularDecimals:dual?style.dualDecimals:style.decimals;let result=n.toFixed(decimals);if(!style.leadingZero)result=result.replace(/^(-?)0\./,'$1.');if(style.separator===',')result=result.replace('.',',');
 const show=dual?style.dualShowUnits:style.showUnits;if(angular&&unit==='deg')result+='°';else if(show)result+=(style.unitSpace?' ':'')+unit;
 return result;
}
export function toleranceLabels(feature,style){const tolerance=feature.tolerance??{mode:style.toleranceMode,upper:style.toleranceUpper,lower:style.toleranceLower},format=value=>value===undefined||value===null||value===''?'':typeof value==='number'?(tolerance.mode==='deviation'&&value>0?'+':'')+value.toFixed(style.toleranceDecimals):String(value);return {...tolerance,upper:format(tolerance.upper),lower:format(tolerance.lower)};}

// Coordinated paper-size presets. These are editable defaults, not a certification.
export function dimensionStandardPreset(standard){
 if(standard==='Custom')return {standard};
 const iso={...DEFAULT_DIMENSION_STYLE,standard};
 if(standard==='ASME')return {...iso,units:'in',decimals:3,textHeight:3.175,arrowLength:3.175,arrowWidth:1.058,orientation:'horizontal',lineWidth:.254,extensionWidth:.254,extensionOvershoot:3.175,extensionOffset:1.5875};
 return {...iso,orientation:'aligned'};
}
