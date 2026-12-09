import { integer } from './random.js';

const FIRST = [
  'Aaron', 'Abel', 'Adrian', 'Ahmed', 'Alex', 'Amadou', 'Amari', 'Amir', 'Andre', 'Andrés',
  'Anthony', 'Arjun', 'Asa', 'Ben', 'Bryce', 'Caleb', 'Cameron', 'César', 'Chen', 'Chidi',
  'Dae-Hyun', 'Damian', 'Dante', 'Darius', 'Dario', 'Desmond', 'Devin', 'Diego', 'Drew', 'Eli',
  'Elijah', 'Emeka', 'Emilio', 'Ethan', 'Felix', 'Gabriel', 'Hassan', 'Hiro', 'Idris', 'Isaac',
  'Isaiah', 'Jace', 'Jalen', 'Jamal', 'Javier', 'Jeremiah', 'Jin', 'Jordan', 'Jorge', 'Julian',
  'Kai', 'Kareem', 'Keon', 'Kenji', 'Kieran', 'Kwame', 'Leo', 'Liam', 'Luka', 'Malik',
  'Marcus', 'Mateo', 'Micah', 'Miles', 'Min-Jun', 'Moses', 'Nico', 'Noah', 'Nolan', 'Omar',
  'Orion', 'Paulo', 'Quinn', 'Rafael', 'Rami', 'Reece', 'Samir', 'Santiago', 'Silas', 'Tariq',
  'Theo', 'Tobias', 'Tomas', 'Tyrese', 'Victor', 'Wesley', 'Xavier', 'Yusuf', 'Zaire', 'Zion',
];

const LAST = [
  'Adebayo', 'Ahmed', 'Alvarez', 'Anderson', 'Baptiste', 'Bennett', 'Bhandari', 'Brooks', 'Castillo', 'Chen',
  'Choi', 'Cole', 'Collins', 'Costa', 'Daoud', 'Das', 'Davis', 'Diallo', 'Diaz', 'Douglas',
  'Ellis', 'Espinoza', 'Flores', 'Foster', 'Garcia', 'Gomes', 'Grant', 'Gupta', 'Haddad', 'Hampton',
  'Hayes', 'Hernandez', 'Hsu', 'Hughes', 'Ibrahim', 'Jackson', 'James', 'Jensen', 'Johnson', 'Jones',
  'Kane', 'Kapoor', 'Khan', 'Kim', 'Kone', 'Lawson', 'Lee', 'Li', 'Liu', 'Lopez',
  'Maeda', 'Mensah', 'Mercer', 'Miller', 'Mitchell', 'Morales', 'Moreno', 'Nakamura', 'Navarro', 'Nguyen',
  'Obi', 'Okafor', 'Ortiz', 'Owens', 'Palmer', 'Park', 'Patel', 'Price', 'Rahman', 'Reed',
  'Reyes', 'Rivera', 'Robinson', 'Ross', 'Santos', 'Sato', 'Shaw', 'Silva', 'Singh', 'Stewart',
  'Tanaka', 'Thomas', 'Torres', 'Tran', 'Turner', 'Walker', 'Washington', 'Williams', 'Wilson', 'Yamamoto',
];

export function playerNamer(random) {
  const used = new Set();
  const combinations = FIRST.length * LAST.length;
  return () => {
    if (used.size === combinations) throw new RangeError('Player name combinations exhausted.');
    let index = integer(random, 0, combinations - 1);
    while (used.has(index)) index = (index + 1) % combinations;
    used.add(index);
    return `${FIRST[Math.floor(index / LAST.length)]} ${LAST[index % LAST.length]}`;
  };
}
