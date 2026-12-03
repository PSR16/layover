/**
 * Three sample patrol routes (spec 3 R1). Each starts at a spec 2 hotspot and adds two nearby
 * named buildings, chosen by hand from the ranked place list for the 2023 news night
 * (`news-2023-10-04`, Chicago replay night) so a route has more than one place to rate. Names
 * describe an area and no group. Every route is sample data (R33). Place IDs are the Overture
 * building IDs in `src/data/buildings-*.json`; a test checks that each one still exists.
 *
 * Each `path` is a hand-drawn straight line through the route's three building centres, in
 * order. It is a line to look at on the map, not a walking route (spec 7 R4).
 *
 * Choice, distances from the hotspot and rank in that night's list:
 * - Lakefront south: McCormick Place Lakeside Center (rank 2), Hyatt Regency Garage (483 m, 132),
 *   Marriott Marquis (659 m, 122). The garage and hotel are the nearest named buildings in the list that sit over 100 m tall.
 * - Museum Campus: Soldier Field (rank 3), Museum Tower (531 m, 107), 1400 Museum Park (559 m, 104).
 *   Both are named towers within a ten minute walk of the stadium.
 * - Evanston lakefront: Kellogg Global Hub (rank 1), Pancoe-ENH Life Sciences Pavilion (134 m, 504),
 *   Cook Hall (169 m, 497). Both are named campus buildings on the same shore.
 */
import type { Route } from '../lib/patrol-types.ts';

export const SAMPLE_ROUTES: Route[] = [
  {
    id: 'lakefront-south',
    name: 'Lakefront south',
    placeIds: [
      '22e8aa23-5afa-483f-844c-e40b64fc220e',
      'e9a61b32-6709-4960-9529-0e8d149de1ca',
      'd9a02ffc-21d6-4a2b-81d3-db925bae4738',
    ],
    source: 'sample',
    path: [
      [41.8531, -87.61226],
      [41.85224, -87.61802],
      [41.85367, -87.62022],
    ],
  },
  {
    id: 'museum-campus',
    name: 'Museum Campus',
    placeIds: [
      '3d88c673-7ec3-490a-b97c-723b67e7c681',
      'c2445d6d-7534-44e6-8a7c-975e72e80dbd',
      'be87bf47-dc03-40e2-b047-991aa5bd2668',
    ],
    source: 'sample',
    path: [
      [41.86231, -87.61757],
      [41.86616, -87.62138],
      [41.86449, -87.62368],
    ],
  },
  {
    id: 'evanston-lakefront',
    name: 'Evanston lakefront',
    placeIds: [
      '21d46636-657c-4508-9c16-0935e3fd7c75',
      'c8f736bb-8657-4aea-abb5-7ee42bda525e',
      '97f94b09-8c99-424f-a775-591defd481de',
    ],
    source: 'sample',
    path: [
      [42.05741, -87.672],
      [42.05719, -87.6736],
      [42.0578, -87.67397],
    ],
  },
];
