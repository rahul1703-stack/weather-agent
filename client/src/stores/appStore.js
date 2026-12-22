import { create } from 'zustand';
import { DEFAULTS } from '../config';

/**
 * Global app store using Zustand
 * Manages location, unit preferences, sky contrast tone, and saved locations.
 * Persists to localStorage automatically.
 */

const loadFromStorage = (key, fallback) => {
  try {
    const stored = localStorage.getItem(`skyguard_${key}`);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
};

const saveToStorage = (key, value) => {
  try {
    localStorage.setItem(`skyguard_${key}`, JSON.stringify(value));
  } catch {
    // localStorage unavailable
  }
};

export const preferenceDefaults = {
  theme: 'auto', glass: 'balanced', reduced: false, battery: false,
  alerts: true, severe: true, minimum: '2', savedAlerts: false,
  gps: true, home: null, history: false,
};
const preferences = { ...preferenceDefaults, ...loadFromStorage('preferences', {}) };
const useAppStore = create((set, get) => ({
  // Current location
  preferences,
  setPreferences: (updates) => {
    const next = { ...get().preferences, ...updates };
    set({ preferences: next });
    saveToStorage('preferences', next);
    if (updates.history === false) get().clearSearches();
  },
  recent: preferences.history ? loadFromStorage('recent', []) : [],
  rememberSearch: (place) => {
    if (!get().preferences.history) return;
    const recent = [place, ...get().recent.filter(p => p.latitude !== place.latitude || p.longitude !== place.longitude)].slice(0, 5);
    set({ recent });
    saveToStorage('recent', recent);
  },
  clearSearches: () => {
    set({ recent: [] });
    saveToStorage('recent', []);
  },
  resetPreferences: () => {
    const state = get();
    state.setPreferences(preferenceDefaults);
    state.setUnits(DEFAULTS.units);
    state.setWindUnit('kmh');
    state.setPressureUnit('hPa');
    state.setPrecipUnit('mm');
    state.setAssistantLanguage('en');
    state.setAssistantProfile('general');
  },
  location: preferences.home || loadFromStorage('location', DEFAULTS.location),
  setLocation: (location) => {
    set({ location, selectedHourOffset: null, skyTimeMinutes: null });
    saveToStorage('location', location);
  },

  // Units
  units: loadFromStorage('units', DEFAULTS.units),
  setUnits: (units) => {
    set({ units });
    saveToStorage('units', units);
  },
  toggleUnits: () => {
    const newUnits = get().units === 'metric' ? 'imperial' : 'metric';
    set({ units: newUnits });
    saveToStorage('units', newUnits);
  },

  // Additional unit preferences
  windUnit: loadFromStorage('windUnit', 'kmh'),
  setWindUnit: (windUnit) => {
    set({ windUnit });
    saveToStorage('windUnit', windUnit);
  },

  pressureUnit: loadFromStorage('pressureUnit', 'hPa'),
  setPressureUnit: (pressureUnit) => {
    set({ pressureUnit });
    saveToStorage('pressureUnit', pressureUnit);
  },

  precipUnit: loadFromStorage('precipUnit', 'mm'),
  setPrecipUnit: (precipUnit) => {
    set({ precipUnit });
    saveToStorage('precipUnit', precipUnit);
  },

  // Runtime sky-matched contrast tone ('light' | 'dark'), derived automatically from live backdrop
  skyTone: 'light',
  setSkyTone: (skyTone) => set({ skyTone: skyTone === 'dark' ? 'dark' : 'light' }),

  // Saved locations
  savedLocations: loadFromStorage('savedLocations', []),
  addSavedLocation: (location) => {
    const current = get().savedLocations;
    // Don't add duplicates
    const exists = current.some(
      (l) => Math.abs(l.latitude - location.latitude) < 0.01 && Math.abs(l.longitude - location.longitude) < 0.01
    );
    if (!exists) {
      const updated = [...current, location];
      set({ savedLocations: updated });
      saveToStorage('savedLocations', updated);
    }
  },
  addSavedLocations: (locations = []) => {
    const updated = [...get().savedLocations];
    for (const loc of locations) {
      if (loc?.latitude == null || loc?.longitude == null) continue;
      const exists = updated.some(
        (l) => Math.abs(l.latitude - loc.latitude) < 0.01 && Math.abs(l.longitude - loc.longitude) < 0.01
      );
      if (!exists) updated.push(loc);
    }
    set({ savedLocations: updated });
    saveToStorage('savedLocations', updated);
  },
  removeSavedLocation: (index) => {
    const current = get().savedLocations;
    const updated = current.filter((_, i) => i !== index);
    set({ savedLocations: updated });
    saveToStorage('savedLocations', updated);
  },

  // Forecast remains the landing view.
  activeView: 'dashboard',
  focusEvaluation: false,
  openEvaluation: () => set({ activeView: 'intelligence', focusEvaluation: true }),
  setActiveView: (view) => set({ focusEvaluation: false, activeView: ['intelligence', 'explore', 'simulator', 'settings', 'saved'].includes(view) ? view : 'dashboard' }),

  // Shared hourly timeline selection (0..23 offset from current hour, null = live)
  selectedHourOffset: null,
  setSelectedHourOffset: (offset) => set({ selectedHourOffset: offset }),

  // Shared interactive sky time-of-day in minutes (0..1439, null = synced live clock)
  skyTimeMinutes: null,
  setSkyTimeMinutes: (skyTimeMinutes) => set({ skyTimeMinutes }),

  // Phase 9 Generative AI Assistant UI state
  isAssistantOpen: false,
  assistantMode: 'live',
  assistantSimulation: null,
  liveSimulationSnapshot: null,
  assistantLanguage: loadFromStorage('assistantLanguage', 'en'),
  assistantProfile: loadFromStorage('assistantProfile', 'general'),
  setLiveSimulationSnapshot: (liveSimulationSnapshot) =>
    set((state) => ({
      liveSimulationSnapshot,
      assistantSimulation:
        state.isAssistantOpen && state.assistantMode === 'simulation'
          ? liveSimulationSnapshot
          : state.assistantSimulation,
    })),
  openAssistant: (mode = 'live', simulation = null) =>
    set({
      isAssistantOpen: true,
      assistantMode: mode === 'simulation' && simulation ? 'simulation' : 'live',
      assistantSimulation: simulation || null,
    }),
  openAssistantForCurrentView: () =>
    set((state) => {
      const simSnap = state.liveSimulationSnapshot;
      const isSimView = state.activeView === 'simulator' && Boolean(simSnap);
      return {
        isAssistantOpen: true,
        assistantMode: isSimView ? 'simulation' : 'live',
        assistantSimulation: isSimView ? simSnap : state.liveSimulationSnapshot,
      };
    }),
  closeAssistant: () => set({ isAssistantOpen: false }),
  setAssistantLanguage: (assistantLanguage) => {
    set({ assistantLanguage });
    saveToStorage('assistantLanguage', assistantLanguage);
  },
  setAssistantProfile: (assistantProfile) => {
    set({ assistantProfile });
    saveToStorage('assistantProfile', assistantProfile);
  },
}));

export default useAppStore;

