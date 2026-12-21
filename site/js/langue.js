// La langue de la page, lue sur <html lang>. Les deux accueils (/ et /en/)
// partagent les mêmes scripts : chaque texte y est écrit dans les deux
// langues, côte à côte, pour qu’une retouche ne laisse pas l’autre en arrière.

export const ANGLAIS = document.documentElement.lang === "en";

/** Le texte dans la langue de la page. */
export const tr = (fr, en) => (ANGLAIS ? en : fr);

const NB = "\u00a0";

/** Un texte entre guillemets : « … » ou “…”. */
export const entreGuillemets = (texte) => tr(`«${NB}${texte}${NB}»`, `“${texte}”`);

/** Un pourcentage : « 40 % » ou “40%”. */
export const pourCent = (v) => tr(`${v}${NB}%`, `${v}%`);
