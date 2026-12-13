const enc=new TextEncoder();
const texto=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const nativa=window.fetch.bind(window);
const estado='fb3:generacion:1';
const registro=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const valido=k=>/^(?:[1-9]\d*|n[a-z0-9]{9})$/.test(k);
function leerAjustes(){const items=JSON.parse(localStorage.getItem(estado)??'{}');if(!registro(items))throw Error();return items;}
function migracion(descifrar,familia){
  const instalar=()=>{
    const panel=document.querySelector('[data-screen=ajustes] .v3-panel');
    if(!panel||panel.querySelector('.fb-migrar'))return;
    const d=document.createElement('details');d.className='fb-migrar';
    d.innerHTML=`<summary>Importar ajustes</summary><p>Elige el archivo de la otra versión o pega su copia. Se añadirán únicamente las correcciones que falten en este navegador.</p>
      <label>Archivo de ajustes<input type="file" accept="application/json,.json" data-importar></label>
      <label>O pega los ajustes<textarea autocomplete="off" autocorrect="off" spellcheck="false" data-texto></textarea></label>
      <button class="button" data-comprobar type="button">Comprobar texto</button>
      <p role="status" data-estado-importar></p><button class="button is-main" hidden type="button" data-aceptar>Añadir correcciones</button>`;
    panel.append(d);
    const q=s=>d.querySelector(s),file=q('input'),area=q('textarea'),nota=q('[role=status]'),ok=q('[data-aceptar]');
    const decir=(tipo,text)=>{nota.dataset.result=tipo;nota.textContent=text;};
    let turno=0,propuesta=null;
    function limpiar(){turno++;propuesta=null;ok.hidden=true;decir('','');}
    async function revisar(entrada){
      limpiar();const lote=turno;
      try{
        if(typeof entrada!=='string'&&(!entrada||entrada.size>1500000))throw Error();
        const raw=typeof entrada==='string'?entrada:await entrada.text();if(raw.length>1500000)throw Error();
        const obj=JSON.parse(raw);if(obj?.formato!=='fb3-1'||!registro(obj.generaciones))throw Error();
        const items=Object.entries(obj.generaciones);
        if(items.length>40000||items.some(([k,y])=>!valido(k)||!Number.isInteger(y)))throw Error();
        const opciones=JSON.parse(texto(await descifrar('opciones')));if(turno!==lote)return;
        const elegibles=items.filter(([k,y])=>opciones[k]?.includes(y));const locales=familia?familia.leer():leerAjustes();
        const nuevos=elegibles.filter(([k])=>!Object.hasOwn(locales,k));
        if(!nuevos.length){decir('sin-cambios','Sin ajustes nuevos compatibles. No se ha modificado nada.');return;}
        propuesta=nuevos;ok.hidden=false;
        decir('listo',`Nuevos: ${nuevos.length}. Ya guardados: ${elegibles.length-nuevos.length}. No compatibles: ${items.length-elegibles.length}.`);
      }catch{if(lote===turno)decir('error','No se pudo validar la copia. Revisa el archivo o la conexión.');}
    }
    file.onchange=()=>{area.value='';revisar(file.files[0]);file.value='';};area.oninput=limpiar;
    q('[data-comprobar]').onclick=()=>revisar(area.value);
    ok.onclick=()=>{
      if(!propuesta)return;
      try{
        if(familia){
          if(!familia.importar(propuesta))throw Error();
          area.value='';limpiar();d.open=false;return;
        }
        const anteriores=leerAjustes();const nuevos=propuesta.filter(([k])=>!Object.hasOwn(anteriores,k));
        const completo={...anteriores,...Object.fromEntries(nuevos)};
        localStorage.setItem(estado,JSON.stringify(completo));
        const guardados=leerAjustes();if(!nuevos.every(([k,y])=>guardados[k]===y))throw Error();
        location.reload();
      }catch{decir('error','No se pudo guardar. Conserva tu archivo.');}
    };
  };
  new MutationObserver(instalar).observe(document.getElementById('contenido'),{childList:true,subtree:true});instalar();
}
async function iniciar(){
  if(self===top||parent!==top||parent.location.origin!==location.origin||!window.isSecureContext)throw Error();
  const m=/^#f-([a-f0-9]{64})$/.exec(parent.location.hash);if(!m)throw Error();
  const semilla=Uint8Array.from(m[1].match(/../g),x=>parseInt(x,16));
  const llave=await crypto.subtle.importKey('raw',semilla,'AES-GCM',false,['decrypt']);
  let mapa={inicio:'inicio.bin'};
  async function descifrar(nombre,signal){
    const ruta=mapa[nombre];if(!ruta||!(/^(?:inicio|datos\/[a-f0-9]{40})\.bin$/.test(ruta)))throw Error();
    const res=await nativa('./'+ruta,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal,cache:nombre==='inicio'?'no-cache':'default'});
    if(!res.ok)throw Error();const bytes=new Uint8Array(await res.arrayBuffer());
    const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:enc.encode('fb3-1:'+nombre)},llave,bytes.slice(12));
    return new Response(new Response(raw).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const data=JSON.parse(texto(await descifrar('inicio')));mapa=data.archivos;
  const css=document.createElement('link');css.rel='stylesheet';css.href='./dist/vista.css';
  const listo=new Promise((ok,fail)=>{css.onload=ok;css.onerror=fail});document.head.append(css);
  const blob=URL.createObjectURL(new Blob([await descifrar('app')],{type:'text/javascript'}));
  let mod;try{[mod]=await Promise.all([import(blob),listo]);}finally{URL.revokeObjectURL(blob);}
  Object.assign(window,data.datos);
  window.fetch=async(url,options={})=>{
    const nombre=typeof url==='string'&&/^\.\/(data-[\w.-]+\.(?:js|json))(?:\?.*)?$/.exec(url);
    if(!nombre||!Object.hasOwn(mapa,nombre[1]))return new Response('',{status:404});
    return new Response(await descifrar(nombre[1],options.signal));
  };
  document.body.innerHTML=data.html;
  const familia=mod.conectar?await mod.conectar(semilla,JSON.parse(texto(await descifrar('opciones'))),nativa):null;
  const router=mod.start(document,window);migracion(descifrar,familia);familia?.arrancar(router);
}
document.getElementById('reintentar').onclick=()=>location.reload();
iniciar().catch(()=>{
  const fallo=document.getElementById('fallo');if(!fallo){document.body.textContent='Error al iniciar. Vuelve a abrir el enlace familiar.';return;}
  document.getElementById('abriendo').hidden=true;fallo.hidden=false;
});
