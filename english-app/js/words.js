/* Diccionario de palabras "pequeñas" del inglés (las que más confunden):
   para cada una, qué papel cumple en la frase, qué significa y, en palabras simples, por qué va donde va.
   Rol → color: wh (pregunta), aux (ayudante), who (quién), verb (verbo), what (qué / a quién), where, when, link (conector), neg. */
window.WORDS = {
  // Palabras de pregunta
  what: ["wh", "qué / cuál"], where: ["wh", "dónde"], when: ["wh", "cuándo"], why: ["wh", "por qué"], how: ["wh", "cómo"],
  who: ["wh", "quién"], which: ["wh", "cuál (de varios)"], whose: ["wh", "de quién"],
  // Ayudantes (no se traducen o se traducen como "poder", "-ré"...)
  do: ["aux", "(no se traduce) marca pregunta o negativo en presente"], does: ["aux", "(no se traduce) como do, pero para he / she / it"],
  did: ["aux", "(no se traduce) marca pregunta o negativo en pasado"],
  am: ["aux", "soy / estoy"], is: ["aux", "es / está"], are: ["aux", "eres / estás / son / están"], was: ["aux", "era / estaba / fue"], were: ["aux", "eran / estaban / fueron"],
  can: ["aux", "puedo / puedes / puede"], could: ["aux", "podría / pudo"], will: ["aux", "palabra del futuro (sola no se traduce)"], would: ["aux", "-ría (amable)"],
  should: ["aux", "debería"], must: ["aux", "debe (obligación fuerte)"], may: ["aux", "puede que / ¿puedo? (formal)"], might: ["aux", "quizás"],
  have: ["aux", "he / has (o tener)"], has: ["aux", "ha (o tiene)"], had: ["aux", "había (o tuvo)"],
  "don't": ["aux", "no (presente)"], "doesn't": ["aux", "no (presente, he/she/it)"], "didn't": ["aux", "no (pasado)"], "can't": ["aux", "no puedo / no puede"],
  "won't": ["aux", "no (futuro)"], "isn't": ["aux", "no es / no está"], "aren't": ["aux", "no son / no están"], "wasn't": ["aux", "no era / no estaba"],
  "couldn't": ["aux", "no pude / no podría"], "wouldn't": ["aux", "no -ría"], "shouldn't": ["aux", "no debería"], "haven't": ["aux", "no he"], "hasn't": ["aux", "no ha"],
  "let's": ["aux", "vamos a… / hagamos…"],
  // Quién (sujetos)
  i: ["who", "yo"], you: ["who", "tú / usted / ustedes"], he: ["who", "él"], she: ["who", "ella"], it: ["who", "eso / ello (cosas, animales, el clima)"],
  we: ["who", "nosotros"], they: ["who", "ellos / ellas"], there: ["who", "hay (there is / there are)"],
  "i'm": ["who", "yo soy / yo estoy (I + am)"], "you're": ["who", "tú eres / estás (you + are)"], "he's": ["who", "él es / está (he + is)"], "she's": ["who", "ella es / está (she + is)"],
  "it's": ["who", "es / está (it + is)"], "we're": ["who", "somos / estamos (we + are)"], "they're": ["who", "son / están (they + are)"], "that's": ["who", "eso es (that + is)"],
  "there's": ["who", "hay (there + is)"], "i'll": ["who", "yo + will (futuro)"], "you'll": ["who", "tú + will"], "we'll": ["who", "nosotros + will"], "i've": ["who", "yo he (I + have)"],
  "i'd": ["who", "yo + would (me gustaría…)"], "you'd": ["who", "tú + would"],
  // A quién / de quién
  me: ["what", "me / a mí"], him: ["what", "lo / le / a él"], her: ["what", "la / le / a ella (o su, de ella)"], us: ["what", "nos / a nosotros"], them: ["what", "los / les / a ellos"],
  my: ["what", "mi / mis"], your: ["what", "tu / tus / su"], his: ["what", "su (de él)"], our: ["what", "nuestro"], their: ["what", "su (de ellos)"], its: ["what", "su (de una cosa)"],
  a: ["what", "un / una"], an: ["what", "un / una (antes de sonido de vocal)"], the: ["what", "el / la / los / las"], this: ["what", "este / esta / esto"], that: ["what", "ese / esa / eso"],
  these: ["what", "estos / estas"], those: ["what", "esos / esas"], some: ["what", "algo de / unos"], any: ["what", "algo de / ningún (en preguntas y negativos)"],
  // Preposiciones (dónde, para quién…)
  for: ["where", "para / por"], to: ["where", "a / hacia"], in: ["where", "en / dentro de"], on: ["where", "en / sobre"], at: ["where", "en (un punto)"],
  with: ["where", "con"], from: ["where", "de / desde"], of: ["where", "de"], about: ["where", "sobre / acerca de"], into: ["where", "dentro de / hacia adentro"],
  up: ["where", "arriba (o completa el verbo)"], out: ["where", "afuera (o completa el verbo)"], here: ["where", "aquí"], home: ["where", "a casa / en casa"],
  // Cuándo
  today: ["when", "hoy"], tomorrow: ["when", "mañana"], yesterday: ["when", "ayer"], now: ["when", "ahora"], tonight: ["when", "esta noche"],
  always: ["when", "siempre"], usually: ["when", "normalmente"], often: ["when", "a menudo"], sometimes: ["when", "a veces"], never: ["neg", "nunca"],
  later: ["when", "más tarde"], soon: ["when", "pronto"], already: ["when", "ya"], yet: ["when", "todavía / ya (en preguntas)"], every: ["when", "cada / todos los"], ago: ["when", "hace (tiempo)"],
  // Conectores
  and: ["link", "y"], but: ["link", "pero"], or: ["link", "o"], because: ["link", "porque"], so: ["link", "así que / entonces"], if: ["link", "si"], then: ["link", "luego"],
  // Otros
  not: ["neg", "no"], please: ["link", "por favor"], thanks: ["link", "gracias"], yes: ["link", "sí"], no: ["neg", "no"], very: ["what", "muy"], too: ["what", "también / demasiado"],
  more: ["what", "más"], much: ["what", "mucho"], many: ["what", "muchos"], all: ["what", "todo / todos"], something: ["what", "algo"], anything: ["what", "algo / nada"],
  else: ["what", "más / otra cosa"], right: ["when", "justo / correcto"], ok: ["link", "está bien"], okay: ["link", "está bien"]
};
// Expresiones que se aprenden juntas (como una sola pieza)
window.CHUNKS = [
  ["a lot", "what", "mucho (a lot of = mucho / muchos)"], ["a little", "what", "un poco"], ["right now", "when", "ahora mismo"], ["get started", "verb", "empezar / ponerse a hacer (aquí: preparar tu pedido)"], ["how much", "wh", "cuánto (cuesta / hay)"], ["how many", "wh", "cuántos"],
  ["how long", "wh", "cuánto tiempo"], ["how often", "wh", "con qué frecuencia"], ["what time", "wh", "a qué hora"], ["going to", "aux", "voy a… (futuro, un plan)"],
  ["have to", "aux", "tener que"], ["has to", "aux", "tiene que"], ["would like", "aux", "me gustaría (amable)"], ["thank you", "link", "gracias"],
  ["excuse me", "link", "disculpe"], ["of course", "link", "claro"], ["right now", "when", "ahora mismo"], ["a lot of", "what", "mucho / muchos"],
  ["wake up", "verb", "despertarse"], ["get up", "verb", "levantarse"], ["pick up", "verb", "recoger"], ["come back", "verb", "volver"], ["look for", "verb", "buscar"],
  ["for here", "where", "para comer aquí"], ["to go", "where", "para llevar"], ["see you", "link", "nos vemos"], ["no problem", "link", "no hay problema"],
  ["next to", "where", "al lado de"], ["in front of", "where", "frente a"], ["every day", "when", "todos los días"], ["last night", "when", "anoche"],
  ["last week", "when", "la semana pasada"], ["next week", "when", "la próxima semana"], ["this morning", "when", "esta mañana"]
];
