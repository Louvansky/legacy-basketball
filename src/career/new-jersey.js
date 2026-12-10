// Classification snapshot in the NJSIAA 2026–28 boys basketball tables.
// Conference fields use the association and individual conference member directories.
export const SEC = 'Super Essex Conference';
const HUDSON = 'Hudson County Interscholastic League';
const UNION = 'Union County Conference';
const NORTH = 'Big North Conference';
const NWJAC = 'Northwest Jersey Athletic Conference';

const regions = [
  ['Newark', 'Essex', SEC, [
    ['arts', 'Arts High School', 'I-2', 73], ['shabazz', 'Malcolm X Shabazz', 'II-2', 74],
    ['central-newark', 'Newark Central', 'III-2', 72], ['east-side', 'Newark East Side', 'IV-2', 78],
    ['west-side', 'Newark West Side', 'I-2', 72], ['barringer', 'Barringer', 'IV-2', 65],
    ['weequahic', 'Weequahic', 'II-C', 69], ['university-newark', 'University High School', 'I-2', 70],
    ['science-park', 'Science Park', 'II-2', 66, 'Magnet'], ['technology-newark', 'Technology High School', 'II-2', 59, 'Magnet'],
    ['american-history', 'American History High School', 'I-2', 57, 'Magnet'],
    ['newark-vocational', 'Newark Vocational', 'II-2', 54, 'Vocational', null, ''],
    ['global-studies', 'Newark School of Global Studies', 'I-2', 54, 'Magnet'],
    ['data-science', 'Newark School of Data Science & Information Technology', 'I-2', 55, 'Magnet', null, ''],
    ['marion-thomas', 'Marion P. Thomas Charter', 'I-2', 64, 'Charter', null, ''],
    ['north-star', 'North Star Academy Charter', 'IV-2', 74, 'Charter'],
    ['great-oaks', 'Great Oaks Legacy Charter', 'I-2', 61, 'Charter', null, ''],
    ['newark-collegiate', 'KIPP Newark Collegiate Academy', 'II-2', 72, 'Charter'],
    ['newark-lab', 'KIPP Newark Lab', 'I-2', 58, 'Charter'],
    ['gateway', 'BRICK Gateway Academy', 'I-2', 56, 'Charter', null, ''],
  ]],
  ['Greater Essex', 'Essex', SEC, [
    ['east-orange', 'East Orange Campus', 'IV-1', 78, 'Public', 'East Orange'], ['irvington', 'Irvington', 'IV-2', 72, 'Public', 'Irvington'],
    ['orange', 'Orange High School', 'III-2', 64, 'Public', 'Orange'], ['bloomfield', 'Bloomfield', 'IV-1', 67, 'Public', 'Bloomfield'],
    ['montclair', 'Montclair High School', 'IV-1', 72, 'Public', 'Montclair'], ['west-orange', 'West Orange', 'IV-1', 72, 'Public', 'West Orange'],
    ['columbia', 'Columbia High School', 'IV-2', 75, 'Public', 'Maplewood'], ['nutley', 'Nutley', 'III-2', 65, 'Public', 'Nutley'],
    ['livingston', 'Livingston', 'IV-1', 64, 'Public', 'Livingston'], ['millburn', 'Millburn', 'III-2', 68, 'Public', 'Millburn'],
    ['belleville', 'Belleville', 'IV-1', 63, 'Public', 'Belleville'], ['glen-ridge', 'Glen Ridge', 'I-2', 69, 'Public', 'Glen Ridge'],
    ['verona', 'Verona', 'I-2', 67, 'Public', 'Verona'], ['cedar-grove', 'Cedar Grove', 'I-2', 65, 'Public', 'Cedar Grove'],
    ['west-essex', 'West Essex', 'III-1', 69, 'Public', 'North Caldwell'], ['payne-tech', 'Essex County Payne Tech', 'III-2', 76, 'Vocational', 'Newark'],
    ['newark-tech', 'Essex County Newark Tech', 'II-2', 71, 'Vocational', 'Newark'], ['west-caldwell-tech', 'Essex County West Caldwell Tech', 'I-2', 59, 'Vocational', 'West Caldwell'],
    ['seton-hall-prep', 'Seton Hall Prep', 'NPA-N', 82, 'Private', 'West Orange'], ['newark-academy', 'Newark Academy', 'NPA-N', 67, 'Private', 'Livingston'],
    ['mka', 'Montclair Kimberley Academy', 'NPA-N', 67, 'Private', 'Montclair'], ['caldwell', 'James Caldwell', 'II-2', 71, 'Public', 'West Caldwell'],
  ]],
  ['Hudson', 'Hudson', HUDSON, [
    ['hudson-catholic', 'Hudson Catholic', 'NPA-N', 82, 'Private'], ['st-peters-prep', 'St. Peter’s Prep', 'NPA-S', 84, 'Private'],
    ['dickinson', 'Dickinson', 'IV-2', 70], ['snyder', 'Snyder', 'II-2', 67],
    ['lincoln', 'Lincoln High School', 'II-2', 68], ['ferris', 'Ferris', 'IV-2', 67],
    ['union-city', 'Union City', 'IV-1', 77, 'Public', 'Union City'], ['north-bergen', 'North Bergen', 'IV-1', 72, 'Public', 'North Bergen'],
    ['bayonne', 'Bayonne', 'IV-2', 72, 'Public', 'Bayonne'], ['hoboken', 'Hoboken High School', 'II-2', 72, 'Public', 'Hoboken'],
    ['beloved', 'BelovED Community Charter', 'I-2', 66, 'Charter'], ['university-academy', 'University Academy Charter', 'I-2', 57, 'Charter'],
    ['hoboken-charter', 'Hoboken Charter School', 'I-2', 56, 'Charter', 'Hoboken', ''],
    ['kearny', 'Kearny', 'IV-1', 68, 'Public', 'Kearny'], ['memorial', 'Memorial', 'IV-1', 69, 'Public', 'West New York'],
    ['mcnair', 'McNair Academic', 'II-2', 63, 'Magnet'],
  ]],
  ['Union', 'Union', UNION, [
    ['elizabeth', 'Elizabeth', 'IV-2', 83], ['linden', 'Linden', 'IV-2', 82], ['plainfield', 'Plainfield', 'IV-2', 85],
    ['union', 'Union High School', 'IV-2', 71, 'Public', 'Union Township'], ['hillside', 'Hillside', 'II-C', 69],
    ['rahway', 'Rahway', 'III-2', 67], ['roselle', 'Abraham Clark (Roselle)', null, 68, 'Public', 'Roselle'],
    ['roselle-catholic', 'Roselle Catholic', 'NPB-N', 80, 'Private', 'Roselle'],
    ['union-catholic', 'Union Catholic', 'NPA-S', 76, 'Private', 'Scotch Plains'],
    ['westfield', 'Westfield', 'IV-2', 72], ['summit-nj', 'Summit', 'III-2', 68, 'Public', 'Summit'],
    ['cranford', 'Cranford', 'III-2', 67],
  ]],
  ['Bergen', 'Bergen', NORTH, [
    ['don-bosco', 'Don Bosco Prep', 'NPA-N', 83, 'Private', 'Ramsey'],
    ['bergen', 'Bergen Catholic', 'NPA-N', 85, 'Private', 'Oradell'],
    ['teaneck', 'Teaneck', 'III-1', 74], ['hackensack', 'Hackensack', 'IV-1', 73],
    ['ramapo', 'Ramapo', 'IV-1', 78, 'Public', 'Franklin Lakes'], ['ridgewood', 'Ridgewood', 'IV-1', 73],
    ['bergenfield', 'Bergenfield', 'III-1', 68], ['fort-lee', 'Fort Lee', 'III-1', 65, 'Public', 'Fort Lee'],
  ]],
  ['Passaic', 'Passaic', NORTH, [
    ['paterson-eastside', 'Paterson Eastside', 'IV-1', 80, 'Public', 'Paterson'], ['paterson-kennedy', 'John F. Kennedy (Paterson)', 'IV-1', 74, 'Public', 'Paterson'],
    ['passaic', 'Passaic High School', 'IV-1', 68, 'Public', 'Passaic'], ['clifton', 'Clifton', 'IV-1', 67],
    ['passaic-tech', 'Passaic County Technical Institute', 'IV-1', 74, 'Vocational', 'Wayne'],
    ['wayne-valley', 'Wayne Valley', 'III-1', 73, 'Public', 'Wayne'], ['wayne-hills', 'Wayne Hills', 'III-1', 69, 'Public', 'Wayne'],
    ['passaic-valley', 'Passaic Valley', 'III-1', 68, 'Public', 'Little Falls'],
  ]],
  ['Morris', 'Morris', NWJAC, [
    ['morristown', 'Morristown', 'IV-1', 75], ['madison', 'Madison', 'II-2', 76],
    ['chatham', 'Chatham', 'III-2', 74], ['parsippany', 'Parsippany', 'II-2', 66],
    ['delbarton', 'Delbarton', 'NPA-N', 80, 'Private', 'Morristown'],
    ['morristown-beard', 'Morristown Beard', 'NPB-N', 70, 'Private', 'Morristown'],
    ['morris-hills', 'Morris Hills', 'III-1', 71, 'Public', 'Rockaway'],
    ['morris-knolls', 'Morris Knolls', 'IV-1', 72, 'Public', 'Rockaway Township'],
  ]],
];

const classify = (tag) => {
  if (!tag) return 'Classification not recorded';
  if (tag.startsWith('NP')) return `Non-Public ${tag[3] === 'N' ? 'North' : 'South'} ${tag[2]}`;
  const [group, section] = tag.split('-');
  return `${({ 1: 'North I', 2: 'North II', C: 'Central', S: 'South' })[section]}, Group ${group}`;
};

export const NJ_PROGRAMS = regions.flatMap(([region, county, conference, rows], index) => rows.map((row) => {
  const [id, name, tag, prestige, type = 'Public', city, conferenceOverride] = row;
  const development = Math.round(52 + prestige * .34 + (id.length % 5) * 2);
  return {
    id, name, city: city ?? (region === 'Hudson' ? 'Jersey City' : region), state: 'NJ', county,
    type, conference: conferenceOverride ?? conference, classification: classify(tag),
    track: 'Traditional', network: `nj-${index}`, region, prestige, development,
    coaching: development + (prestige % 5), depth: Math.round(prestige * .83 + 11),
    facilities: Math.round(49 + prestige * .37 + id.length % 7),
    exposure: Math.round(14 + (prestige - 49) * 1.22), regionalExposure: Math.round(38 + prestige * .47),
    scheduleStrength: Math.round(38 + prestige * .51), aauConnections: Math.round(34 + prestige * .58),
    recruitingConnections: Math.round(24 + prestige * .68),
  };
}));
