/* Traducción al español de los ejemplos del diccionario de verbos.
   Cada verbo: [infinitivo, complemento en español, formas irregulares, opciones]
   formas irregulares (vacío = regular): "yo,ella,tú,pret yo,pret tú,futuro yo,participio,gerundio"
   opciones: r = reflexivo (me / se / te) · cl = pronombre fijo (le, les) · g = como "gustar"
             st = verbo de estado (no se usa en -ing para "ahora mismo")
             it = el sujeto natural es "it" (cuesta, pasa) */
(function () {
  const IRR = {
    estar: "estoy,está,estás,estuve,estuviste,,,", tener: "tengo,tiene,tienes,tuve,tuviste,tendré,,",
    hacer: "hago,hace,haces,hice,hiciste,haré,hecho,", ir: "voy,va,vas,fui,fuiste,,,yendo",
    decir: "digo,dice,dices,dije,dijiste,diré,dicho,diciendo", saber: "sé,sabe,sabes,supe,supiste,sabré,,",
    pensar: "pienso,piensa,piensas,,,,,", ver: "veo,ve,ves,vi,viste,,visto,",
    venir: "vengo,viene,vienes,vine,viniste,vendré,,viniendo", querer: "quiero,quiere,quieres,quise,quisiste,querré,,",
    dar: "doy,da,das,di,diste,,,", encontrar: "encuentro,encuentra,encuentras,,,,,", probar: "pruebo,prueba,pruebas,,,,,",
    sentir: "siento,siente,sientes,,,,,sintiendo", poner: "pongo,pone,pones,puse,pusiste,pondré,puesto,",
    despertar: "despierto,despierta,despiertas,,,,,", dormir: "duermo,duerme,duermes,,,,,durmiendo",
    abrir: ",,,,,,abierto,", cerrar: "cierro,cierra,cierras,,,,,", empezar: "empiezo,empieza,empiezas,,,,,",
    traer: "traigo,trae,traes,traje,trajiste,,traído,trayendo", romper: ",,,,,,roto,", perder: "pierdo,pierde,pierdes,,,,,",
    recordar: "recuerdo,recuerda,recuerdas,,,,,", escribir: ",,,,,,escrito,", enviar: "envío,envía,envías,,,,,",
    leer: ",,,leí,leíste,,leído,leyendo", oír: "oigo,oye,oyes,oí,oíste,oiré,oído,oyendo", entender: "entiendo,entiende,entiendes,,,,,",
    repetir: "repito,repite,repites,,,,,repitiendo", mostrar: "muestro,muestra,muestras,,,,,", conocer: "conozco,,,,,,,",
    volar: "vuelo,vuela,vuelas,,,,,", salir: "salgo,,,,,saldré,,", sentar: "siento,sienta,sientas,,,,,",
    seguir: "sigo,sigue,sigues,,,,,siguiendo", creer: ",,,creí,creíste,,creído,creyendo", elegir: "elijo,elige,eliges,,,,,eligiendo",
    preferir: "prefiero,prefiere,prefieres,,,,,prefiriendo", soñar: "sueño,sueña,sueñas,,,,,", parecer: "parezco,,,,,,,",
    convertir: "convierto,convierte,conviertes,,,,,convirtiendo", construir: "construyo,construye,construyes,,,,,construyendo",
    pedir: "pido,pide,pides,,,,,pidiendo", jugar: "juego,juega,juegas,,,,,", reír: "río,ríe,ríes,reí,reíste,reiré,reído,riendo"
  };
  const V = {
    be: ["estar", "feliz"], have: ["tener", "un carro", { st: 1 }], do: ["hacer", "mi tarea"], go: ["ir", "al trabajo"],
    get: ["llegar", "temprano a casa"], make: ["preparar", "la cena"], say: ["decir", "hola"], know: ["saber", "la respuesta", { st: 1 }],
    think: ["pensar", "en eso"], take: ["tomar", "el bus"], see: ["ver", "a mis amigos"], come: ["venir", "a la fiesta"],
    want: ["querer", "un café", { st: 1 }], need: ["necesitar", "ayuda", { st: 1 }], like: ["gustar", "la pizza", { g: 1, st: 1 }],
    look: ["mirar", "las fotos"], give: ["dar", "un regalo", { cl: "le" }], tell: ["decir", "la verdad a mi mamá", { cl: "le" }],
    use: ["usar", "mi teléfono"], find: ["encontrar", "mis llaves"], try: ["probar", "el sushi"], ask: ["hacer", "una pregunta"],
    feel: ["sentir", "mejor", { r: 1 }], put: ["poner", "las llaves en la mesa"], work: ["trabajar", "desde casa"],
    wake: ["despertar", "temprano", { r: 1 }], sleep: ["dormir", "bien"], eat: ["desayunar", ""], drink: ["tomar", "agua"],
    cook: ["cocinar", "pasta"], clean: ["limpiar", "la cocina"], wash: ["lavar", "los platos"], wear: ["llevar", "una chaqueta"],
    open: ["abrir", "la ventana"], close: ["cerrar", "la puerta"], wait: ["esperar", "el bus"], stay: ["quedar", "en casa", { r: 1 }],
    start: ["empezar", "a trabajar a las ocho"], finish: ["terminar", "mi tarea"], stop: ["dejar", "de trabajar"], live: ["vivir", "en Miami"],
    keep: ["guardar", "el recibo"], bring: ["traer", "mi portátil"], carry: ["cargar", "una bolsa"], break: ["romper", "mi teléfono"],
    fix: ["arreglar", "el carro"], lose: ["perder", "mis llaves"], forget: ["olvidar", "mi contraseña"], remember: ["recordar", "su nombre", { st: 1 }],
    check: ["revisar", "mi correo"], talk: ["hablar", "con mi hermana"], speak: ["hablar", "inglés"], call: ["llamar", "a mi mamá"],
    answer: ["contestar", "el teléfono"], text: ["escribir", "a mi amiga", { cl: "le" }], send: ["enviar", "un correo"], write: ["escribir", "un correo"],
    read: ["leer", "un libro"], listen: ["escuchar", "música"], hear: ["oír", "un ruido", { st: 1 }], explain: ["explicar", "el problema"],
    mean: ["hablar", "en serio", { st: 1 }], understand: ["entender", "la pregunta", { st: 1 }], agree: ["estar", "de acuerdo con ella", { st: 1 }],
    repeat: ["repetir", "la pregunta"], show: ["mostrar", "las fotos", { cl: "les" }], invite: ["invitar", "a mis amigos"],
    thank: ["dar", "las gracias a mi profesora", { cl: "le" }], meet: ["conocer", "gente nueva"], walk: ["caminar", "a la tienda"],
    run: ["correr", "en el parque"], drive: ["manejar", "al trabajo"], ride: ["montar", "en bicicleta"], fly: ["volar", "a Nueva York"],
    travel: ["viajar", "a México"], arrive: ["llegar", "a las nueve"], leave: ["salir", "de la oficina"], move: ["mudar", "a un apartamento nuevo", { r: 1 }],
    turn: ["girar", "a la izquierda"], sit: ["sentar", "aquí", { r: 1 }], stand: ["hacer", "fila"], swim: ["nadar", "en la piscina"],
    dance: ["bailar", "salsa"], visit: ["visitar", "a una amiga"], follow: ["seguir", "las señales"], fall: ["dormir", "", { r: 1 }],
    climb: ["subir", "las escaleras"], love: ["amar", "a mi familia", { st: 1 }], hate: ["odiar", "el tráfico", { st: 1 }],
    enjoy: ["disfrutar", "la película"], hope: ["esperar", "que sí"], believe: ["creer", "", { cl: "le", st: 1 }],
    decide: ["decidir", ["quedarme", "quedarse", "quedarte"]], choose: ["elegir", "un color"], worry: ["preocupar", "por el dinero", { r: 1 }],
    miss: ["extrañar", "a mi familia"], prefer: ["preferir", "el té", { st: 1 }], learn: ["aprender", "inglés"], guess: ["adivinar", "la respuesta"],
    dream: ["soñar", "con viajar"], seem: ["parecer", "cansada", { st: 1 }], happen: ["pasar", "otra vez", { it: 1 }], change: ["cambiar", "mis planes"],
    become: ["convertir", "en enfermera", { r: 1 }], study: ["estudiar", "inglés"], teach: ["enseñar", "matemáticas"], pay: ["pagar", "la cuenta"],
    buy: ["comprar", "el mercado"], sell: ["vender", "mi carro"], spend: ["gastar", "dinero"], save: ["ahorrar", "dinero"],
    cost: ["costar", "mucho", { it: 1, st: 1 }], earn: ["ganar", "buen dinero"], win: ["ganar", "el partido"], build: ["construir", "una casa"],
    plan: ["planear", "un viaje"], order: ["pedir", "una pizza"], rent: ["alquilar", "un apartamento"], borrow: ["pedir", "dinero prestado"],
    lend: ["prestar", "mi carro", { cl: "le" }], help: ["ayudar", "a mi vecino"], hire: ["contratar", "a una nueva asistente"],
    apply: ["postular", "a un trabajo", { r: 1 }], play: ["jugar", "fútbol"], watch: ["ver", "una película"], sing: ["cantar", "una canción"],
    draw: ["dibujar", "un dibujo"], paint: ["pintar", "una pared"], relax: ["relajar", "en la playa", { r: 1 }], shop: ["comprar", "en línea"],
    celebrate: ["celebrar", "mi cumpleaños"], catch: ["alcanzar", "el bus"], grab: ["ir", "por un café"], hug: ["abrazar", "a mis hijos"],
    laugh: ["reír", "mucho", { r: 1 }], cry: ["llorar", "al final"]
  };
  // costar / pasar con sujeto "it" (eso): formas de 3.ª persona
  const IT3 = { pasar: ["pasa", "pasó", "pasará", "pasado", "pasando"], costar: ["cuesta", "costó", "costará", "costado", "costando"] };

  function forms(inf) {
    const end = inf.slice(-2), st = inf.slice(0, -2), ar = end === "ar";
    const f = {
      p1: st + "o", p3: st + (ar ? "a" : "e"), p2: st + (ar ? "as" : "es"),
      pret1: st + (ar ? "é" : "í"), pret2: st + (ar ? "aste" : "iste"), fut1: inf + "é",
      part: st + (ar ? "ado" : "ido"), ger: st + (ar ? "ando" : "iendo")
    };
    if (ar) f.pret1 = f.pret1.replace(/cé$/, "qué").replace(/gé$/, "gué").replace(/zé$/, "cé");
    const irr = IRR[inf];
    if (irr) irr.split(",").forEach((x, i) => { if (x) f[["p1", "p3", "p2", "pret1", "pret2", "fut1", "part", "ger"][i]] = x; });
    if (inf === "empezar") f.pret1 = "empecé";
    return f;
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const j = (...a) => a.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  const capj = (...a) => cap(j(...a));

  // Devuelve la traducción de cada línea del diccionario, por su nombre
  window.verbES = function (base) {
    const d = V[base]; if (!d) return null;
    const [inf, comp, o = {}] = d; const f = forms(inf);
    const c = (k) => (Array.isArray(comp) ? comp[k] : comp);
    const P = (k) => (o.r ? ["me", "se", "te"][k] : o.cl || "");
    const out = {};
    if (o.it) {
      const t = IT3[inf];
      Object.assign(out, { pres: cap(j(t[0], c(0))) + ".", neg: cap(j("no", t[0], c(0))) + ".", q: "¿" + capj(t[0], c(0)) + "?",
        cont: cap(j("está", t[4], c(0))) + ".", past: cap(j(t[1], c(0))) + ".", pastneg: cap(j("no", t[1], c(0))) + ".", pastq: "¿" + capj(t[1], c(0)) + "?",
        goingto: cap(j("va a", inf, c(0))) + ".", will: cap(j(t[2], c(0))) + ".", perf: cap(j("ha", t[3], c(0))) + ".", can: cap(j("puede", inf, c(0))) + "." });
      return out;
    }
    if (o.g) {
      const pl = / (las|los|mis) /.test(" " + comp + " ") ? "n" : "";
      Object.assign(out, { pres: cap(j("me", "gusta" + pl, comp)) + ".", she: cap(j("a ella le", "gusta" + pl, comp)) + ".",
        neg: cap(j("no me", "gusta" + pl, comp)) + ".", q: "¿" + capj("te", "gusta" + pl, comp) + "?", cont: "",
        past: cap(j("me", pl ? "gustaron" : "gustó", comp)) + ".", pastneg: cap(j("no me", pl ? "gustaron" : "gustó", comp)) + ".",
        pastq: "¿" + capj("te", pl ? "gustaron" : "gustó", comp) + "?", goingto: cap(j("me va" + pl, "a gustar", comp)) + ".",
        will: cap(j("me", pl ? "gustarán" : "gustará", comp)) + ".", perf: cap(j("me ha" + pl, "gustado", comp)) + ".", can: "" });
      return out;
    }
    out.pres = cap(j(P(0), f.p1, c(0))) + ".";
    out.she = "Ella " + j(P(1), f.p3, c(1)) + ".";
    out.neg = cap(j("no", P(0), f.p1, c(0))) + ".";
    out.q = "¿" + capj(P(2), f.p2, c(2)) + "?";
    out.cont = cap(j(P(0), inf === "estar" ? "" : "estoy", f.ger, c(0))) + ".";
    out.past = cap(j(P(0), f.pret1, c(0))) + ".";
    out.pastneg = cap(j("no", P(0), f.pret1, c(0))) + ".";
    out.pastq = "¿" + capj(P(2), f.pret2, c(2)) + "?";
    out.goingto = cap(j(P(0), "voy a", inf, c(0))) + ".";
    out.will = cap(j(P(0), f.fut1, c(0))) + ".";
    out.perf = cap(j(P(0), "he", f.part, c(0))) + ".";
    out.can = cap(j(P(0), "puedo", inf, c(0))) + ".";
    return out;
  };
  // Las 5 formas en español (para "¿qué significa cada forma?")
  window.verbFormsES = function (base) {
    const d = V[base]; if (!d) return null;
    const [inf, , o = {}] = d; const f = forms(inf);
    if (o.g) return { base: "gustar", s3: "(a él / ella) le gusta", ing: "gustando", past: "gustó", pp: "gustado" };
    if (o.it) { const t = IT3[inf]; return { base: inf, s3: t[0], ing: t[4], past: t[1], pp: t[3] }; }
    return { base: inf + (o.r ? "se" : ""), s3: "(él / ella) " + f.p3, ing: f.ger, past: "(yo) " + f.pret1, pp: f.part };
  };
  window.verbMeta = (base) => (V[base] || [])[2] || {};
})();
