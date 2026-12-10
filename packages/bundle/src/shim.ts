/** Path the play server serves the player shim from. Reserved; bundle files can't shadow it. */
export const SHIM_PATH = "/__apollo/shim.js";

/**
 * Adds the player shim to a game's entry HTML. The shim lets the APOLLO player page mute the
 * game and learn when it has loaded, without the two documents ever sharing an origin.
 */
export function injectShim(html: string): string {
  const tag = `<script src="${SHIM_PATH}"></script>`;
  if (html.includes(tag)) return html;
  const head = html.match(/<head\b[^>]*>/i);
  if (head) return html.replace(head[0], head[0] + tag);
  const root = html.match(/<html\b[^>]*>/i);
  if (root) return html.replace(root[0], root[0] + tag);
  const doctype = html.match(/^\s*<!doctype[^>]*>/i);
  if (doctype) return html.replace(doctype[0], doctype[0] + tag);
  return tag + html;
}

/**
 * Source of the shim. `appOrigin` is the only origin it will talk to: messages from anywhere
 * else are ignored and its own messages are addressed to that origin alone.
 */
export function shimSource(appOrigin: string): string {
  return `(function(){
  var APP=${JSON.stringify(appOrigin)};
  if(window.parent===window)return;
  var muted=false,ctxs=[];
  function send(type,extra){var m=extra||{};m.apollo=type;try{window.parent.postMessage(m,APP);}catch(e){}}
  ["AudioContext","webkitAudioContext"].forEach(function(name){
    var Native=window[name];if(!Native)return;
    function Wrapped(opts){var c=opts===undefined?new Native():new Native(opts);ctxs.push(c);if(muted){try{c.suspend();}catch(e){}}return c;}
    Wrapped.prototype=Native.prototype;
    try{window[name]=Wrapped;}catch(e){}
  });
  function apply(){
    ctxs.forEach(function(c){try{muted?c.suspend():c.resume();}catch(e){}});
    document.querySelectorAll("audio,video").forEach(function(el){el.muted=muted;});
  }
  window.addEventListener("message",function(e){
    if(e.origin!==APP||!e.data||typeof e.data!=="object")return;
    if(e.data.apollo==="mute"){muted=!!e.data.muted;apply();}
  });
  document.addEventListener("play",function(e){if(muted&&e.target&&"muted" in e.target)e.target.muted=true;},true);
  window.addEventListener("load",function(){send("ready");});
  window.addEventListener("error",function(e){send("error",{message:String(e.message||"error").slice(0,300)});});
})();`;
}
