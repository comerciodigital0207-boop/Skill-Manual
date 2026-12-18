/* 👩‍🏫 Clases con Kate (A1): cada clase es una conversación guiada.
   scene: lo que escuchas primero (sin texto) · check: preguntas para ver si entendiste
   teach: lo que Kate te enseña (con el porqué) · ask: Kate te pregunta y tú respondes
   En ask: need = lo que tu respuesta debe tener (expresiones regulares, todas) ·
           sug = respuestas sugeridas [inglés, español] · fix = cómo se dice / por qué · reply = lo que Kate contesta
   {name} = tu nombre */
window.KATE_LESSONS = {
  "a1-1": {
    intro: ["Hi {name}! Today you learn to introduce yourself.", "¡Hola {name}! Hoy aprendes a presentarte."],
    scene: { where: "☕ En la fila de una cafetería en Miami", es: "Ana conoce a Mike mientras esperan su café.",
      lines: [["Mike", "Hi! I'm Mike.", "¡Hola! Soy Mike."], ["Ana", "Hi Mike! I'm Ana. Nice to meet you.", "¡Hola Mike! Soy Ana. Mucho gusto."], ["Mike", "Nice to meet you too. How are you?", "Mucho gusto también. ¿Cómo estás?"], ["Ana", "I'm good, thanks. And you?", "Bien, gracias. ¿Y tú?"], ["Mike", "I'm great. See you!", "Muy bien. ¡Nos vemos!"], ["Ana", "Bye!", "¡Chao!"]] },
    check: [["¿Cómo se llama el chico?", ["Mike", "Mark", "Ana"], 0, "Él dice: “Hi! I'm Mike.”"], ["¿Cómo está Ana?", ["Bien", "Cansada", "Triste"], 0, "Ana dice: “I'm good” = estoy bien."], ["¿Qué dicen al despedirse?", ["See you! / Bye!", "Nice to meet you", "How are you?"], 0, "“See you!” = ¡nos vemos! y “Bye!” = ¡chao!"]],
    teach: [
      { t: "Para decir tu nombre: <b>I'm</b> + tu nombre", why: "<b>I'm</b> es <b>I am</b> pegado = “yo soy”. En inglés siempre se dice el <b>I</b> (yo): no se puede decir solo “am Laura”.", ex: [["I'm {name}.", "Soy {name}."], ["I'm Mike.", "Soy Mike."]], say: "I'm {name}." },
      { t: "Para decir cómo estás: <b>I'm good</b> / <b>I'm fine</b>", why: "También con <b>I'm</b>: “yo estoy bien”. Al terminar, pregunta a la otra persona con <b>And you?</b> (¿y tú?). La voz sube al final porque es pregunta.", ex: [["I'm good, thanks. And you?", "Bien, gracias. ¿Y tú?"], ["I'm great!", "¡Muy bien!"]], say: "I'm good, thanks. And you?" }
    ],
    ask: [
      { k: "Hi! I'm Kate. What's your name?", es: "¡Hola! Soy Kate. ¿Cómo te llamas?", need: ["\\b(i'm|i am|my name is|my name's)\\b"], sug: [["I'm {name}.", "Soy {name}."], ["My name is {name}.", "Me llamo {name}."]], fix: "Para decir tu nombre empieza con <b>I'm</b>: “I'm {name}.”", reply: "Nice to meet you, {name}!" },
      { k: "How are you today?", es: "¿Cómo estás hoy?", need: ["\\b(good|fine|great|ok|okay|well|tired|so-so|not bad)\\b"], sug: [["I'm good, thanks. And you?", "Bien, gracias. ¿Y tú?"], ["I'm fine, thanks.", "Bien, gracias."], ["I'm tired.", "Estoy cansada."]], fix: "Di cómo estás con <b>I'm</b> + cómo estás: “I'm good, thanks.”", reply: "I'm great, thanks for asking!" },
      { k: "Nice to meet you!", es: "¡Mucho gusto!", need: ["nice to meet you( too)?|you too"], sug: [["Nice to meet you too!", "¡Mucho gusto también!"], ["You too!", "¡Igualmente!"]], fix: "Respondes igual y agregas <b>too</b> (también): “Nice to meet you too!”", reply: "" },
      { k: "Well, I have to go. See you!", es: "Bueno, me tengo que ir. ¡Nos vemos!", need: ["\\b(bye|see you|good ?bye|take care|have a good)\\b"], sug: [["See you!", "¡Nos vemos!"], ["Bye! Have a good day!", "¡Chao! ¡Que tengas buen día!"]], fix: "Para despedirte: “See you!” o “Bye!”", reply: "Bye, {name}!" }
    ]
  },
  "a1-2": {
    intro: ["Today you talk about you: where you're from, where you live, your age and your job.", "Hoy hablas de ti: de dónde eres, dónde vives, tu edad y tu trabajo."],
    scene: { where: "💼 Primer día en una oficina de Chicago", es: "Tom, un compañero nuevo, conoce a Sara.",
      lines: [["Tom", "Hi, I'm Tom. Where are you from?", "Hola, soy Tom. ¿De dónde eres?"], ["Sara", "I'm from Mexico, but I live in Chicago now.", "Soy de México, pero ahora vivo en Chicago."], ["Tom", "Cool! What do you do?", "¡Genial! ¿A qué te dedicas?"], ["Sara", "I'm a designer. And you?", "Soy diseñadora. ¿Y tú?"], ["Tom", "I'm an engineer. I'm 30 and I'm new here.", "Soy ingeniero. Tengo 30 años y soy nuevo aquí."]] },
    check: [["¿De dónde es Sara?", ["De México", "De Chicago", "De Colombia"], 0, "“I'm from Mexico” = soy de México."], ["¿Dónde vive Sara ahora?", ["En Chicago", "En México", "En Miami"], 0, "“I live in Chicago now.”"], ["¿Qué edad tiene Tom?", ["30", "13", "40"], 0, "“I'm 30” = tengo 30 años."]],
    teach: [
      { t: "De dónde eres y dónde vives: <b>I'm from</b> / <b>I live in</b>", why: "<b>from</b> = de (tu origen). <b>live in</b> = vivir en (dónde vives hoy). Son dos cosas distintas: puedes ser de un país y vivir en otro.", ex: [["I'm from Colombia.", "Soy de Colombia."], ["I live in Medellín.", "Vivo en Medellín."]], say: "I'm from Colombia and I live in Medellín." },
      { t: "Tu edad: <b>I'm 32</b>, no “I have 32”", why: "En español la edad se “tiene” (tengo 32 años), pero en inglés se “es”: <b>I'm 32</b> o <b>I'm 32 years old</b>. Decir “I have 32 years” es el error más típico.", ex: [["I'm 32.", "Tengo 32 años."], ["She's 28 years old.", "Ella tiene 28 años."]], say: "I'm 32 years old." },
      { t: "Tu trabajo: <b>I'm a</b> + trabajo", why: "Antes del trabajo va <b>a</b> (o <b>an</b> si empieza con sonido de vocal). En español no se pone: “soy enfermera”; en inglés sí: <b>I'm a nurse</b>.", ex: [["I'm a nurse.", "Soy enfermera."], ["I'm an engineer.", "Soy ingeniera."]], say: "I'm a nurse." }
    ],
    ask: [
      { k: "Where are you from?", es: "¿De dónde eres?", need: ["\\b(i'm|i am) from\\b"], sug: [["I'm from Colombia.", "Soy de Colombia."], ["I'm from Mexico.", "Soy de México."]], fix: "Usa <b>I'm from</b> + país: “I'm from Colombia.”", reply: "Oh, cool!" },
      { k: "And where do you live?", es: "¿Y dónde vives?", need: ["\\bi live in\\b"], sug: [["I live in Medellín.", "Vivo en Medellín."], ["I live in Miami.", "Vivo en Miami."]], fix: "Usa <b>I live in</b> + ciudad: “I live in Medellín.”", reply: "Nice! I love that city." },
      { k: "How old are you?", es: "¿Cuántos años tienes?", need: ["\\b(i'm|i am) \\d+|\\b(i'm|i am) [a-z]+ty\\b"], sug: [["I'm 32.", "Tengo 32."], ["I'm 32 years old.", "Tengo 32 años."]], fix: "La edad va con <b>I'm</b>, no con have: “I'm 32.”", reply: "" },
      { k: "What do you do?", es: "¿A qué te dedicas?", need: ["\\b(i'm|i am) an? \\w+|\\bi work\\b"], sug: [["I'm a nurse.", "Soy enfermera."], ["I'm a manager.", "Soy gerente."], ["I work in sales.", "Trabajo en ventas."]], fix: "Usa <b>I'm a</b> + trabajo: “I'm a nurse.” (no olvides la <b>a</b>)", reply: "That's great!" }
    ]
  },
  "a1-3": {
    intro: ["Today: numbers, time and prices.", "Hoy: números, la hora y los precios."],
    scene: { where: "🛍 En una tienda de Nueva York", es: "Lisa compra un café y una botella de agua.",
      lines: [["Lisa", "Excuse me, how much is this water?", "Disculpe, ¿cuánto cuesta esta agua?"], ["Clerk", "It's two dollars.", "Cuesta dos dólares."], ["Lisa", "And the coffee?", "¿Y el café?"], ["Clerk", "Three fifty.", "Tres cincuenta."], ["Lisa", "OK. What time do you close?", "Bien. ¿A qué hora cierran?"], ["Clerk", "At nine p.m.", "A las nueve de la noche."]] },
    check: [["¿Cuánto cuesta el agua?", ["$2", "$3.50", "$9"], 0, "“It's two dollars.”"], ["¿Cuánto cuesta el café?", ["$3.50", "$2", "$5"], 0, "“Three fifty” = 3,50."], ["¿A qué hora cierran?", ["A las 9 p.m.", "A las 7 p.m.", "A las 10 p.m."], 0, "“At nine p.m.”"]],
    teach: [
      { t: "Preguntar un precio: <b>How much is…?</b>", why: "<b>How much</b> = cuánto. Con una cosa: <b>How much is it?</b> Con varias: <b>How much are they?</b>", ex: [["How much is this?", "¿Cuánto cuesta esto?"], ["How much are the apples?", "¿Cuánto cuestan las manzanas?"]], say: "How much is this?" },
      { t: "La hora: <b>at</b> + hora", why: "Para decir <b>a</b> qué hora pasa algo se usa <b>at</b>: “at seven”. En EE. UU. se dice la hora con números: <b>six thirty</b> = 6:30.", ex: [["I get up at six thirty.", "Me levanto a las seis y media."], ["The class is at nine.", "La clase es a las nueve."]], say: "I get up at six thirty." }
    ],
    ask: [
      { k: "What time do you get up?", es: "¿A qué hora te levantas?", need: ["\\bat\\b"], sug: [["I get up at six.", "Me levanto a las seis."], ["At seven thirty.", "A las siete y media."]], fix: "Usa <b>at</b> + la hora: “I get up at six.”", reply: "Wow, that's early!" },
      { k: "What time do you go to bed?", es: "¿A qué hora te acuestas?", need: ["\\bat\\b"], sug: [["I go to bed at eleven.", "Me acuesto a las once."], ["At ten thirty.", "A las diez y media."]], fix: "Usa <b>at</b> + la hora: “I go to bed at eleven.”", reply: "" },
      { k: "You want a coffee. Ask me the price!", es: "Quieres un café. ¡Pregúntame el precio!", need: ["how much"], sug: [["How much is the coffee?", "¿Cuánto cuesta el café?"], ["How much is it?", "¿Cuánto es?"]], fix: "Pregunta con <b>How much is</b>…?: “How much is the coffee?”", reply: "It's three fifty." },
      { k: "What's your phone number?", es: "¿Cuál es tu número de teléfono?", need: ["\\b(zero|one|two|three|four|five|six|seven|eight|nine|oh|\\d)\\b"], sug: [["It's three one five, two four six…", "Es 315 246…"]], fix: "Di los números uno por uno: “It's three one five…”", reply: "Got it, thanks!" }
    ]
  },
  "a1-4": {
    intro: ["Today you describe your day: your routine.", "Hoy describes tu día: tu rutina."],
    scene: { where: "🏃 Dos vecinas en Houston hablan de su rutina", es: "Emma le cuenta a Kate cómo es su día.",
      lines: [["Kate", "You look tired, Emma!", "¡Te ves cansada, Emma!"], ["Emma", "I get up at five every day.", "Me levanto a las cinco todos los días."], ["Kate", "Five? Wow! Why?", "¿A las cinco? ¡Wow! ¿Por qué?"], ["Emma", "I go to the gym, then I take the bus to work.", "Voy al gimnasio y luego tomo el bus al trabajo."], ["Kate", "And in the evening?", "¿Y en la noche?"], ["Emma", "I cook dinner and I go to bed at ten.", "Preparo la cena y me acuesto a las diez."]] },
    check: [["¿A qué hora se levanta Emma?", ["A las 5", "A las 7", "A las 10"], 0, "“I get up at five every day.”"], ["¿Cómo va al trabajo?", ["En bus", "En carro", "Caminando"], 0, "“I take the bus to work.”"], ["¿Qué hace en la noche?", ["Prepara la cena", "Va al gimnasio", "Trabaja"], 0, "“I cook dinner” = preparo la cena."]],
    teach: [
      { t: "Tu rutina: <b>I</b> + verbo (sin cambiarlo)", why: "Para lo que haces siempre se usa el presente simple. Con <b>I</b> (yo) el verbo va tal cual: <b>I work, I cook, I go</b>. No lleva “am”: se dice <b>I work</b>, no “I am work”.", ex: [["I get up at six.", "Me levanto a las seis."], ["I work from home.", "Trabajo desde casa."]], say: "I get up at six and I work from home." },
      { t: "Unir acciones: <b>and</b> y <b>then</b>", why: "<b>and</b> = y (suma dos acciones). <b>then</b> = luego (dice el orden). Así tu rutina suena como una historia y no como frases sueltas.", ex: [["I have breakfast and I go to work.", "Desayuno y voy al trabajo."], ["I go to the gym, then I take a shower.", "Voy al gimnasio y luego me baño."]], say: "I have breakfast, then I go to work." },
      { t: "Presente simple completo: ✅ afirmar · ❌ negar · ❓ preguntar", why: "Las 3 formas con I / you / we / they:<br>✅ <b>I work</b> on Mondays. (trabajo)<br>❌ <b>I don't work</b> on Sundays. (no trabajo) → <b>don't</b> = do not, va ANTES del verbo, y el verbo no cambia.<br>❓ <b>Do you work</b> on Sundays? (¿trabajas…?) → <b>Do</b> va al principio. En español solo subes la voz; en inglés necesitas <b>Do</b>.<br>Respuestas cortas: <b>Yes, I do.</b> / <b>No, I don't.</b>", ex: [["I don't drink coffee.", "No tomo café."], ["Do you work on weekends?", "¿Trabajas los fines de semana?"], ["Yes, I do. / No, I don't.", "Sí. / No."]], say: "I don't work on Sundays. Do you?" }
    ],
    ask: [
      { k: "What do you do in the morning?", es: "¿Qué haces en la mañana?", need: ["\\bi (get up|wake up|have|take|go|drink|eat|make|work|cook|shower)\\b"], sug: [["I get up at six and I have breakfast.", "Me levanto a las seis y desayuno."], ["I drink coffee and I go to work.", "Tomo café y voy al trabajo."]], fix: "Empieza con <b>I</b> + verbo: “I get up at six and I have breakfast.”", reply: "Nice routine!" },
      { k: "How do you go to work?", es: "¿Cómo vas al trabajo?", need: ["\\b(bus|car|walk|drive|train|metro|subway|bike|uber|taxi|home)\\b"], sug: [["I go by bus.", "Voy en bus."], ["I drive to work.", "Manejo al trabajo."], ["I work from home.", "Trabajo desde casa."]], fix: "Usa <b>by</b> + transporte: “I go by bus.” o “I drive.”", reply: "" },
      { k: "What do you do in the evening?", es: "¿Qué haces en la noche?", need: ["\\bi (cook|watch|read|go|have|study|rest|relax|take|make|eat)\\b"], sug: [["I cook dinner and I watch TV.", "Preparo la cena y veo televisión."], ["I study English, then I go to bed.", "Estudio inglés y luego me acuesto."]], fix: "Con <b>I</b> + verbo: “I cook dinner and I watch TV.”", reply: "Sounds relaxing!" },
      { k: "Do you work on Sundays?", es: "¿Trabajas los domingos?", need: ["\\b(yes|no)\\b"], sug: [["No, I don't.", "No."], ["Yes, I do.", "Sí."], ["No, I don't work on Sundays.", "No, no trabajo los domingos."]], fix: "Respuesta corta: “Yes, I <b>do</b>.” / “No, I <b>don't</b>.”", reply: "Nice, a day to rest!" },
      { k: "Tell me something you DON'T do in the morning.", es: "Dime algo que NO haces en la mañana.", need: ["\\b(don't|do not)\\b"], sug: [["I don't drink coffee.", "No tomo café."], ["I don't watch TV in the morning.", "No veo televisión en la mañana."]], fix: "Negativo: <b>I don't</b> + verbo: “I don't drink coffee.”", reply: "" },
      { k: "Now ask me a question about my routine. Start with 'Do you…?'", es: "Ahora hazme una pregunta sobre mi rutina. Empieza con “Do you…?”", need: ["^do you\\b|\\bdo you\\b"], sug: [["Do you work from home?", "¿Trabajas desde casa?"], ["Do you get up early?", "¿Te levantas temprano?"]], fix: "Pregunta: <b>Do you</b> + verbo…? “Do you get up early?”", reply: "Yes, I do! I get up at six." }
    ]
  },
  "a1-5": {
    intro: ["Today you talk about your family and friends.", "Hoy hablas de tu familia y tus amigos."],
    scene: { where: "📱 Mirando fotos en el celular", es: "Kate le muestra a Luis fotos de su familia.",
      lines: [["Kate", "This is my sister, Jenny.", "Esta es mi hermana, Jenny."], ["Luis", "Where does she live?", "¿Dónde vive ella?"], ["Kate", "She lives in Boston. She works in a hospital.", "Vive en Boston. Trabaja en un hospital."], ["Luis", "And who's this?", "¿Y quién es este?"], ["Kate", "That's my dad. He likes golf.", "Ese es mi papá. Le gusta el golf."]] },
    check: [["¿Dónde vive Jenny?", ["En Boston", "En Chicago", "En Miami"], 0, "“She lives in Boston.”"], ["¿Dónde trabaja?", ["En un hospital", "En una escuela", "En un banco"], 0, "“She works in a hospital.”"], ["¿Qué le gusta al papá?", ["El golf", "El fútbol", "Cocinar"], 0, "“He likes golf.”"]],
    teach: [
      { t: "Con <b>he / she</b> el verbo lleva <b>-s</b>", why: "En presente, cuando hablas de <b>una</b> persona (he, she), el verbo lleva <b>-s</b> al final: she live<b>s</b>, he like<b>s</b>, she work<b>s</b>. Con I / you / we / they no lleva. Es la regla que más se olvida.", ex: [["She lives in Boston.", "Ella vive en Boston."], ["He likes golf.", "A él le gusta el golf."]], say: "My sister lives in Boston." },
      { t: "<b>have</b> cambia a <b>has</b>", why: "Con he / she, <b>have</b> no se dice “haves”: se dice <b>has</b>. “She <b>has</b> two kids” = ella tiene dos hijos.", ex: [["She has two kids.", "Ella tiene dos hijos."], ["I have one brother.", "Tengo un hermano."]], say: "She has two kids." },
      { t: "Con he / she: ❌ <b>doesn't</b> · ❓ <b>Does</b>", why: "Con una persona (he / she / it) el ayudante es <b>does</b>, no do. Y como <b>does</b> ya tiene la -s, el verbo vuelve a la base (sin -s):<br>✅ She <b>works</b>. (la -s va en el verbo)<br>❌ She <b>doesn't work</b>. (no “doesn't works”)<br>❓ <b>Does</b> she <b>work</b>? (no “Does she works?”)<br>La -s va en un solo lugar: en el verbo o en does, nunca en los dos.", ex: [["He doesn't like coffee.", "A él no le gusta el café."], ["Does she live in Boston?", "¿Ella vive en Boston?"], ["Yes, she does. / No, she doesn't.", "Sí. / No."]], say: "Does she work here? No, she doesn't." }
    ],
    ask: [
      { k: "Tell me about someone in your family. Where does he or she live?", es: "Háblame de alguien de tu familia. ¿Dónde vive?", need: ["\\b(lives|works|is)\\b"], sug: [["My mother lives in Cali.", "Mi mamá vive en Cali."], ["My brother lives in Spain.", "Mi hermano vive en España."]], fix: "Con he / she el verbo lleva <b>-s</b>: “My mother live<b>s</b> in Cali.”", reply: "Oh, nice!" },
      { k: "What does he or she do?", es: "¿A qué se dedica?", need: ["\\b(works|is an?|'s an?|teaches|studies|has)\\b"], sug: [["She works in a school.", "Trabaja en un colegio."], ["He's a chef.", "Es chef."]], fix: "Con <b>-s</b>: “She work<b>s</b> in a school.” o “He's a chef.”", reply: "" },
      { k: "What does he or she like?", es: "¿Qué le gusta?", need: ["\\blikes\\b|\\bloves\\b"], sug: [["She likes music.", "Le gusta la música."], ["He likes football.", "Le gusta el fútbol."]], fix: "Usa <b>likes</b> con -s: “She like<b>s</b> music.”", reply: "Cool!" },
      { k: "And what doesn't he or she like?", es: "¿Y qué NO le gusta?", need: ["\\b(doesn't|does not)\\b"], sug: [["She doesn't like cold weather.", "No le gusta el frío."], ["He doesn't like vegetables.", "No le gustan las verduras."]], fix: "“She <b>doesn't like</b>…” (sin -s en like)", reply: "Ha! Me neither." },
      { k: "Does your mother live near you?", es: "¿Tu mamá vive cerca de ti?", need: ["\\b(yes|no)\\b"], sug: [["Yes, she does.", "Sí."], ["No, she doesn't. She lives in another city.", "No. Vive en otra ciudad."]], fix: "“Yes, she <b>does</b>.” / “No, she <b>doesn't</b>.”", reply: "" }
    ]
  },
  "a1-6": {
    intro: ["Today: survival English at a café.", "Hoy: inglés para sobrevivir en una cafetería."],
    scene: { where: "☕ Pidiendo en un café de San Francisco", es: "Carlos pide algo para tomar y comer.",
      lines: [["Barista", "Hi! What can I get you?", "¡Hola! ¿Qué te sirvo?"], ["Carlos", "Can I have a latte, please?", "¿Me da un latte, por favor?"], ["Barista", "Sure. Hot or iced?", "Claro. ¿Caliente o con hielo?"], ["Carlos", "Iced, please. And a muffin.", "Con hielo, por favor. Y un muffin."], ["Barista", "That's six fifty.", "Son seis cincuenta."], ["Carlos", "Sorry, can you repeat that?", "Perdón, ¿puede repetir?"], ["Barista", "Six fifty.", "Seis cincuenta."]] },
    check: [["¿Qué pide Carlos para tomar?", ["Un latte con hielo", "Un café caliente", "Un té"], 0, "“A latte… Iced, please.”"], ["¿Qué más pide?", ["Un muffin", "Un sándwich", "Una galleta"], 0, "“And a muffin.”"], ["¿Cuánto paga?", ["$6.50", "$5.60", "$16.50"], 0, "“Six fifty” = 6,50."]],
    teach: [
      { t: "Pedir con amabilidad: <b>Can I have…, please?</b>", why: "Es la forma normal de pedir en EE. UU. <b>Can I have</b> = ¿me da…? Con <b>please</b> al final suena amable. “I want…” suena brusco.", ex: [["Can I have a coffee, please?", "¿Me da un café, por favor?"], ["Can I have the check, please?", "¿Me trae la cuenta, por favor?"]], say: "Can I have a latte, please?" },
      { t: "Cuando no entiendes: <b>Sorry, can you repeat that?</b>", why: "No te quedes callada: pedir que repitan es normal. <b>Can you…?</b> = ¿puede…? También: <b>Can you speak more slowly, please?</b>", ex: [["Sorry, can you repeat that?", "Perdón, ¿puede repetir?"], ["Can you speak more slowly, please?", "¿Puede hablar más despacio, por favor?"]], say: "Sorry, can you repeat that?" }
    ],
    ask: [
      { k: "Hi there! What can I get you?", es: "¡Hola! ¿Qué te sirvo?", need: ["can i (have|get)|i'd like|i would like"], sug: [["Can I have a cappuccino, please?", "¿Me da un capuchino, por favor?"], ["Can I get an iced latte, please?", "¿Me da un latte con hielo, por favor?"]], fix: "Pide con <b>Can I have</b>…, please?: “Can I have a cappuccino, please?”", reply: "Sure!" },
      { k: "Hot or iced?", es: "¿Caliente o con hielo?", need: ["\\b(hot|iced|ice)\\b"], sug: [["Hot, please.", "Caliente, por favor."], ["Iced, please.", "Con hielo, por favor."]], fix: "Solo di cuál y agrega please: “Iced, please.”", reply: "" },
      { k: "Anything else?", es: "¿Algo más?", need: ["\\b(no|that's all|that's it|yes|and an?|a muffin|a sandwich|can i)\\b"], sug: [["No, that's all, thanks.", "No, eso es todo, gracias."], ["Yes, a muffin, please.", "Sí, un muffin, por favor."]], fix: "Si no quieres nada más: “No, that's all, thanks.”", reply: "That's five seventy-five." },
      { k: "That's five seventy-five.", es: "Son cinco setenta y cinco. (Haz como que no entendiste.)", need: ["repeat|again|slowly|sorry|pardon"], sug: [["Sorry, can you repeat that?", "Perdón, ¿puede repetir?"], ["Can you speak more slowly, please?", "¿Puede hablar más despacio, por favor?"]], fix: "Pide que repitan: “Sorry, can you repeat that?”", reply: "Sure! Five seventy-five." }
    ]
  },
  "a1-7": {
    intro: ["Today you describe your home and your neighborhood.", "Hoy describes tu casa y tu barrio."],
    scene: { where: "🏠 Buscando apartamento en Los Ángeles", es: "Nina le cuenta a una amiga sobre su nuevo apartamento.",
      lines: [["Amy", "So, how's the new apartment?", "¿Y qué tal el apartamento nuevo?"], ["Nina", "I love it! There are two bedrooms and there's a big kitchen.", "¡Me encanta! Hay dos habitaciones y hay una cocina grande."], ["Amy", "Is there a park near you?", "¿Hay un parque cerca?"], ["Nina", "Yes, there's a park next to my building.", "Sí, hay un parque al lado de mi edificio."], ["Amy", "And a supermarket?", "¿Y un supermercado?"], ["Nina", "There's one across the street.", "Hay uno al frente."]] },
    check: [["¿Cuántas habitaciones hay?", ["Dos", "Tres", "Una"], 0, "“There are two bedrooms.”"], ["¿Cómo es la cocina?", ["Grande", "Pequeña", "No hay cocina"], 0, "“There's a big kitchen.”"], ["¿Dónde está el parque?", ["Al lado del edificio", "Lejos", "Al frente"], 0, "“next to my building” = al lado de mi edificio."]],
    teach: [
      { t: "“Hay”: <b>there's</b> (uno) / <b>there are</b> (varios)", why: "En español “hay” sirve para todo. En inglés cambia: <b>there's</b> (there is) con una cosa y <b>there are</b> con varias. Para preguntar, se da vuelta: <b>Is there…? / Are there…?</b>", ex: [["There's a park near my house.", "Hay un parque cerca de mi casa."], ["There are two bedrooms.", "Hay dos habitaciones."]], say: "There's a park and there are two supermarkets." },
      { t: "Dónde está algo: <b>next to</b>, <b>across from</b>, <b>near</b>", why: "<b>next to</b> = al lado de · <b>across from</b> = al frente de · <b>near</b> = cerca de. Van antes del lugar.", ex: [["The pharmacy is next to the bank.", "La farmacia está al lado del banco."], ["I live near the beach.", "Vivo cerca de la playa."]], say: "The pharmacy is next to the bank." }
    ],
    ask: [
      { k: "Do you live in a house or an apartment?", es: "¿Vives en una casa o en un apartamento?", need: ["\\b(house|apartment|condo|home)\\b"], sug: [["I live in an apartment.", "Vivo en un apartamento."], ["I live in a house.", "Vivo en una casa."]], fix: "“I live in an apartment.” (an antes de vocal)", reply: "Nice!" },
      { k: "How many bedrooms are there?", es: "¿Cuántas habitaciones hay?", need: ["there( are| is|'s)|\\b(one|two|three|four|\\d)\\b"], sug: [["There are two bedrooms.", "Hay dos habitaciones."], ["There's one bedroom.", "Hay una habitación."]], fix: "Usa <b>there are</b> + número: “There are two bedrooms.”", reply: "" },
      { k: "What's near your home?", es: "¿Qué hay cerca de tu casa?", need: ["there( is|'s| are)"], sug: [["There's a park and a supermarket.", "Hay un parque y un supermercado."], ["There's a pharmacy next to my building.", "Hay una farmacia al lado de mi edificio."]], fix: "Empieza con <b>There's</b>: “There's a park near my house.”", reply: "Sounds like a great neighborhood!" }
    ]
  },
  "a1-8": {
    intro: ["Today you tell what you did yesterday: the past.", "Hoy cuentas lo que hiciste ayer: el pasado."],
    scene: { where: "📞 Una llamada entre amigas en Orlando", es: "Kate le pregunta a Mia qué hizo ayer.",
      lines: [["Kate", "Hey Mia! What did you do yesterday?", "¡Hola Mia! ¿Qué hiciste ayer?"], ["Mia", "I went to the beach with my sister.", "Fui a la playa con mi hermana."], ["Kate", "Nice! Did you have fun?", "¡Qué bien! ¿Te divertiste?"], ["Mia", "Yes! We had lunch there and we walked a lot.", "¡Sí! Almorzamos allá y caminamos mucho."], ["Kate", "And in the evening?", "¿Y en la noche?"], ["Mia", "I was tired, so I watched a movie and went to bed.", "Estaba cansada, así que vi una película y me acosté."]] },
    check: [["¿A dónde fue Mia?", ["A la playa", "Al trabajo", "Al cine"], 0, "“I went to the beach.” went = fui."], ["¿Con quién fue?", ["Con su hermana", "Con su mamá", "Sola"], 0, "“with my sister”"], ["¿Qué hizo en la noche?", ["Vio una película", "Fue a una fiesta", "Cocinó"], 0, "“I watched a movie.”"]],
    teach: [
      { t: "El pasado de los verbos regulares: <b>-ed</b>", why: "Para algo que ya pasó, los verbos regulares llevan <b>-ed</b>: walk → walk<b>ed</b>, watch → watch<b>ed</b>. Es igual para todos (I, she, we): no cambia.", ex: [["I watched a movie.", "Vi una película."], ["We walked a lot.", "Caminamos mucho."]], say: "Yesterday I watched a movie." },
      { t: "Los irregulares más usados", why: "Algunos verbos cambian por completo y se aprenden de memoria: <b>go → went</b> (fui), <b>have → had</b> (tuve / comí), <b>am / is → was</b> (estaba). Para preguntar se usa <b>did</b> y el verbo vuelve a la forma base: <b>What did you do?</b>", ex: [["I went to work.", "Fui al trabajo."], ["I was tired.", "Estaba cansada."]], say: "I went to work and I was tired." },
      { t: "Pasado completo: ❌ <b>didn't</b> · ❓ <b>Did</b>", why: "En pasado el ayudante es <b>did</b> para todos (I, you, she, they). Como <b>did</b> ya dice “pasado”, el verbo vuelve a su forma base:<br>✅ I <b>went</b> to the beach.<br>❌ I <b>didn't go</b> to the beach. (no “didn't went”)<br>❓ <b>Did</b> you <b>go</b> to the beach? (no “Did you went?”)<br>Respuestas: <b>Yes, I did.</b> / <b>No, I didn't.</b> El pasado se marca una sola vez.", ex: [["I didn't work yesterday.", "Ayer no trabajé."], ["Did you have fun?", "¿Te divertiste?"], ["Yes, I did. / No, I didn't.", "Sí. / No."]], say: "I didn't go out. Did you?" }
    ],
    ask: [
      { k: "What did you do yesterday morning?", es: "¿Qué hiciste ayer en la mañana?", need: ["\\b(went|had|got|worked|was|did|made|took|ate|drank|watched|studied|cleaned|walked|cooked|\\w+ed)\\b"], sug: [["I went to work.", "Fui al trabajo."], ["I got up at seven and I had breakfast.", "Me levanté a las siete y desayuné."]], fix: "Usa el pasado: go → <b>went</b>, have → <b>had</b>: “I went to work.”", reply: "Busy morning!" },
      { k: "Who did you have lunch with?", es: "¿Con quién almorzaste?", need: ["\\b(with|alone|had|ate)\\b"], sug: [["I had lunch with a friend.", "Almorcé con una amiga."], ["I had lunch alone.", "Almorcé sola."]], fix: "“I <b>had</b> lunch with…” (had = pasado de have)", reply: "" },
      { k: "How were you in the evening?", es: "¿Cómo estabas en la noche?", need: ["\\b(was|felt)\\b"], sug: [["I was tired.", "Estaba cansada."], ["I was happy.", "Estaba feliz."]], fix: "Usa <b>was</b> (pasado de am): “I was tired.”", reply: "I understand!" },
      { k: "And what did you do at night?", es: "¿Y qué hiciste en la noche?", need: ["\\b(went|watched|had|read|slept|cooked|did|\\w+ed)\\b"], sug: [["I watched a movie and went to bed.", "Vi una película y me acosté."], ["I cooked dinner.", "Preparé la cena."]], fix: "Usa el pasado: “I watch<b>ed</b> a movie and <b>went</b> to bed.”", reply: "Sounds like a good day!" },
      { k: "Did you study English yesterday?", es: "¿Estudiaste inglés ayer?", need: ["\\b(yes|no)\\b"], sug: [["Yes, I did.", "Sí."], ["No, I didn't.", "No."]], fix: "“Yes, I <b>did</b>.” / “No, I <b>didn't</b>.”", reply: "Good! Every day counts." },
      { k: "Tell me something you didn't do yesterday.", es: "Dime algo que NO hiciste ayer.", need: ["\\b(didn't|did not)\\b"], sug: [["I didn't go to the gym.", "No fui al gimnasio."], ["I didn't cook.", "No cociné."]], fix: "“I <b>didn't</b> + verbo base”: “I didn't <b>go</b>” (no “didn't went”)", reply: "That's OK!" },
      { k: "Now ask me about my weekend. Start with 'Did you…?'", es: "Ahora pregúntame por mi fin de semana. Empieza con “Did you…?”", need: ["\\bdid you\\b"], sug: [["Did you have a good weekend?", "¿Tuviste un buen fin de semana?"], ["Did you go out?", "¿Saliste?"]], fix: "“<b>Did you</b> + verbo base…?”: “Did you <b>go</b> out?”", reply: "Yes, I did! I went to the beach." }
    ]
  }
};
