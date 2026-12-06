export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname.startsWith('/api/'))return api(request,env);
    if(url.pathname==='/favicon.ico')return new Response(null,{status:204});
    if(url.pathname!=='/'&&url.pathname!=='/index.html')return new Response('Sayfa bulunamadı',{status:404});
    return new Response(HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
  }
};
