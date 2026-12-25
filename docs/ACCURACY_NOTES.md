# Accuracy notes

Every historical or architectural assumption, with its source or marked **unverified**. This file is only partly filled in: it records the research done before the session was cut short. Anything not listed here has not been researched yet.

## Verified against sources (web research, Sept 2026)
| Item | Finding | Source |
|---|---|---|
| Wall material / paint | Aquia Creek sandstone painted white; historic whitewash of lime, rice glue, casein and lead | https://en.wikipedia.org/wiki/White_House |
| North Façade | Central three bays behind the portico (added c.1830); four flanking bays each side with alternating pointed/segmental pediments on the State Floor, flat pediments above; fanlight and carved floral swags over the entrance; ground floor hidden by a raised carriage ramp and parapet. Original Hoban design was 3-storey/9-bay, built as 2-storey/11-bay. | same |
| South Façade | Rusticated ground floor; three-bay projecting bow; five flanking bays each side (13 bays); South Portico 1824; Truman Balcony; Third Floor hidden behind the balustraded parapet | same |
| Third Floor | Attic converted to living quarters in 1927 (shed dormers) | same |
| South Portico columns | Six Ionic columns stepping out and around the bow; double curving stairs to the porch | https://www.whitehousehistory.org/white-house-tour |
| Truman Balcony | Completed March 1948, cost $16,050.74 | https://en.wikipedia.org/wiki/Truman_Balcony |
| North Portico | Built 1829–31 by Hoban from Latrobe's 1817 proposals; covers the driveway as a porte-cochère; sandstone porticoes | https://www.whitehousehistory.org/architecture-1790s-1840s |
| North Lawn | Single circular pool with fountain centred on the portico; semicircular drive from the NW gate through the portico to the NE gate; 88 ft flagpole added 2025 | https://en.wikipedia.org/wiki/North_Lawn |
| South Lawn | Ford pool 1975; putting green 1954 (removed, reinstalled 1991); Rose Garden and Jacqueline Kennedy Garden overlook the lawn | https://en.wikipedia.org/wiki/South_Lawn |
| Fence | Old fence ≈6 ft 6 in; new fence 13 ft 1 in (≈11 ft pickets + 1 ft anti-climb top + 18 in stone base), construction ran to 2021 | https://www.voanews.com/a/usa_all-about-america_white-house-gets-taller-tougher-fence-stop-intruders/6185222.html |
| 2025 flagpoles and Rose Garden | Groundbreaking 9 Jun 2025; two flagpoles installed 18 Jun 2025 (88 ft); Rose Garden lawn paved | https://www.washingtontimes.com/news/2025/jun/9/white-house-breaks-ground-projects-pave-rose-garden-grass-add/ |
| East Wing | Demolition began 20 Oct 2025 and was finished within days; the East Colonnade and Jacqueline Kennedy Garden were also demolished; ballroom (≈90,000 sq ft) under construction, opening projected Sept 2028; above-ground work was in litigation (D.C. Circuit 7 Aug 2026; Supreme Court let construction continue, Aug 2026) | https://en.wikipedia.org/wiki/White_House_State_Ballroom , https://www.npr.org/2026/04/11/nx-s1-5782084/dc-appeals-court-trump-ballroom-bunker |
| Ballroom site, Aug 2026 | Five levels excavated; first-floor framing by late July 2026; steel up to ~70 ft in places (claimed 65 % complete, disputed) | Wikipedia (State Ballroom) — **secondary source; treat heights as approximate** |
| Jackson Magnolia | Planted 1835; heavily cut back Dec 2017; removed in 2025 and replaced by a descendant sapling — model as present 1835–2017 (reduced), gone from 2025 | https://en.wikipedia.org/wiki/Jackson_Magnolia |
| North Portico columns | Corinthian replacement was only a *proposal* (Mar 2026); White House said there were no plans; columns were under "standard restoration work". Model the existing Ionic columns. | https://www.dezeen.com/2026/03/17/corinthian-columns-white-house-commission-fine-arts-rodney-mims-cook/ |
| South Lawn helipad | 100 ft black-granite pad, first used 21 Sept 2026. Drawn as a plain disc: the Presidential Seal is deliberately not depicted. | https://en.wikipedia.org/wiki/White_House_helipad |

## Assumptions used in the model (approximate or unverified)
- **North Portico column count = 8** (4 across the front, 2 more along each side; one secondary source). Unverified against HABS drawings.
- **Column shafts unfluted**; column dimensions (≈1.2 m base diameter, ≈10.7 m shaft) are estimates.
- Bay pitch 4.65 m (north) and ≈3.94 m (south) derived from the 51.2 m length ÷ bay count.
- Vertical levels (`LV` in `src/site/layout.ts`) are fitted to the sourced overall heights: ≈21.2 m to the parapet on the south side and ≈18.25 m above the north grade, i.e. a 2.95 m fall across the building. Individual storey heights are estimates.
- Site distances (fence lines, Pennsylvania Avenue, Lafayette Square, EEOB/Treasury footprints) are plausible approximations of the modern plan; landmark positions (Washington Monument, Jefferson Memorial, etc.) come from lat/lon via an equirectangular projection.
- Terrain relief is a smooth synthetic model, not survey data.
- **Clock:** New York wall time from the tz database. Before 18 Nov 1883 Washington kept local mean time, so the app uses longitude/15 h (−5:08:09) for those dates.
- **Flag stars:** a new star is added on the 4 July after admission (Flag Act of 1818), except the 1795–1818 15-star flag. Star layouts other than 48 and 50 are approximations.
- Moon size is exaggerated ≈2.3× so it reads at normal fields of view.

## Guardrails followed
Only public, visible architecture and grounds are modelled; nothing about security systems or non-public spaces. No Presidential Seal or official logos. Unofficial educational visualization, not affiliated with the White House or U.S. government.
