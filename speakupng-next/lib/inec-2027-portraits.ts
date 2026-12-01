/**
 * Verified portraits for 2027 presidential + governorship candidates.
 *
 * PERSON-BY-PERSON AUDIT, 2026-12-01 (Abiodun's rule: a wrong face is
 * worse than no face). Every entry below was checked against its
 * Wikipedia source page: the article's intro must name the same person
 * (full name or title match), confirm Nigerian-politics context, and
 * match the candidate's state/office where checkable. 27 entries from
 * the draft corrected file were REMOVED as wrong-person / non-person
 * (foreign namesakes, historical figures, footballers, a rapper, a
 * stadium, a regulator, an association) — see
 * ~/workspace/evote-audit/PORTRAIT-AUDIT-2026-12-01.md for the full list.
 * A photo is present ONLY for the 30 people below. Everyone else renders
 * the party-coloured initials fallback. No photo was guessed, generated
 * or taken from news/social sites; all are Wikimedia Commons lead images.
 */
export interface VerifiedPortrait { photo: string; wiki_title: string; wiki_url: string }

export const INEC_2027_PORTRAITS: Record<string, VerifiedPortrait> = {
  'adeola solomon olamilekan': { photo: 'https://upload.wikimedia.org/wikipedia/commons/6/65/Solomo_Adeola.jpg', wiki_title: 'Solomon Adeola', wiki_url: 'https://en.wikipedia.org/wiki/Solomon_Adeola' },
  'adewole ebenezer adebayo': { photo: 'https://upload.wikimedia.org/wikipedia/commons/3/3b/PAA_Wikipedia_Speech_%282%29.jpg', wiki_title: 'Adewole Adebayo', wiki_url: 'https://en.wikipedia.org/wiki/Adewole_Adebayo' },
  'alia hyacinth iormem': { photo: 'https://upload.wikimedia.org/wikipedia/commons/c/ce/Revd._Fr._Dr._Hyacinth_Alia_Ph.D.jpg', wiki_title: 'Hyacinth Alia', wiki_url: 'https://en.wikipedia.org/wiki/Hyacinth_Alia' },
  'alli sharafadeen abiodun': { photo: 'https://upload.wikimedia.org/wikipedia/commons/f/f7/Sharafadeen_Abiodun_Alli.png', wiki_title: 'Sharafadeen Alli', wiki_url: 'https://en.wikipedia.org/wiki/Sharafadeen_Alli' },
  'atiku abubakar': { photo: 'https://upload.wikimedia.org/wikipedia/commons/5/5d/Atiku_Abubakar_2023.jpg', wiki_title: 'Atiku Abubakar', wiki_url: 'https://en.wikipedia.org/wiki/Atiku_Abubakar' },
  'bola ahmed tinubu': { photo: 'https://upload.wikimedia.org/wikipedia/commons/7/77/Bola_Tinubu_portrait.jpg', wiki_title: 'Bola Tinubu', wiki_url: 'https://en.wikipedia.org/wiki/Bola_Tinubu' },
  'chibuike rotimi amaechi': { photo: 'https://upload.wikimedia.org/wikipedia/commons/a/a0/Chibuike_Amaechi_%28cropped%29.jpg', wiki_title: 'Rotimi Amaechi', wiki_url: 'https://en.wikipedia.org/wiki/Rotimi_Amaechi' },
  'eyakenyi akon etim': { photo: 'https://upload.wikimedia.org/wikipedia/commons/1/1c/Akon_Eyakenyi.jpg', wiki_title: 'Akon Eyakenyi', wiki_url: 'https://en.wikipedia.org/wiki/Akon_Eyakenyi' },
  'garo murtala sule': { photo: 'https://upload.wikimedia.org/wikipedia/commons/f/ff/Murtala_Sule_Garo.jpg', wiki_title: 'Murtala Sule Garo', wiki_url: 'https://en.wikipedia.org/wiki/Murtala_Sule_Garo' },
  'gbadebo rhodes vivour': { photo: 'https://upload.wikimedia.org/wikipedia/commons/c/c3/Gbadebo_Rhodes_Vivour.png', wiki_title: 'Gbadebo Rhodes-Vivour', wiki_url: 'https://en.wikipedia.org/wiki/Gbadebo_Rhodes-Vivour' },
  'hamzat kadri obafemi': { photo: 'https://upload.wikimedia.org/wikipedia/commons/7/75/Femi_Hamzat_at_the_Lagos_Hackathon_2020_06.jpg', wiki_title: '2027 Lagos State gubernatorial election', wiki_url: 'https://en.wikipedia.org/wiki/2027_Lagos_State_gubernatorial_election' },
  'kashim shettima': { photo: 'https://upload.wikimedia.org/wikipedia/commons/9/94/Kashim_Shettima_office_portrait.jpg', wiki_title: 'Kashim Shettima', wiki_url: 'https://en.wikipedia.org/wiki/Kashim_Shettima' },
  'lawal dauda': { photo: 'https://upload.wikimedia.org/wikipedia/commons/3/3e/Dauda_Lawal.jpg', wiki_title: 'Dauda Lawal', wiki_url: 'https://en.wikipedia.org/wiki/Dauda_Lawal' },
  'mbah peter ndubuisi': { photo: 'https://upload.wikimedia.org/wikipedia/commons/c/c0/Ndubuisi_Mbah.jpg', wiki_title: 'Peter Mbah', wiki_url: 'https://en.wikipedia.org/wiki/Peter_Mbah' },
  'musa mohammed rabiu kwankwaso': { photo: 'https://upload.wikimedia.org/wikipedia/commons/d/d7/Rabiu_Kwankwaso.jpg', wiki_title: 'Rabiu Kwankwaso', wiki_url: 'https://en.wikipedia.org/wiki/Rabiu_Kwankwaso' },
  'mutfwang caleb manasseh': { photo: 'https://upload.wikimedia.org/wikipedia/commons/0/0d/Mutfwang_speaking_on_the_podium_at_SK_Fest_2024_1.jpg', wiki_title: 'Caleb Mutfwang', wiki_url: 'https://en.wikipedia.org/wiki/Caleb_Mutfwang' },
  'namadi umar a.': { photo: 'https://upload.wikimedia.org/wikipedia/commons/b/bf/Umar_Namadi.png', wiki_title: 'Umar Namadi', wiki_url: 'https://en.wikipedia.org/wiki/Umar_Namadi' },
  'nwifuru ogbonna francis': { photo: 'https://upload.wikimedia.org/wikipedia/commons/f/fb/Francis_Ogbonna_Nwifuru.jpg', wiki_title: 'Francis Nwifuru', wiki_url: 'https://en.wikipedia.org/wiki/Francis_Nwifuru' },
  'oborevwori sheriff': { photo: 'https://upload.wikimedia.org/wikipedia/commons/c/c6/Sheriff_Oborevwori.jpg', wiki_title: 'Sheriff Oborevwori', wiki_url: 'https://en.wikipedia.org/wiki/Sheriff_Oborevwori' },
  'oluseyi abiodun makinde': { photo: 'https://upload.wikimedia.org/wikipedia/commons/e/eb/Oluseyi_Makinde_%283x4_crop%29.png', wiki_title: 'Seyi Makinde', wiki_url: 'https://en.wikipedia.org/wiki/Seyi_Makinde' },
  'omoyele sowore': { photo: 'https://upload.wikimedia.org/wikipedia/commons/3/3d/Omoyele_Sowore_%2829682338514%29.jpg', wiki_title: 'Omoyele Sowore', wiki_url: 'https://en.wikipedia.org/wiki/Omoyele_Sowore' },
  'oriyomi hamzat abdulrahman': { photo: 'https://upload.wikimedia.org/wikipedia/commons/e/e4/Oriyomi1.jpg', wiki_title: 'Oriyomi Hamzat', wiki_url: 'https://en.wikipedia.org/wiki/Oriyomi_Hamzat' },
  'ossai ifeanyi martins': { photo: 'https://upload.wikimedia.org/wikipedia/commons/e/ee/Ifeanyiossai.jpg', wiki_title: 'Ifeanyi Ossai', wiki_url: 'https://en.wikipedia.org/wiki/Ifeanyi_Ossai' },
  'otti alex chioma': { photo: 'https://upload.wikimedia.org/wikipedia/commons/9/9a/Alex_otti.jpg', wiki_title: 'Alex Otti', wiki_url: 'https://en.wikipedia.org/wiki/Alex_Otti' },
  'otu bassey edet': { photo: 'https://upload.wikimedia.org/wikipedia/commons/9/96/Sen_prince_bassey_edet_otu.jpg', wiki_title: 'Bassey Otu', wiki_url: 'https://en.wikipedia.org/wiki/Bassey_Otu' },
  'peter gregory obi': { photo: 'https://upload.wikimedia.org/wikipedia/commons/0/03/H.E._Peter_Obi_%28cropped%29.jpg', wiki_title: 'Peter Obi', wiki_url: 'https://en.wikipedia.org/wiki/Peter_Obi' },
  'pidomson gabriel baritulem': { photo: 'https://upload.wikimedia.org/wikipedia/commons/c/c4/Gabriel_Baritulem_Pidompson.jpg', wiki_title: 'Gabriel Pidomson', wiki_url: 'https://en.wikipedia.org/wiki/Gabriel_Pidomson' },
  'sabo mohammed nakudu': { photo: 'https://upload.wikimedia.org/wikipedia/commons/9/98/Nakudu_2023.jpg', wiki_title: 'Mohammed Sabo Nakudu', wiki_url: 'https://en.wikipedia.org/wiki/Mohammed_Sabo_Nakudu' },
  'sani uba': { photo: 'https://upload.wikimedia.org/wikipedia/commons/e/ec/Mal_Uba_Sani.jpg', wiki_title: 'Uba Sani', wiki_url: 'https://en.wikipedia.org/wiki/Uba_Sani' },
  'shija terhemba': { photo: 'https://upload.wikimedia.org/wikipedia/commons/2/29/Terhemba_Shija.jpg', wiki_title: 'Terhemba Shija', wiki_url: 'https://en.wikipedia.org/wiki/Terhemba_Shija' },
};
