/**
 * Published 2027 campaign platforms, by party code.
 *
 * An entry exists ONLY where the party or its presidential candidate
 * has actually unveiled a 2027 platform and the link was verified
 * live (checked 2026-12-09). The `points` are the headline pledges as
 * reported by the cited source — Evote's summary of the document,
 * never invented promises. Documents from the 2023 cycle are
 * deliberately NOT listed: several 2023 flagbearers have since
 * changed parties (Atiku PDP→ADC, Obi LP→NDC, Kwankwaso now an NDC
 * running mate), so a 2023 manifesto presented as a 2027 platform
 * would mislead voters — the exact failure this platform exists to
 * prevent. Parties without an entry show an honest "not published
 * yet" note on the candidate profile.
 */
export interface PartyManifesto {
  title: string;
  url: string;
  /** 'document' = the manifesto itself; 'coverage' = reputable reporting of its unveiling. */
  kind: 'document' | 'coverage';
  note: string;
  /** Headline pledges, as reported by the source. Shown in-app so voters can read the substance without leaving Evote. */
  points: string[];
}

export const PARTY_MANIFESTOS_2027: Record<string, PartyManifesto> = {
  APC: {
    title: 'Renewed Hope Agenda 2.0: From Reforms to Prosperity',
    url: 'https://thelagostimes.com.ng/2027-security-tops-as-apc-pcc-unveils-4-point-manifesto/',
    kind: 'coverage',
    note: 'Unveiled by the APC Presidential Campaign Council on 10 November 2026. Four pillars: a secure and resilient nation; a better quality and more affordable life; energy, infrastructure and economic growth; and effective, accountable governance.',
    points: [
      'Recruit 28,000 additional military personnel and 50,000 police officers; fully equip four new Army divisions (Makurdi, Ilorin, Jalingo, Benin City)',
      'Halve youth unemployment and the number of out-of-school children by 2031',
      'Deliver 200,000 homes across all 774 local government areas',
      'Raise available electricity generation toward 10,000MW and install seven million new smart meters',
      'Grow the economy at 6% a year and raise non-oil exports to $15bn annually',
      'Attach a baseline, target, cost and responsible official to every commitment, reported through a public delivery tracker',
    ],
  },
  ADC: {
    title: 'The Green Book — ADC Manifesto 2027–2031',
    url: 'https://chronicle.ng/atiku-adc-fuel-subsidy-state-police-tax-cuts/',
    kind: 'coverage',
    note: 'Presented by Atiku Abubakar in Abuja on 8 December 2026, alongside The Orange Book, the party’s code of ethics. Four priorities: ending insecurity, reducing the cost of living, expanding opportunities for Nigerians, and enforcing the rule of law.',
    points: [
      'Restore transparent, production-based subsidies on petrol and diesel, tied strictly to refining in Nigeria',
      'Raise the tax-free income threshold (Atiku put it at ₦2 million a year) and simplify the tax system',
      'Introduce federal, state and community policing, with states holding operational control',
      'Classify banditry and kidnapping as terrorism, tried in special terrorism courts',
      'Implement the Oronsaye Report within the first 100 days; digitise public services; publish quarterly revenue and spending reports',
      'Declare a national emergency on out-of-school children and address it within the first 100 days',
      'Create an independent National Prosecution Service, a Public Defender’s Office and an Electoral Offences Commission; make electronic transmission of results mandatory',
    ],
  },
  NDC: {
    title: 'The Obi-Kwankwaso Plan for Government, 2027–2031: A New and Productive Nigeria Is Possible, and Nigeria Will Be OK',
    url: 'https://punchng.com/manifesto-obi-kwankwaso-pledge-cheaper-fuel-single-term/',
    kind: 'coverage',
    note: 'An 80-page manifesto unveiled by Peter Obi and his running mate Rabiu Kwankwaso on 8 December 2026, built on 12 policy pillars. The ticket pledges to serve one single four-year term.',
    points: [
      'Grow GDP by more than 10% a year and bring inflation to single digits',
      'Deliver more than 10,000MW of reliable electricity by 2031',
      'Raise manufacturing to 15% of GDP and non-oil exports to at least $12bn by 2031',
      'Establish state police with safeguards, moving toward one police officer for every 450 citizens',
      'Halve the number of out-of-school children within two years; raise education spending to at least 12% of the federal budget by 2031',
      'Cut food inflation to single digits; expand irrigation to one million hectares',
      'Cut the salaries, allowances, convoys and foreign trips of the president, vice-president and political appointees from the first day in office',
    ],
  },
  SDP: {
    title: 'Farewell to Poverty and Insecurity',
    url: 'https://www.adewoleadebayo.com/manifesto',
    kind: 'document',
    note: 'The 138-page manifesto of the SDP presidential candidate, Prince Adewole Adebayo, published on his official campaign site and unveiled as the SDP’s 2027–2031 blueprint. It is organised around twelve presidential missions, each with a lead institution, quarterly milestones and a public dashboard.',
    points: [
      'Five-point agenda: clean, accountable government; higher productivity; transparent market rules; an independent judiciary; full employment',
      'Four functional refineries, with petrol at not more than ₦200 per litre',
      'Electricity generation planned up to 75,000MW in the long term',
      'A target of 30 million jobs in four years',
      'A delivery framework with named institutions, quarterly milestones and a public performance dashboard',
    ],
  },
  APM: {
    title: 'The Reset Agenda 2027',
    url: 'https://seyimakinde.com/wp-content/uploads/2026/11/APM-RESET-AGENDA-NEW.pdf',
    kind: 'document',
    note: 'Governor Seyi Makinde’s manifesto as the APM presidential candidate, unveiled in Abuja on 4 November 2026. Four pillars: the economy, security, education and a socio-political settlement. The full document (PDF) is linked here.',
    points: [
      'Bring the fiscal deficit within 3% of GDP by the third year; cut debt-service-to-revenue to no more than 50%',
      'A Domestic Energy Value Credit sharing oil revenue above the budget benchmark directly with Nigerians',
      'Decentralise security, including state police, stronger intelligence and early-warning systems',
      'A National Foundational Learning Guarantee: literacy and numeracy for every child by the end of Primary Three',
      'Publish a quarterly Public Delivery Scorecard for every promise — milestone, responsible institution, status and evidence',
      'Makinde pledges to serve one single four-year term',
    ],
  },
  AAC: {
    title: 'Revolutionary Justice and Equal Rights — the Sowore 2027 Programme',
    url: 'https://theabujapost.com.ng/sowore-unveils-2027-agenda-promises-n500000-wage-free-education/',
    kind: 'coverage',
    note: 'A 10-point programme unveiled by the AAC presidential candidate, Omoyele Sowore, for the 2027 elections, built on what he calls revolutionary justice and equal rights.',
    points: [
      'A ₦500,000 monthly living minimum wage',
      'Restore petrol and electricity subsidies',
      '24-hour electricity supply',
      'Free education at all levels, with study grants replacing student loans',
      'One million public mixed-income homes, and tenancy reform to end multi-year advance rent',
      'Universal healthcare treated as a right',
      'Technology-driven security — drones, AI and advanced intelligence — with better pay and welfare for security personnel',
      'Track public funds on the blockchain and recover stolen public funds',
    ],
  },
  PRP: {
    title: 'The Duke Agenda (unveiled at the PRP ticket presentation)',
    url: 'https://von.gov.ng/2027-donald-duke-accepts-prp-presidential-ticket-unveils-agenda/',
    kind: 'coverage',
    note: 'Donald Duke unveiled these priorities when he accepted the PRP presidential ticket, as reported by Voice of Nigeria. The PRP has not published a standalone manifesto document; this is the agenda the candidate stated publicly.',
    points: [
      'Security first: stronger intelligence gathering and community-based policing',
      'Produce what Nigeria needs: support local production, farmers’ credit and guaranteed markets instead of imports',
      'Invest in education, healthcare, infrastructure and the justice system',
      'Free, compulsory education up to senior secondary level, and universal health coverage',
      'Lower interest rates and energy costs so businesses can grow',
      'Judge government by one measure: the productivity of its people in a safe and orderly environment',
    ],
  },
};

export function getPartyManifesto(partyCode: string): PartyManifesto | undefined {
  return PARTY_MANIFESTOS_2027[partyCode];
}
