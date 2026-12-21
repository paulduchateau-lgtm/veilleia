/**
 * Jeu de pertinence : requêtes métier formulées comme un consultant, et fiches attendues.
 * `top` : au moins une des fiches doit apparaître dans les `k` premiers résultats (défaut 3).
 * `all` : toutes ces fiches doivent figurer dans les résultats (rappel).
 * `semanticOnly` : requête sans terme commun avec les fiches attendues (teste le sémantique).
 */
export interface RelevanceCase {
  q: string;
  top: string[];
  k?: number;
  all?: string[];
  maxResults?: number;
  semanticOnly?: boolean;
  textOnlyOk?: boolean;
}

const id = (n: number) => `SYN-UC-${String(n).padStart(3, "0")}`;

export const RELEVANCE_CASES: RelevanceCase[] = [
  { q: "Mon client reçoit des centaines de commandes par mail et doit les ressaisir dans son ERP", top: [id(3), id(4)], all: [id(3), id(4), id(5)], maxResults: 15 },
  { q: "Comment réduire le temps passé par les équipes financières à contrôler les factures ?", top: [id(1), id(2)], all: [id(1), id(2)] },
  { q: "Je cherche des cas d'usage IA pour une entreprise industrielle de 200 salariés", top: [id(6), id(7), id(8), id(1), id(28)], k: 5 },
  { q: "Quels usages IA sont possibles avec des données peu structurées ?", top: [id(1), id(2), id(3), id(4), id(11), id(12), id(14), id(15), id(26)], k: 5 },
  { q: "Je prépare un rendez-vous avec un directeur supply chain", top: [id(16), id(17), id(20), id(21)], k: 5 },
  { q: "Quels cas d'usage permettent d'augmenter un ERP sans le remplacer ?", top: [id(22), id(3), id(1)], k: 5 },
  { q: "three-way match", top: [id(1)], k: 1 },
  { q: "Fonderies du Ried", top: [id(1)], k: 1, textOnlyOk: true },
  { q: "computer vision", top: [id(6), id(7)], all: [id(6), id(7)] },
  { q: "maintenace prédictve", top: [id(8), id(10)], textOnlyOk: true },
  { q: "predictive maintenance on rolling stock", top: [id(10)], k: 3 },
  { q: "les machines tombent en panne sans prévenir et l'arrêt de production coûte cher", top: [id(8), id(10)], k: 3 },
  { q: "les infirmières perdent du temps à chercher le bon protocole", top: [id(11)], k: 2, semanticOnly: true },
  { q: "trop d'e-mails clients arrivent dans une boîte commune et personne ne sait qui doit répondre", top: [id(14), id(15)], k: 3 },
  { q: "anticiper les ventes pour éviter les ruptures en magasin", top: [id(17), id(16)], k: 2 },
  { q: "réduire les kilomètres parcourus par les camions de livraison", top: [id(20), id(21)], k: 2 },
  { q: "la clôture comptable prend trop de temps à cause des écarts à justifier", top: [id(18), id(19)], k: 2 },
  { q: "repérer les clauses dangereuses dans les contrats d'achat", top: [id(26)], k: 2 },
  { q: "agence d'intérim submergée de CV", top: [id(24)], k: 2 },
  { q: "techniciens terrain qui rédigent leurs rapports le soir", top: [id(30)], k: 3 },
  { q: "help sales reps prepare client meetings", top: [id(28), id(29)], k: 3 },
  { q: "automatiser l'écriture des tests logiciels", top: [id(31)], k: 2 },
];

/** Fiches qui ne doivent jamais remonter (non publiées). */
export const NEVER_RETURNED = [id(23), id(25), id(27), id(32)];
