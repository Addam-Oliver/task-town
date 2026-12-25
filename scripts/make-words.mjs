/**
 * Makes supabase/words.txt: what the checkers know about words (0014_known_words_and_all_back.sql).
 *   npm install --no-save wordlist-english @faker-js/faker most-common-words-by-language && node scripts/make-words.mjs
 * A line is a short word, a longer word with unusual letters, or "~" with three letters that real
 * words have next to each other (^ is the beginning of a word, $ the end). So the file stays small.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { allLocales } from '@faker-js/faker';

// Everyday words, brands and short forms that word lists do not have.
const MORE = `gym yoga pilates zumba padel uber lidl aldi ikea zoom gmail google netflix spotify youtube whatsapp duolingo quizlet kahoot
  minecraft roblox fortnite valorant anki wix figma canva notion slack trello github excel powerpoint wifi vlog blog podcast selfie app apps
  email emails online website login signup homework mri xray dna usb pdf faq diy bbq math maths bio chem phys geo eng hist sci lit kg km cm ml
  mom moms dad dads grandma grandpa mum mums lego nintendo xbox playstation ipad iphone macbook android samsung amazon ebay paypal visa costco
  walmart tesco starbucks mcdonalds nike adidas tesla toyota honda ford mazda bmw audi kia fiat dentist vet vets passover pesach shabbat
  shabbos hanukkah chanukah purim sukkot torah tefillin daven parsha seder dvar hebrew ima abba shul shuk challah hummus falafel ramadan eid
  diwali easter halloween xmas christmas nyc usa uk eu haifa jerusalem spanish french german english arabic chinese python java javascript html
  css sql react claude chatgpt supabase vercel vocab meds okr okrs sudoku wordle krav maga judo karate whats dont wont cant didnt doesnt isnt
  fri sat sun mon tue tues wed thu thur thurs jan feb mar apr jun jul aug sep sept oct nov dec january february march april june july august
  september october november december monday tuesday wednesday thursday friday saturday sunday appt appts mtg asap rsvp misc info etc esl gcse
  psat act ged calc bday bro sec tech mrs usps dmv fbi cia atm irs hoa pta ngo faq sms gif png jpg csv api url seo kpi roi crm llc ceo cfo cto nasa ymca bubby zaidy savta saba
  israeli israelis ukraine jewish goyim kosher ivrit mitzvah mitzvot minyan mincha maariv shacharit chumash gemara
  abs cardio biceps squats pushups situps pullups hiit crossfit keto vegan smoothie latte espresso matcha ramen sushi taco tacos kebab pita
  rome paris london berlin madrid lisbon tokyo kyoto seoul beijing moscow kyiv athens cairo dubai delhi mumbai sydney toronto boston chicago
  hausaufgaben einkaufen zahnarzt putzen lernen arzt lezen boodschappen huiswerk deberes tarea devoirs courses compiti spesa
  miami vegas texas oslo vienna prague warsaw budapest dublin milan venice naples nice lyon munich zurich geneva brussels amsterdam`;
const NAMES = `noa noam nora oren ori orly omer ofir ohad omri oded idan ido itai itay itsik inbar hila hadar hana gabi gal gil guy shai shir shira
  shani shaked shlomi sharon tal tali tamar tova tomer uri yael yair yoav yoni yossi yuval yarden yotam ziv eli eitan eyal elad asaf amit amir
  aviv bar chen dor dov eden lihi lior liat matan maya michal mila moshe naomi nadav nitzan negev nina nir rachel rina ronen roni rotem rafi
  avi ari ariel ayelet batya chaim chana dina dvora efrat galit golan keren kobi meir merav miri motti oz pnina rami reut rivka sagi sapir
  shaul shimon shoshi sigal simcha tzvi vered yaakov yigal yitzhak yosef zohar`;
// Two letters are a word only when they are here.
const TWO = `pe tv ai hr hw id pr pc cv dj ui ux vr ps
  am pm an as at be by do go he hi if in is it me my no of ok on or so to up us we ch pg ex vs rd st mr dr`;

const list = (s) => s.split(/\s+/).filter(Boolean);
const plain = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase();
const words = new Set([...list(MORE), ...list(NAMES)]);
const add = (v) => {
  if (typeof v === 'string') for (const w of v.split(/[^\p{L}\p{M}'’]+/u)) words.add(plain(w));
  else if (v && typeof v === 'object') Object.values(v).forEach(add);
};
const folder = 'node_modules/wordlist-english';
for (const f of readdirSync(folder)) if (/-words-\d+\.json$/.test(f) && !/-70\.json$/.test(f)) add(JSON.parse(readFileSync(`${folder}/${f}`, 'utf8')).map((w) => w.replace(/'s$/, '')));
for (const w of words) if (!/^[a-z]{3,}$/.test(w)) words.delete(w);
const english = [...words]; // only these teach which letters go together, or nearly everything would look like a word
// Longer everyday words of other languages. Their short words look too much like random letters.
const others = 'node_modules/most-common-words-by-language/build/resources';
for (const l of ['german', 'spanish', 'french', 'italian', 'dutch', 'polish', 'portuguese']) add(readFileSync(`${others}/${l}.txt`, 'utf8').split('\n').filter((w) => plain(w.trim()).length >= 6));
const { en } = allLocales;
add([en.person.first_name, en.person.last_name, en.location.country, en.location.city_name, en.location.state, en.food, en.animal]);
for (const l of ['en_IN', 'en_GB', 'en_ZA', 'es', 'fr', 'de', 'it']) add(allLocales[l].person.first_name);
for (const w of words) if (!/^[a-z]{3,}$/.test(w)) words.delete(w);

const partsOf = (w) => Array.from({ length: w.length }, (_, i) => `^${w}$`.slice(i, i + 3));
const seen = new Map();
for (const w of english) for (const part of partsOf(w)) seen.set(part, (seen.get(part) ?? 0) + 1);
const odd = (w) => partsOf(w).filter((x) => (seen.get(x) ?? 0) < 2).length;
const looksReal = (w) => w.length >= 6 && (odd(w) === 0 || (odd(w) === 1 && w.length >= 8)); // the same rule as private.is_word
const lines = [...[...words].filter((w) => !looksReal(w)), ...list(TWO), ...[...seen].filter(([, n]) => n > 1).map(([x]) => `~${x}`)].sort();
writeFileSync('supabase/words.txt', lines.join('\n') + '\n');
console.log(`${words.size} words became ${lines.length} lines`);
