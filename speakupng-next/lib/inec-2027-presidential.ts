/**
 * INEC Final List of Presidential Candidates — Jan 2027 elections.
 *
 * Source (authoritative, provided by the site owner 2026-12-01):
 * https://www.inecnigeria.org/documents/uploads/2026/10/b5af9099-864c-4d5e-924d-e1a2c771c529-final-list-presidential.pdf
 * Signed: Rose Oriaran-Anthony, Secretary, INEC.
 *
 * This list overrides party announcements, faction claims and news
 * summaries wherever they differ. Example: PRP running mate in the
 * INEC PDF is Mohammed Sule, not Kabiru Rabiu as some news lists said.
 *
 * SN 1 in the PDF is marked "COURT ORDER" and its party/candidate
 * were not legible in the document — it is deliberately NOT listed
 * here. Do not invent it. Add it only after a visual check of p.1.
 *
 * Parties/candidates from 2023 that are NOT on this list (e.g. Peter
 * Obi on Labour Party, Atiku Abubakar on PDP, Rabiu Kwankwaso on
 * NNPP) must not be shown as 2027 presidential tickets.
 */
export const INEC_2027_SOURCE_URL =
  'https://www.inecnigeria.org/documents/uploads/2026/10/b5af9099-864c-4d5e-924d-e1a2c771c529-final-list-presidential.pdf';

export interface InecTicket {
  party_code: string;
  party: string;
  candidate_name: string;
  running_mate: string;
  candidate_age: number;
  running_mate_age: number;
}

export const INEC_2027_PRESIDENTIAL: InecTicket[] = [
  { party_code: 'AA', party: 'Action Alliance', candidate_name: 'Rufai Adekunle Omo-Aje', running_mate: 'Shehu Hussaini', candidate_age: 71, running_mate_age: 56 },
  { party_code: 'AAC', party: 'African Action Congress', candidate_name: 'Omoyele Sowore', running_mate: 'Haruna Garba Magashi', candidate_age: 55, running_mate_age: 49 },
  { party_code: 'ADC', party: 'African Democratic Congress', candidate_name: 'Atiku Abubakar', running_mate: 'Chibuike Rotimi Amaechi', candidate_age: 79, running_mate_age: 61 },
  { party_code: 'ADP', party: 'Action Democratic Party', candidate_name: 'Aliyu Abbas-Bin', running_mate: 'Chinazam Ike', candidate_age: 44, running_mate_age: 50 },
  { party_code: 'APC', party: 'All Progressives Congress', candidate_name: 'Bola Ahmed Tinubu', running_mate: 'Kashim Shettima', candidate_age: 74, running_mate_age: 59 },
  { party_code: 'APM', party: 'Allied Peoples Movement', candidate_name: 'Oluseyi Abiodun Makinde', running_mate: 'Musa Lawal Daura', candidate_age: 58, running_mate_age: 73 },
  { party_code: 'APP', party: 'Action Peoples Party', candidate_name: 'Kabiru Yusuf', running_mate: 'Peace Egobia Ofordile', candidate_age: 54, running_mate_age: 47 },
  { party_code: 'BP', party: 'Boot Party', candidate_name: 'Sunday Adenuga', running_mate: 'Usman Turaki Mustapha', candidate_age: 52, running_mate_age: 40 },
  { party_code: 'DLA', party: 'Democratic Leadership Alliance', candidate_name: 'Moses Olusoji Adebisi', running_mate: 'Nafisat Usaku Abubakar', candidate_age: 35, running_mate_age: 35 },
  { party_code: 'LP', party: 'Labour Party', candidate_name: 'Sunday Chibuzo Okereke', running_mate: 'Hajja Bintu Konto', candidate_age: 43, running_mate_age: 54 },
  { party_code: 'NDC', party: 'Nigeria Democratic Congress', candidate_name: 'Peter Gregory Obi', running_mate: 'Musa Mohammed Rabiu Kwankwaso', candidate_age: 65, running_mate_age: 69 },
  { party_code: 'NDP', party: 'National Democratic Party', candidate_name: 'Ada Elizabeth Fredrick Okwori', running_mate: 'Uchenna Anthony Chukwuemeka', candidate_age: 48, running_mate_age: 48 },
  { party_code: 'NRM', party: 'National Rescue Movement', candidate_name: 'Nkem Esther Okereke', running_mate: 'Nasir Muhammed Sulaiman', candidate_age: 43, running_mate_age: 35 },
  { party_code: 'PDP', party: 'Peoples Democratic Party', candidate_name: 'Sandy Ojang Onor', running_mate: 'Babangida Umaru', candidate_age: 60, running_mate_age: 61 },
  { party_code: 'PRP', party: "People's Redemption Party", candidate_name: 'Donald Duke', running_mate: 'Mohammed Sule', candidate_age: 64, running_mate_age: 70 },
  { party_code: 'SDP', party: 'Social Democratic Party', candidate_name: 'Adewole Ebenezer Adebayo', running_mate: 'Usman Muhammed Bugaje', candidate_age: 54, running_mate_age: 74 },
  { party_code: 'YPP', party: 'Young Progressives Party', candidate_name: 'Peter Ada Agada', running_mate: 'Patience Ndidi Key', candidate_age: 54, running_mate_age: 52 },
  { party_code: 'ZLP', party: 'Zenith Labour Party', candidate_name: 'Daniel Daberechukwu Nwanyanwu', running_mate: 'Khalid Hassan', candidate_age: 66, running_mate_age: 37 },
];
