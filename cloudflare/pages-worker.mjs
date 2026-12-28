async function download(request,env,ctx) {
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
  const asset=path=>env.ASSETS.fetch(new Request(new URL(path,request.url)));
  const {android,bytes,partSize,sha256}=await (await asset('/releases.json')).json();
  if (!Number.isSafeInteger(bytes)||bytes<=0||!Number.isSafeInteger(partSize)||partSize<=0||!Number.isInteger(android))return new Response(null,{status:503});
  const headers=new Headers({'Content-Type':'application/vnd.android.package-archive','Content-Disposition':'attachment; filename="MedBank-Pro.apk"','Cache-Control':'no-store','Accept-Ranges':'bytes','ETag':'"'+sha256+'"'});
  let start=0,end=bytes-1,status=200;
  const range=request.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/);
  if(range&&(range[1]||range[2])&&(!request.headers.has('If-Range')||request.headers.get('If-Range')===headers.get('ETag'))){
    start=range[1]?Number(range[1]):Math.max(0,bytes-Number(range[2]));
    if(range[1]&&range[2])end=Math.min(end,Number(range[2]));
    if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes}});
    status=206;
    headers.set('Content-Range','bytes '+start+'-'+end+'/'+bytes);
  }
  headers.set('Content-Length',String(end-start+1));
  if(request.method==='HEAD')return new Response(null,{headers,status});
  let index=Math.floor(start/partSize),reader;
  const stream=new ReadableStream({
    async pull(controller){
      while(index<=Math.floor(end/partSize)){
        if(!reader){
          const r=await asset('/releases/'+android+'/part-'+index+'.bin');
          if(r.status!==200)throw Error('part_'+index+'_'+r.status);
          if(r.headers.get('Content-Type')?.includes('text/html'))throw Error('part_'+index+'_html');
          this.position=index*partSize;
          reader=r.body.getReader();
        }
        const {done,value}=await reader.read();
        if(done){
          if(this.position!==Math.min(bytes,(index+1)*partSize))throw Error('part_'+index+'_length_'+this.position);
          reader=null;index++;continue;
        }
        const offset=this.position;
        this.position=offset+value.length;
        if(offset>end){await reader.cancel();break;}
        if(this.position>start){controller.enqueue(value.subarray(Math.max(0,start-offset),end-offset+1));return;}
      }
      controller.close();
    },
    cancel(){return reader?.cancel()}
  });
  if(ctx&&typeof FixedLengthStream!=='undefined'){
    const pipe=new FixedLengthStream(end-start+1);
    ctx.waitUntil(stream.pipeTo(pipe.writable));
    return new Response(pipe.readable,{status,headers});
  }
  return new Response(stream,{status,headers});
}
async function verifyAndroid(request,env,ctx){
  try{
    const response=await download(new Request(new URL('/MedBank-Pro.apk',request.url)),env,null);
    if(!response.ok)throw Error('release');
    const digest=new crypto.DigestStream('SHA-256');
    await response.body.pipeTo(digest);
    const hex=Array.from(new Uint8Array(await digest.digest),n=>n.toString(16).padStart(2,'0')).join('');
    return Response.json({sha256:hex,bytes:Number(response.headers.get('Content-Length'))},{headers:{'Cache-Control':'public, max-age=300'}});
  }catch(e){return Response.json({error:/^part_[0-9_]+[a-z0-9_]*$/.test(e.message)?e.message:'stream_error'},{status:503})}
}
export default {
  fetch(request,env,ctx){
    const url=new URL(request.url);
    if(/^\/(?:data|books|books_chunks)\//i.test(url.pathname))return new Response(null,{status:404});
    if(url.pathname==='/MedBank-Pro-Windows.exe')return Response.redirect(new URL('/apps#desktop',url),302);
    if(url.pathname==='/api/android-integrity'){
      if(request.method!=='GET')return new Response(null,{status:405});
      return verifyAndroid(request,env,ctx);
    }
    if(url.pathname==='/MedBank-Pro.apk')return download(request,env,ctx);
    if(url.pathname.startsWith('/api/'))return env.TUTOR_SERVICE.fetch(request);
    return env.ASSETS.fetch(request);
  }
};