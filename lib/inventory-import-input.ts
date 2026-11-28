import {readSheet} from 'read-excel-file/node';
import {validateTradeFile} from './trades/files';
export type ImportFields={name:string;grader:string;grade:string;quantity:string;set:string;year:string;language:string;retail:string;discount:string;variant:string};
const clean=(v:unknown)=>String(v??'').trim().replace(/\s+/g,' ').slice(0,500);
const headers:Record<string,keyof ImportFields>={card:'name',name:'name',cardname:'name',description:'name',title:'name',pokemon:'name',grade:'grade',grader:'grader',gradingcompany:'grader',grading:'grade',gradergrade:'grade',qty:'quantity',quantity:'quantity',count:'quantity',set:'set',expansion:'set',year:'year',language:'language',lang:'language',retail:'retail',retailprice:'retail',price:'retail',retailvalue:'retail',discount:'discount',discountpercent:'discount',variant:'variant',edition:'variant',finish:'variant'};
export function parseCsv(text:string){
 const delimiter=text.split(/\r?\n/,1)[0].includes('\t')?'\t':',';const rows:string[][]=[];let row:string[]=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else if(!cell||quoted)quoted=!quoted;else cell+=c;}else if(c===delimiter&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}else cell+=c;if(rows.length>101||cell.length>4000||row.length>30)throw Error('Use a sheet with up to 100 cards and 30 columns.');}
 if(quoted)throw Error('The CSV has an unclosed quoted cell.');row.push(cell);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
export function importRows(rows:unknown[][]):ImportFields[]{
 if(rows.length<2||rows.length>101)throw Error('Include column headings and between 1 and 100 card rows.');
 const columnNames=rows[0].map(v=>clean(v).toLowerCase().replace(/[^a-z]/g,''));
 const mapping=columnNames.map(v=>headers[v]);
 const numberColumn=columnNames.findIndex(v=>['number','cardnumber','cardno','collectornumber'].includes(v));
 if(!mapping.includes('name'))throw Error('Include a Card or Name column. Grade and Qty can be separate columns.');
 const fields=rows.slice(1).filter(row=>row.some(v=>clean(v))).map(row=>{const value:ImportFields={name:'',grader:'',grade:'',quantity:'1',set:'',year:'',language:'',retail:'',discount:'8',variant:''};mapping.forEach((key,i)=>{if(key&&clean(row[i]))value[key]=key==='variant'&&value[key]?value[key]+' · '+clean(row[i]):clean(row[i]);});if(!value.name)throw Error('Each row needs a card name or description.');if(numberColumn>=0&&clean(row[numberColumn])&&!/#/.test(value.name))value.name+=' #'+clean(row[numberColumn]);return value;});
 if(!fields.length)throw Error('No card rows were found.');return fields;
}
export async function readInventorySheet(name:string,bytes:Uint8Array){
 if(bytes.length>2*1024*1024)throw Error('Use a spreadsheet smaller than 2 MB.');
 validateTradeFile(name,bytes);const ext=name.split('.').pop()?.toLowerCase();
 if(ext==='csv')return importRows(parseCsv(new TextDecoder().decode(bytes).replace(/^\uFEFF/,'')));
 if(ext!=='xlsx')throw Error('Upload an Excel .xlsx or CSV file.');
 const rows=await readSheet(Buffer.from(bytes));return importRows(rows);
}
export const normalized=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}]/gu,'');
export function inferredFields(raw:ImportFields){
 const combined=[raw.name,raw.grader,raw.grade,raw.language].join(' '),grade=combined.match(/\b(PSA|CGC|BGS|SGC)\s*(?:(Pristine|Gem\s*Mint)\s*)?(10|[1-9](?:\.5)?)(?!\d)/i);
 const rawLanguage=raw.language.trim();const language=({jp:'Japanese',jpn:'Japanese',ja:'Japanese',en:'English',eng:'English',kr:'Korean',ko:'Korean',cn:'Simplified Chinese','zh-cn':'Simplified Chinese','zh-tw':'Traditional Chinese'} as Record<string,string>)[rawLanguage.toLowerCase()]||(['English','Japanese','Korean','Simplified Chinese','Traditional Chinese','French','German','Spanish','Italian','Portuguese'].find(l=>l.toLowerCase()===rawLanguage.toLowerCase()))||rawLanguage||(/\bjapanese\b|\bjp[n]?\b/i.test(combined)?'Japanese':/\bkorean\b|\bkr\b/i.test(combined)?'Korean':/traditional\s*chinese/i.test(combined)?'Traditional Chinese':/\bchinese\b|\bcn\b/i.test(combined)?'Simplified Chinese':/\benglish\b|\ben\b/i.test(combined)?'English':'');
 const number=raw.name.match(/#\s*([\w]+(?:[/-–—][\w]+)?)/)?.[1]||raw.name.match(/\b(\d{2,3}\/\d{2,3})\b/)?.[1]||raw.name.replace(/\b(?:19|20)\d{2}\b/g,'').replace(/(?:PSA|CGC|BGS|SGC)\s*(?:(?:Pristine|Gem\s*Mint)\s*)?(?:10|[1-9](?:\.5)?)/ig,'').match(/\b(\d{1,3})\b/)?.[1]||'';
 const name=raw.name.replace(/\b(?:PSA|CGC|BGS|SGC)\s*(?:(?:Pristine|Gem\s*Mint)\s*)?(?:10|[1-9](?:\.5)?)(?!\d)/ig,'').replace(/\s*[–—-]?\s*\b(?:Japanese|English|Korean|Simplified Chinese|Traditional Chinese)\b/ig,'').replace(/\b(?:19|20)\d{2}\b/,'').replace(/\s+/g,' ').trim().replace(/^[,·\s-]+|[,·\s-]+$/g,'');
 const grader=grade?.[1].toUpperCase()||'',gradeNumber=Number(grade?.[3]),gradeLabel=grade?`${grader} ${grade[2]?grade[2].toLowerCase()==='pristine'?'Pristine ':'Gem Mint ':''}${gradeNumber}`:'';
 const quantity=Number(raw.quantity),retail=raw.retail?Number(raw.retail.replace(/[$,\s]/g,'')):null,discount=Number(raw.discount.replace(/%/g,''));
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>100)throw Error('Quantity must be between 1 and 100.');
 if(retail!==null&&(!Number.isFinite(retail)||retail<1||retail>1000000))throw Error('Check the retail price.');
 if(!Number.isFinite(discount)||discount<0||discount>99)throw Error('Discount must be between 0% and 99%.');
 return {name,number,grader,grade:gradeLabel,gradeNumber,language,year:raw.year||raw.name.match(/\b(?:19|20)\d{2}\b/)?.[0]||'',set:raw.set,variant:raw.variant,quantity,retail:retail===null?null:Math.floor(retail),discountBps:Math.round(discount*100)};
}
