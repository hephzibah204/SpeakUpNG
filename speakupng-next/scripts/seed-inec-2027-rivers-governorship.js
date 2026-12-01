/**
 * Seeds INEC-confirmed 2027 Rivers State governorship candidates.
 * Source: https://www.inecnigeria.org/documents/uploads/2026/10/81d476df-5101-426b-af72-8e493dba1cb2-final-list-rivers-governorship.pdf
 * Signed: Rose Oriaran-Anthony, Secretary, INEC.
 * Deletes ONLY Rivers governorship rows, then inserts the 19 INEC tickets as status='confirmed'.
 * Keep in sync with lib/inec-2027-rivers-governorship.ts
 */
const { createPool } = require('@vercel/postgres');
const { randomUUID } = require('crypto');
require('dotenv').config({ path: '.env.local' });
const sql = createPool({ connectionString: process.env.POSTGRES_URL || process.env.evote_POSTGRES_URL });
const SOURCE_URL = 'https://www.inecnigeria.org/documents/uploads/2026/10/81d476df-5101-426b-af72-8e493dba1cb2-final-list-rivers-governorship.pdf';
const CANDIDATES = [
  ['A','Accord','Chibuzor Israel Rain','Joy Jebba Davies Ikubogh'],
  ['AAC','African Action Congress','Ivy West','Ezekiel Ijendu Eletuo'],
  ['ADC','African Democratic Congress','Gabriel Baritulem Pidomson','David Amapakaye Okumgba'],
  ['ADP','Action Democratic Party','Anyanate Angel Lawson','Ibrahim Nyekachi Orlu'],
  ['APC','All Progressives Congress','Kingsley Ogundu Chinda','Major Miakiapuye Jack'],
  ['APGA','All Progressives Grand Alliance','Omangima Idoniboye-Obu','Geraldine John-Woke'],
  ['APM','Allied Peoples Movement','Churchill Dagogo Whyte','Zaavalo Badom'],
  ['APP','Action Peoples Party','Okechukwu Kenneth Atata','Kelvin Dappa'],
  ['BP','Boot Party','Abednego Oli Benjamin','Justice Amadi'],
  ['DLA','Democratic Leadership Alliance','Ezekiel Zebulun Warigbani','Parry Udo Joseph'],
  ['LP','Labour Party','Chima Ernest Boms','Jessica Robert Jumbo'],
  ['NDC','Nigeria Democratic Congress','Dumo Owukori Lilu-Briggs','Barieenee Michael Nwielaghi'],
  ['NDP','National Democratic Party','Silva Opusunju','Derek Chibuikem Nwaigwe Darlington'],
  ['NNPP','New Nigeria Peoples Party','Wari Dienye Pepple','Abiye Gorgewill'],
  ['NRM','National Rescue Movement','Harry Minaibim','Nkwachukwu Njoku'],
  ['PDP','Peoples Democratic Party','Samuel Soni Ejekwu','Pirinye Kabaka Ehuwa'],
  ['PRP',"People's Redemption Party",'Nature Dumale Kieghe','Ibigbeye Deborah Membere'],
  ['SDP','Social Democratic Party','J. Peter Ben-Gurion','Hekerem Ugochukwu'],
  ['ZLP','Zenith Labour Party','Victor Godwin Hart','Nnamdi Aguma Akpelu'],
];
async function main(){
  try{
    await sql.query(`DELETE FROM election_candidates WHERE election_year=2027 AND election_type='governorship' AND state='Rivers'`);
    for(const [code,party,name,mate] of CANDIDATES){
      await sql.query(`INSERT INTO election_candidates (id,election_year,election_type,state,candidate_name,party,party_code,running_mate,status,source_url,cleared_at) VALUES ($1,2027,'governorship','Rivers',$2,$3,$4,$5,'confirmed',$6,'2026-09-12')`,[randomUUID(),name,party,code,mate,SOURCE_URL]);
    }
    console.log(`Seeded ${CANDIDATES.length} INEC Rivers governorship tickets.`);
  }catch(e){ console.error(e); process.exitCode=1; } finally { await sql.end(); }
}
main();
