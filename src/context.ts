/** The one object the views receive: city, saved nights, selection store and weather loaders. */
import type { City, Location, ReplayNight, WeatherResult } from './lib/types.ts';
import type { MergedBuildings } from './lib/source-types.ts';
import type { LoadedSlots } from './api/slot-sources.ts';
import type { ClaimStore, SlotStore } from './lib/patrol-types.ts';
import type { PersonStore } from './store/person-store.ts';
import type { RosterStore } from './store/roster-store.ts';
import type { ClaimStoreCore } from './store/claim-store-core.ts';
import type { SlotStoreCore } from './store/slot-store-core.ts';
import type { LeafletModule } from './map/leaflet-types.ts';
import type { SelectionStore } from './selection.ts';

export interface WeatherLoaders {
  loadReplayWeather: (record: ReplayNight, location: Location) => Promise<WeatherResult>;
  loadTonightWeather: (location: Location) => Promise<WeatherResult>;
}

export interface AppContext {
  city: City;
  records: ReplayNight[];
  store: SelectionStore;
  loaders: WeatherLoaders;
  /** Loads the building extracts for every study area (spec 2 R31). */
  loadBuildings: () => Promise<MergedBuildings>;
  /** Loads every source, the live OpenStreetMap one included, and merges them (spec 2 R12, R31). */
  loadLiveBuildings?: () => Promise<MergedBuildings>;
  datasetAttribution?: string;
  /** Claims for the volunteer view. Optional so views without slots still start (spec 3 R22). */
  claimStore?: ClaimStore & Partial<Pick<ClaimStoreCore, 'isPersistent' | 'consumeDamageNotice'>>;
  /** The one person on this device (spec 3 R23). */
  personStore?: PersonStore;
  /** Demo people and their Trained flags (spec 4 R24, R25). Optional so views without it still start. */
  rosterStore?: RosterStore;
  /** Coordinator slots on this device (spec 4 R5). Both views get the same instance (R8). */
  slotStore?: SlotStore &
    Partial<Pick<SlotStoreCore, 'isPersistent' | 'consumeDamageNotice' | 'adopt'>>;
  /** Unique IDs for new slots (spec 4 R21). Injected so tests are deterministic. */
  newId?: () => string;
  /** Slots and routes for a night (spec 3 R3). */
  loadSlots?: (nightOf: string) => Promise<LoadedSlots>;
  /** Loads Leaflet for the volunteer map. Defaults to the dynamic import; tests pass a fake. */
  loadLeafletModule?: () => Promise<LeafletModule>;
  /** The clock, so tests control "tonight". */
  now?: () => Date;
}
