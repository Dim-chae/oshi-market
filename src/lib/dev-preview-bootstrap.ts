export const devPreviewBootstrap = String.raw`(() => {
  const base = globalThis.__MEW_PORT_PREVIEW_BASE_PATH__;
  if (!base) return;

  const source = script => {
    if (typeof script === 'string' || !script?.getAttribute) return script;
    const src = script.getAttribute('src');
    const prefix = base + '/_next/';
    return src?.startsWith(prefix)
      ? decodeURIComponent(src.slice(prefix.length).split(/[?#]/)[0])
      : script;
  };

  const Socket = globalThis.WebSocket;
  if (Socket) globalThis.WebSocket = new Proxy(Socket, {
    construct(Target, args) {
      const url = new URL(String(args[0]), location.href);
      if (url.pathname.startsWith(base + '/')) url.pathname = url.pathname.slice(base.length);
      args[0] = url.href;
      return Reflect.construct(Target, args);
    }
  });

  for (const key of ['TURBOPACK', 'TURBOPACK_CHUNK_LISTS']) {
    let value = globalThis[key];
    const normalize = entry => {
      if (key === 'TURBOPACK' && Array.isArray(entry)) entry[0] = source(entry[0]);
      else if (key === 'TURBOPACK_CHUNK_LISTS' && entry?.script) entry.script = source(entry.script);
    };
    const wrap = next => {
      if (!next || typeof next.push !== 'function') return next;
      if (Array.isArray(next)) next.forEach(normalize);
      const push = next.push;
      next.push = function(...entries) {
        entries.forEach(normalize);
        return push.apply(this, entries);
      };
      return next;
    };
    value = wrap(value);
    Object.defineProperty(globalThis, key, {
      configurable: true,
      enumerable: true,
      get: () => value,
      set: next => { value = wrap(next); }
    });
  }
})();`;
