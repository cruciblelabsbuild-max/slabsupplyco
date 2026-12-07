/** Only these public landing paths can be selected by an isolated verification link. */
export function measurementQaTarget(origin:string,params:URLSearchParams){
 const destination=params.get('destination')||'/';
 if(destination!=='/'&&destination!=='/membership')throw Error('Unsupported verification destination.');
 const target=new URL(destination,origin);
 for(const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','ad_id','adset_id']){const value=params.get(key);if(value&&value.length<=120&&!/[@<>\r\n]/.test(value))target.searchParams.set(key,value);}
 return target;
}
