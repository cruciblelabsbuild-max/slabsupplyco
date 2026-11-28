export async function boundedBytes(request:Pick<Request,'headers'|'body'>,limit:number){
 if(Number(request.headers.get('content-length')||0)>limit)throw Error('Request is too large.');
 const reader=request.body?.getReader();if(!reader)throw Error('Request is empty.');let count=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit)throw Error('Request is too large.');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 return Buffer.concat(chunks);
}
