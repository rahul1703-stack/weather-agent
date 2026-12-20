import { create } from 'zustand';
import { DEFAULTS } from '../config';

/**
 * Global app store using Zustand
 * Manages location, units, theme, and saved locations.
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

const useAppStore = create((set, get) => ({
  // Current location
  location: loadFromStorage('location', DEFAULTS.location),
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

  // Theme ('light' | 'dark')
  theme: loadFromStorage('theme', DEFAULTS.theme),
  setTheme: (theme) => {
    const nextTheme = theme === 'light' ? 'light' : 'dark';
    set({ theme: nextTheme });
    saveToStorage('theme', nextTheme);
  },
  toggleTheme: () => {
    const newTheme = get().theme === 'dark' ? 'light' : 'dark';
    set({ theme: newTheme });
    saveToStorage('theme', newTheme);
  },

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
  removeSavedLocation: (index) => {
    const current = get().savedLocations;
    const updated = current.filter((_, i) => i !== index);
    set({ savedLocations: updated });
    saveToStorage('savedLocations', updated);
  },

  // Active dashboard view ('dashboard' | 'explore' | 'settings')
  activeView: 'dashboard',
  setActiveView: (view) => set({ activeView: ['explore', 'settings'].includes(view) ? view : 'dashboard' }),

  // Shared hourly timeline selection (0..23 offset from current hour, null = live)
  selectedHourOffset: null,
  setSelectedHourOffset: (offset) => set({ selectedHourOffset: offset }),

  // Shared interactive sky time-of-day in minutes (0..1439, null = synced live clock)
  skyTimeMinutes: null,
  setSkyTimeMinutes: (skyTimeMinutes) => set({ skyTimeMinutes }),

  // Saved Locations Drawer UI state
  isLocationsOpen: false,
  setLocationsOpen: (open) => set({ isLocationsOpen: open }),
}));

export default useAppStore;

