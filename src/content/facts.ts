/** Short, sourced facts used by the loading screen and info cards. */
export interface Fact {
  text: string;
  source: string;
  url: string;
}

const WHHA = 'White House Historical Association';

export const FACTS: readonly Fact[] = [
  { text: 'The cornerstone was laid on October 13, 1792. George Washington chose the site and approved the design, but never lived in the house.', source: WHHA, url: 'https://www.whitehousehistory.org/educational-resources/designing-the-white-house-1792-1830' },
  { text: 'John Adams was the first president to live here, moving into the unfinished house on November 1, 1800.', source: WHHA, url: 'https://www.whitehousehistory.org/architecture-1790s-1840s' },
  { text: 'The house was designed by the Irish-born architect James Hoban, who won a design competition in 1792.', source: WHHA, url: 'https://www.whitehousehistory.org/educational-resources/designing-the-white-house-1792-1830' },
  { text: 'The exterior walls are Aquia Creek sandstone, first covered in a lime-based whitewash in 1798.', source: 'Wikipedia: White House', url: 'https://en.wikipedia.org/wiki/White_House' },
  { text: 'On August 24, 1814, British troops burned the President’s House. The sandstone walls survived and the building was rebuilt by 1817.', source: WHHA, url: 'https://www.whitehousehistory.org/architecture-1790s-1840s' },
  { text: 'The South Portico was completed in 1824 and the North Portico in 1830, both to designs drawn up by Benjamin Latrobe and built by James Hoban.', source: WHHA, url: 'https://www.whitehousehistory.org/architecture-1790s-1840s' },
  { text: 'The name “White House” was made official by Theodore Roosevelt in 1901, a year before the McKim, Mead & White renovation.', source: WHHA, url: 'https://www.whitehousehistory.org/an-ever-changing-white-house' },
  { text: 'The Third Floor was added in 1927 during Calvin Coolidge’s presidency and is hidden behind the roof balustrade.', source: 'Wikipedia: White House', url: 'https://en.wikipedia.org/wiki/White_House' },
  { text: 'The Truman Balcony, on the second floor of the South Portico, was completed in March 1948.', source: 'Wikipedia: Truman Balcony', url: 'https://en.wikipedia.org/wiki/Truman_Balcony' },
  { text: 'In Truman’s reconstruction (1949–1952) the exterior stone walls were kept while the interior was gutted and rebuilt on a steel frame.', source: WHHA, url: 'https://www.whitehousehistory.org/an-ever-changing-white-house' },
  { text: 'The house has 132 rooms, 35 bathrooms, 412 doors, 147 windows, 28 fireplaces, 8 staircases and 3 elevators.', source: WHHA, url: 'https://www.whitehousehistory.org/white-house-tour' },
  { text: 'It takes about 570 gallons of paint to cover the outside of the White House.', source: WHHA, url: 'https://www.whitehousehistory.org/white-house-tour' },
  { text: 'The Washington Monument shows a visible change in stone colour about 150 feet up, where construction resumed after a long pause.', source: 'National Park Service', url: 'https://www.nps.gov/wamo/learn/historyculture/index.htm' },
  { text: 'This is an unofficial, educational visualization. It is not affiliated with the White House or the U.S. government.', source: 'About this project', url: 'https://www.whitehousehistory.org/' }
];

export function randomFact(exclude?: Fact): Fact {
  const pool = FACTS.filter((f) => f !== exclude);
  return pool[Math.floor(Math.random() * pool.length)] ?? FACTS[0]!;
}
