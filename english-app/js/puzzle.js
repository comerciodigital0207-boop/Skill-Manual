// 🧩 Rompecabezas: el inglés armado por piezas de colores, un paso a la vez.
// Cada frase: [español, [[palabra, tipo], ...], [órdenes alternativos válidos]]
window.PUZZLE_PIECES = {
  Q: ["Pregunta", "#ec4899"], A: ["Ayudante", "#f59e0b"], S: ["¿Quién?", "#3b82f6"], V: ["Verbo", "#22c55e"],
  O: ["¿Qué?", "#a855f7"], L: ["¿Dónde?", "#14b8a6"], T: ["¿Cuándo?", "#64748b"], C: ["Conector", "#eab308"]
};
window.PUZZLE = [
  { t: "¿Quién? + Verbo", rule: "En inglés <b>siempre</b> va primero <b>¿Quién?</b> y después el <b>Verbo</b>. El ¿Quién? nunca se quita: en español decimos “trabajo”, en inglés hay que decir <b>I work</b>.",
    ex: [["I", "S"], ["work", "V"]],
    items: [["Yo trabajo.", [["I", "S"], ["work", "V"]]], ["Nosotros comemos.", [["We", "S"], ["eat", "V"]]], ["Ellos bailan.", [["They", "S"], ["dance", "V"]]], ["Tú cantas.", [["You", "S"], ["sing", "V"]]]] },
  { t: "+ ¿Qué?", rule: "Después del Verbo va <b>¿Qué?</b>: la cosa. ¿Qué tomo? → café.",
    ex: [["I", "S"], ["drink", "V"], ["coffee", "O"]],
    items: [["Yo tomo café.", [["I", "S"], ["drink", "V"], ["coffee", "O"]]], ["Nosotros vemos películas.", [["We", "S"], ["watch", "V"], ["movies", "O"]]], ["Tú hablas inglés.", [["You", "S"], ["speak", "V"], ["English", "O"]]], ["Ellos juegan fútbol.", [["They", "S"], ["play", "V"], ["soccer", "O"]]], ["Yo cocino la cena.", [["I", "S"], ["cook", "V"], ["dinner", "O"]]]] },
  { t: "+ ¿Dónde? + ¿Cuándo?", rule: "Al final van <b>¿Dónde?</b> y después <b>¿Cuándo?</b>. Primero el lugar, último el tiempo.",
    ex: [["I", "S"], ["drink", "V"], ["coffee", "O"], ["at home", "L"], ["every day", "T"]],
    items: [["Yo tomo café en casa todos los días.", [["I", "S"], ["drink", "V"], ["coffee", "O"], ["at home", "L"], ["every day", "T"]]], ["Nosotros trabajamos en una oficina los lunes.", [["We", "S"], ["work", "V"], ["in an office", "L"], ["on Mondays", "T"]]], ["Yo estudio inglés en la noche.", [["I", "S"], ["study", "V"], ["English", "O"], ["at night", "T"]]], ["Ellos juegan fútbol en el parque los sábados.", [["They", "S"], ["play", "V"], ["soccer", "O"], ["in the park", "L"], ["on Saturdays", "T"]]]] },
  { t: "Decir NO: don't", rule: "Para decir NO, pon el <b>Ayudante don't</b> justo antes del Verbo. El verbo <b>no cambia</b>.",
    ex: [["I", "S"], ["don't", "A"], ["drink", "V"], ["coffee", "O"]],
    items: [["Yo no tomo café.", [["I", "S"], ["don't", "A"], ["drink", "V"], ["coffee", "O"]]], ["Nosotros no trabajamos los domingos.", [["We", "S"], ["don't", "A"], ["work", "V"], ["on Sundays", "T"]]], ["Ellos no hablan inglés.", [["They", "S"], ["don't", "A"], ["speak", "V"], ["English", "O"]]], ["Yo no como carne.", [["I", "S"], ["don't", "A"], ["eat", "V"], ["meat", "O"]]]] },
  { t: "Preguntar: Do salta adelante", rule: "Para preguntar, el <b>Ayudante Do</b> salta al <b>principio</b>, antes de ¿Quién?. Lo demás queda igual.",
    ex: [["Do", "A"], ["you", "S"], ["drink", "V"], ["coffee", "O"]],
    items: [["¿Tú tomas café?", [["Do", "A"], ["you", "S"], ["drink", "V"], ["coffee", "O"]]], ["¿Ellos hablan inglés?", [["Do", "A"], ["they", "S"], ["speak", "V"], ["English", "O"]]], ["¿Tú trabajas los sábados?", [["Do", "A"], ["you", "S"], ["work", "V"], ["on Saturdays", "T"]]], ["¿Ustedes viven aquí?", [["Do", "A"], ["you", "S"], ["live", "V"], ["here", "L"]]]] },
  { t: "Con he / she: la -s", rule: "Con <b>he, she</b> el verbo lleva <b>-s</b>: she work<b>s</b>. Si hay Ayudante, la -s se pasa a él (<b>does / doesn't</b>) y el verbo queda sin -s. La -s va en un solo lugar.",
    ex: [["She", "S"], ["works", "V"], ["in a hospital", "L"]],
    items: [["Ella trabaja en un hospital.", [["She", "S"], ["works", "V"], ["in a hospital", "L"]]], ["Él no toma café.", [["He", "S"], ["doesn't", "A"], ["drink", "V"], ["coffee", "O"]]], ["¿Ella habla inglés?", [["Does", "A"], ["she", "S"], ["speak", "V"], ["English", "O"]]], ["Mi mamá cocina los domingos.", [["My mom", "S"], ["cooks", "V"], ["on Sundays", "T"]]]] },
  { t: "Pasado: did", rule: "En pasado el verbo cambia: work → <b>worked</b>, go → <b>went</b>. Para NO y para preguntar, el pasado lo carga el Ayudante <b>did</b>, y el verbo vuelve a su forma normal.",
    ex: [["I", "S"], ["didn't", "A"], ["eat", "V"], ["meat", "O"]],
    items: [["Yo trabajé ayer.", [["I", "S"], ["worked", "V"], ["yesterday", "T"]]], ["Nosotros fuimos al parque.", [["We", "S"], ["went", "V"], ["to the park", "L"]]], ["Yo no comí carne.", [["I", "S"], ["didn't", "A"], ["eat", "V"], ["meat", "O"]]], ["¿Tú viste la película?", [["Did", "A"], ["you", "S"], ["watch", "V"], ["the movie", "O"]]], ["Ella no vino ayer.", [["She", "S"], ["didn't", "A"], ["come", "V"], ["yesterday", "T"]]]] },
  { t: "Preguntas con What, Where…", rule: "La palabra de <b>Pregunta</b> (What, Where, When…) va <b>primero</b>. Después, igual que una pregunta normal: Ayudante + ¿Quién? + Verbo.",
    ex: [["Where", "Q"], ["do", "A"], ["you", "S"], ["live", "V"]],
    items: [["¿Qué tomas?", [["What", "Q"], ["do", "A"], ["you", "S"], ["drink", "V"]]], ["¿Dónde vives?", [["Where", "Q"], ["do", "A"], ["you", "S"], ["live", "V"]]], ["¿Qué hiciste ayer?", [["What", "Q"], ["did", "A"], ["you", "S"], ["do", "V"], ["yesterday", "T"]]], ["¿A qué hora trabajas?", [["What time", "Q"], ["do", "A"], ["you", "S"], ["work", "V"]]], ["¿Dónde trabaja ella?", [["Where", "Q"], ["does", "A"], ["she", "S"], ["work", "V"]]]] },
  { t: "Dos verbos: like to…", rule: "Si van dos verbos seguidos, el segundo lleva <b>to</b>: I like <b>to dance</b>. Ese “to + verbo” es el <b>¿Qué?</b>: ¿qué te gusta? → bailar.",
    ex: [["I", "S"], ["like", "V"], ["to dance", "O"]],
    items: [["Me gusta bailar.", [["I", "S"], ["like", "V"], ["to dance", "O"]]], ["Quiero aprender inglés.", [["I", "S"], ["want", "V"], ["to learn English", "O"]]], ["Ella necesita trabajar mañana.", [["She", "S"], ["needs", "V"], ["to work", "O"], ["tomorrow", "T"]]], ["¿Qué te gusta hacer?", [["What", "Q"], ["do", "A"], ["you", "S"], ["like", "V"], ["to do", "O"]]], ["No quiero cocinar hoy.", [["I", "S"], ["don't", "A"], ["want", "V"], ["to cook", "O"], ["today", "T"]]]] },
  { t: "Unir dos oraciones: el bloque", rule: "El <b>Conector</b> (because, when, while…) se pega a una oración completa y forman un <b>bloque</b>. Cada oración tiene su propio ¿Quién? + Verbo.",
    ex: [["I", "S"], ["stayed", "V"], ["home", "L"], ["because", "C"], ["I", "S"], ["was", "V"], ["tired", "O"]],
    items: [["Me quedé en casa porque estaba cansada.", [["I", "S"], ["stayed", "V"], ["home", "L"], ["because", "C"], ["I", "S"], ["was", "V"], ["tired", "O"]]], ["Tomo café cuando trabajo.", [["I", "S"], ["drink", "V"], ["coffee", "O"], ["when", "C"], ["I", "S"], ["work", "V"]], ["when I work I drink coffee"]], ["Escucho música mientras cocino.", [["I", "S"], ["listen", "V"], ["to music", "O"], ["while", "C"], ["I", "S"], ["cook", "V"]], ["while I cook I listen to music"]], ["Ella está feliz porque es viernes.", [["She", "S"], ["is", "V"], ["happy", "O"], ["because", "C"], ["it", "S"], ["is", "V"], ["Friday", "O"]]]] }
];
